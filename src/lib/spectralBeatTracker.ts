/**
 * Spectral Flux (256-pt Radix-2 FFT) + Transient Peak-Picking
 * + IOI/Autocorrelation + RANSAC/Weighted-OLS 0.01-BPM Beat Tracker.
 *
 * Designed specifically for mixed music AND drumless/sustained piano chords
 * where broadband RMS smears note attacks across pedal sustain.
 */

export interface OnsetPeak {
  timeSec: number;
  strength: number;
}

export interface SpectralBeatResult {
  bpm: number;
  firstBeatSec: number;
  onsetPeaks: OnsetPeak[];
  confidence: number;
}

export interface SpectralTrackOptions {
  beatsPerBar?: 3 | 4;
  hintBpm?: number;
}

const FFT_SIZE = 256;
const HALF_FFT = FFT_SIZE >> 1;

// Precomputed Hann window & bit-reversal table for fast zero-alloc FFT
const HANN_WIN = new Float32Array(FFT_SIZE);
const BIT_REV = new Uint16Array(FFT_SIZE);
const TWIDDLE_COS = new Float32Array(HALF_FFT);
const TWIDDLE_SIN = new Float32Array(HALF_FFT);

(() => {
  for (let i = 0; i < FFT_SIZE; i++) {
    HANN_WIN[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (FFT_SIZE - 1)));
    let x = i;
    let rev = 0;
    for (let b = 0; b < 8; b++) {
      rev = (rev << 1) | (x & 1);
      x >>= 1;
    }
    BIT_REV[i] = rev;
  }
  for (let k = 0; k < HALF_FFT; k++) {
    const angle = (-2 * Math.PI * k) / FFT_SIZE;
    TWIDDLE_COS[k] = Math.cos(angle);
    TWIDDLE_SIN[k] = Math.sin(angle);
  }
})();

function fft256InPlace(re: Float32Array, im: Float32Array): void {
  for (let i = 0; i < FFT_SIZE; i++) {
    const j = BIT_REV[i];
    if (j > i) {
      const tr = re[i]; re[i] = re[j]; re[j] = tr;
      const ti = im[i]; im[i] = im[j]; im[j] = ti;
    }
  }
  for (let size = 2; size <= FFT_SIZE; size <<= 1) {
    const half = size >> 1;
    const step = FFT_SIZE / size;
    for (let i = 0; i < FFT_SIZE; i += size) {
      let twIdx = 0;
      for (let k = 0; k < half; k++) {
        const wr = TWIDDLE_COS[twIdx];
        const wi = TWIDDLE_SIN[twIdx];
        const evenIdx = i + k;
        const oddIdx = evenIdx + half;
        const tr = wr * re[oddIdx] - wi * im[oddIdx];
        const ti = wr * im[oddIdx] + wi * re[oddIdx];
        re[oddIdx] = re[evenIdx] - tr;
        im[oddIdx] = im[evenIdx] - ti;
        re[evenIdx] += tr;
        im[evenIdx] += ti;
        twIdx += step;
      }
    }
  }
}

function downsampleToTarget(mono: Float32Array, sampleRate: number, targetSr = 11025, maxSec = 150) {
  const maxSamples = Math.min(mono.length, Math.floor(sampleRate * maxSec));
  const step = Math.max(1, Math.round(sampleRate / targetSr));
  const outLen = Math.floor(maxSamples / step);
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    // Simple box average acts as lightweight anti-alias filter
    const start = i * step;
    const end = Math.min(maxSamples, start + step);
    let sum = 0;
    for (let j = start; j < end; j++) sum += mono[j];
    out[i] = sum / (end - start);
  }
  return { pcm: out, sr: sampleRate / step };
}

function normalizeAdaptive(raw: Float32Array, halfWin = 16): Float32Array {
  const n = raw.length;
  const out = new Float32Array(n);
  let maxVal = 0;
  for (let i = 0; i < n; i++) {
    const s = Math.max(0, i - halfWin);
    const e = Math.min(n, i + halfWin + 1);
    let sum = 0;
    for (let k = s; k < e; k++) sum += raw[k];
    const mean = sum / (e - s);
    const v = raw[i] - mean * 0.72;
    if (v > 0) {
      out[i] = v;
      if (v > maxVal) maxVal = v;
    }
  }
  if (maxVal > 1e-6) {
    for (let i = 0; i < n; i++) out[i] /= maxVal;
  }
  return out;
}

export function computeSpectralFlux(mono: Float32Array, sampleRate: number) {
  const { pcm, sr } = downsampleToTarget(mono, sampleRate, 11025, 150);
  const hop = Math.max(64, Math.round(sr * 0.01)); // 10ms hop (100 Hz)
  const frameCount = Math.max(0, Math.floor((pcm.length - FFT_SIZE) / hop) + 1);
  const hopSec = hop / sr;

  const fullRaw = new Float32Array(frameCount);
  const bassChordRaw = new Float32Array(frameCount);
  const re = new Float32Array(FFT_SIZE);
  const im = new Float32Array(FFT_SIZE);
  const prevMag = new Float32Array(HALF_FFT);
  const curMag = new Float32Array(HALF_FFT);

  const gamma = 18;
  for (let f = 0; f < frameCount; f++) {
    const offset = f * hop;
    for (let i = 0; i < FFT_SIZE; i++) {
      re[i] = pcm[offset + i] * HANN_WIN[i];
      im[i] = 0;
    }
    fft256InPlace(re, im);

    let fullFlux = 0;
    let bcFlux = 0;
    for (let k = 1; k <= 110 && k < HALF_FFT; k++) {
      const mag = Math.sqrt(re[k] * re[k] + im[k] * im[k]);
      const logMag = Math.log1p(gamma * mag);
      curMag[k] = logMag;
      const diff = logMag - prevMag[k];
      if (diff > 0) {
        if (k <= 15) {
          // Bass & piano chord fundamentals (~43–650 Hz) emphasized 1.6x
          fullFlux += diff * 1.6;
          bcFlux += diff;
        } else {
          fullFlux += diff;
        }
      }
      prevMag[k] = logMag;
    }
    fullRaw[f] = f === 0 ? 0 : fullFlux;
    bassChordRaw[f] = f === 0 ? 0 : bcFlux;
  }

  return {
    flux: normalizeAdaptive(fullRaw, 18),
    bassChordFlux: normalizeAdaptive(bassChordRaw, 20),
    hopSec,
  };
}

export function pickOnsetPeaks(flux: Float32Array, hopSec: number): OnsetPeak[] {
  const n = flux.length;
  const minGapFrames = Math.max(4, Math.round(0.12 / hopSec));
  const threshold = 0.16;
  const peaks: OnsetPeak[] = [];
  let lastIdx = -minGapFrames;

  for (let i = 1; i < n - 1; i++) {
    const v = flux[i];
    if (v < threshold) continue;
    if (v < flux[i - 1] || v < flux[i + 1]) continue;

    if (i - lastIdx < minGapFrames) {
      if (peaks.length > 0 && v > peaks[peaks.length - 1].strength) {
        const denom = flux[i - 1] - 2 * v + flux[i + 1];
        const delta = Math.abs(denom) > 1e-6 ? Math.max(-0.5, Math.min(0.5, (0.5 * (flux[i - 1] - flux[i + 1])) / denom)) : 0;
        peaks[peaks.length - 1] = { timeSec: (i + delta) * hopSec, strength: v };
        lastIdx = i;
      }
      continue;
    }

    const denom = flux[i - 1] - 2 * v + flux[i + 1];
    const delta = Math.abs(denom) > 1e-6 ? Math.max(-0.5, Math.min(0.5, (0.5 * (flux[i - 1] - flux[i + 1])) / denom)) : 0;
    peaks.push({ timeSec: (i + delta) * hopSec, strength: v });
    lastIdx = i;
  }
  return peaks;
}

function sampleFluxPeak(flux: Float32Array, hopSec: number, tSec: number, sigmaSec: number): number {
  const centerF = tSec / hopSec;
  const radius = Math.max(1, Math.ceil((sigmaSec * 2.2) / hopSec));
  const startF = Math.max(0, Math.floor(centerF - radius));
  const endF = Math.min(flux.length - 1, Math.ceil(centerF + radius));
  const inv2Sig2 = 1 / (2 * sigmaSec * sigmaSec);
  let best = 0;
  for (let f = startF; f <= endF; f++) {
    const dt = f * hopSec - tSec;
    const w = flux[f] * Math.exp(-dt * dt * inv2Sig2);
    if (w > best) best = w;
  }
  return best;
}

function gatherTempoCandidates(
  flux: Float32Array,
  hopSec: number,
  peaks: OnsetPeak[],
  hintBpm?: number,
): number[] {
  const candidates: number[] = [];
  const pushUnique = (bpm: number) => {
    if (!Number.isFinite(bpm) || bpm < 55 || bpm > 175) return;
    if (candidates.every((c) => Math.abs(c - bpm) > 3.2)) {
      candidates.push(bpm);
    }
  };

  // 1. Harmonic-reinforced autocorrelation across full range [55..175 BPM]
  const n = flux.length;
  const minLag = Math.max(3, Math.floor(60 / (175 * hopSec)));
  const maxLag = Math.min(Math.floor(n / 4), Math.ceil(60 / (55 * hopSec)));
  const acfScores: Array<{ bpm: number; score: number }> = [];
  for (let lag = minLag; lag <= maxLag; lag++) {
    let r1 = 0, r2 = 0, r4 = 0;
    const lim2 = n - lag * 2;
    const lim4 = n - lag * 4;
    for (let i = 0; i < n - lag; i++) {
      const a = flux[i];
      if (a <= 0.02) continue;
      r1 += a * flux[i + lag];
      if (i < lim2) r2 += a * flux[i + lag * 2];
      if (i < lim4) r4 += a * flux[i + lag * 4];
    }
    const candBpm = 60 / (lag * hopSec);
    const dist = (candBpm - 102) / 56;
    const prior = 0.86 + 0.14 * Math.exp(-0.5 * dist * dist);
    acfScores.push({ bpm: candBpm, score: (r1 + 0.55 * r2 + 0.35 * r4) * prior });
  }
  acfScores.sort((a, b) => b.score - a.score);
  for (const s of acfScores) {
    pushUnique(s.bpm);
    if (candidates.length >= 4) break;
  }

  // 2. Inter-Onset Interval (IOI) histogram from strongest 60 attack peaks (handles 1-bar / 2-bar piano chords!)
  const topPeaks = [...peaks].sort((a, b) => b.strength - a.strength).slice(0, 60).sort((a, b) => a.timeSec - b.timeSec);
  const ioiBins = new Float32Array(120); // 55..174 BPM (1 BPM bins)
  for (let i = 0; i < topPeaks.length; i++) {
    for (let j = i + 1; j < Math.min(topPeaks.length, i + 10); j++) {
      const dt = topPeaks[j].timeSec - topPeaks[i].timeSec;
      if (dt < 0.34 || dt > 9.5) continue;
      const weight = topPeaks[i].strength * topPeaks[j].strength;
      for (const beats of [1, 2, 4, 8]) {
        const bpm = (60 * beats) / dt;
        if (bpm >= 58 && bpm <= 165) {
          const bin = Math.round(bpm) - 55;
          if (bin >= 0 && bin < ioiBins.length) {
            ioiBins[bin] += weight * (beats === 1 ? 1.0 : beats === 4 ? 0.85 : 0.7);
          }
        }
      }
    }
  }
  const ioiRanked: Array<{ bpm: number; score: number }> = [];
  for (let b = 0; b < ioiBins.length; b++) {
    if (ioiBins[b] > 0) ioiRanked.push({ bpm: b + 55, score: ioiBins[b] });
  }
  ioiRanked.sort((a, b) => b.score - a.score);
  for (const item of ioiRanked.slice(0, 3)) {
    pushUnique(item.bpm);
  }

  // 3. Hint BPM & octave twins added as extra candidates ONLY (never restricting search!)
  if (hintBpm && hintBpm >= 40 && hintBpm <= 220) {
    pushUnique(hintBpm);
    pushUnique(hintBpm * 0.5);
    pushUnique(hintBpm * 2);
  }

  return candidates.length > 0 ? candidates : [92];
}

export function trackBeatGridFromPcm(
  mono: Float32Array,
  sampleRate: number,
  opts: SpectralTrackOptions = {},
): SpectralBeatResult {
  const beatsPerBar: 3 | 4 = opts.beatsPerBar === 3 ? 3 : 4;
  const { flux, bassChordFlux, hopSec } = computeSpectralFlux(mono, sampleRate);
  if (flux.length < 40) {
    return { bpm: opts.hintBpm ?? 92, firstBeatSec: 0, onsetPeaks: [], confidence: 0 };
  }

  const onsetPeaks = pickOnsetPeaks(flux, hopSec);
  const candidates = gatherTempoCandidates(flux, hopSec, onsetPeaks, opts.hintBpm);
  const maxTimeSec = flux.length * hopSec;
  const sigmaSec = Math.max(0.02, Math.min(0.036, hopSec * 2.4));

  // Step B: Fine 0.1-BPM Comb Filter (2-stage: 0.3 BPM coarse -> 0.1 BPM fine around winner)
  let bestBpm = candidates[0];
  let bestPhase = 0;
  let bestCombScore = -1;
  let sumComb = 0;
  let combCount = 0;

  const evalBpmComb = (bpmTry: number, phases: number) => {
    const beatSec = 60 / bpmTry;
    let maxPhaseScore = 0;
    let winPhase = 0;
    for (let p = 0; p < phases; p++) {
      const phase = (p / phases) * beatSec;
      let sum = 0;
      let ticks = 0;
      for (let t = phase; t < maxTimeSec; t += beatSec) {
        sum += sampleFluxPeak(flux, hopSec, t, sigmaSec);
        ticks++;
      }
      const avg = ticks > 0 ? sum / ticks : 0;
      if (avg > maxPhaseScore) {
        maxPhaseScore = avg;
        winPhase = phase;
      }
    }
    return { score: maxPhaseScore, phase: winPhase };
  };

  for (const cand of candidates) {
    const startBpm = Math.max(52, Math.floor((cand - 3.0) * 10) / 10);
    const endBpm = Math.min(180, Math.ceil((cand + 3.0) * 10) / 10);
    let localBestBpm = cand;
    let localBestScore = -1;
    for (let b = startBpm; b <= endBpm + 0.001; b += 0.3) {
      const bpmTry = Math.round(b * 10) / 10;
      const { score } = evalBpmComb(bpmTry, 16);
      sumComb += score;
      combCount++;
      if (score > localBestScore) {
        localBestScore = score;
        localBestBpm = bpmTry;
      }
    }
    const fineStart = Math.max(52, Math.round((localBestBpm - 0.5) * 10) / 10);
    const fineEnd = Math.min(180, Math.round((localBestBpm + 0.5) * 10) / 10);
    for (let b = fineStart; b <= fineEnd + 0.001; b += 0.1) {
      const bpmTry = Math.round(b * 10) / 10;
      const { score, phase } = evalBpmComb(bpmTry, 24);
      if (score > bestCombScore) {
        bestCombScore = score;
        bestBpm = bpmTry;
        bestPhase = phase;
      }
    }
  }

  // Step C: 0.01-BPM RANSAC + Weighted OLS fit directly on transient attack peaks
  let beatSec = 60 / bestBpm;
  let phase = bestPhase;
  const strongPeaks = onsetPeaks.filter((p) => p.strength >= 0.25);

  for (let iter = 0; iter < 2; iter++) {
    let sumW = 0, sumK = 0, sumT = 0;
    const inliers: Array<{ k: number; t: number; w: number }> = [];
    for (const pk of strongPeaks) {
      const k = Math.round((pk.timeSec - phase) / beatSec);
      const pred = phase + k * beatSec;
      const err = Math.abs(pk.timeSec - pred);
      if (err <= 0.048) {
        const w = pk.strength * pk.strength;
        inliers.push({ k, t: pk.timeSec, w });
        sumW += w;
        sumK += w * k;
        sumT += w * pk.timeSec;
      }
    }
    if (inliers.length >= 6 && sumW > 0) {
      const meanK = sumK / sumW;
      const meanT = sumT / sumW;
      let num = 0, den = 0;
      for (const x of inliers) {
        const dk = x.k - meanK;
        num += x.w * dk * (x.t - meanT);
        den += x.w * dk * dk;
      }
      if (den > 0) {
        const newBeatSec = num / den;
        const newBpm = 60 / newBeatSec;
        if (Math.abs(newBpm - bestBpm) <= 1.2 && newBpm >= 45 && newBpm <= 210) {
          beatSec = newBeatSec;
          const intercept = meanT - newBeatSec * meanK;
          phase = ((intercept % beatSec) + beatSec) % beatSec;
        }
      }
    }
  }

  const finalBpm = Math.round((60 / beatSec) * 100) / 100;
  const finalBeatSec = 60 / finalBpm;

  // Step D: True Downbeat B1 lock across the beatsPerBar shifts using bassChordFlux + valley-to-attack
  const barSec = finalBeatSec * beatsPerBar;
  let bestShift = 0;
  let bestShiftScore = -1;
  for (let shift = 0; shift < beatsPerBar; shift++) {
    const startSec = phase + shift * finalBeatSec;
    let score = 0;
    let evenBar = 0;
    let oddBar = 0;
    let barIdx = 0;
    for (let tBar = startSec; tBar < maxTimeSec; tBar += barSec) {
      const bc = sampleFluxPeak(bassChordFlux, hopSec, tBar, sigmaSec);
      const fl = sampleFluxPeak(flux, hopSec, tBar, sigmaSec);
      const b1Val = bc * 1.8 + fl * 1.2;
      score += b1Val;
      if (barIdx % 2 === 0) evenBar += b1Val;
      else oddBar += b1Val;
      barIdx++;
    }
    if (evenBar > oddBar * 1.03) score *= 1.01;
    if (score > bestShiftScore) {
      bestShiftScore = score;
      bestShift = shift;
    }
  }

  const rawDownbeat = phase + bestShift * finalBeatSec;
  const firstBeatSec = Math.round((((rawDownbeat % barSec) + barSec) % barSec) * 1000) / 1000;
  const meanComb = combCount > 0 ? sumComb / combCount : 0;
  const confidence =
    meanComb > 1e-6 ? Math.min(1, Math.max(0, (bestCombScore - meanComb) / (meanComb * 1.5))) : 0;

  return {
    bpm: finalBpm,
    firstBeatSec,
    onsetPeaks,
    confidence: Math.round(confidence * 100) / 100,
  };
}
