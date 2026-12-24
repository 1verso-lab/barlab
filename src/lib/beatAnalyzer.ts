import type { BeatSection, BlockType } from '../types';

export interface BeatAnalysisResult {
  durationSec: number;
  bpm: number;
  firstBeatSec: number;
  waveformPeaks: number[];
  sections: BeatSection[];
  kickTimes: number[];
  snareTimes: number[];
}

function makeId(prefix = 'sec'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

/**
 * Mixes decoded AudioBuffer down to a mono Float32Array.
 */
function mixToMono(buffer: AudioBuffer): Float32Array {
  const { numberOfChannels, length } = buffer;
  if (numberOfChannels === 1) {
    return buffer.getChannelData(0);
  }
  const mono = new Float32Array(length);
  const scale = 1 / numberOfChannels;
  for (let ch = 0; ch < numberOfChannels; ch++) {
    const data = buffer.getChannelData(ch);
    for (let i = 0; i < length; i++) {
      mono[i] += data[i] * scale;
    }
  }
  return mono;
}

/**
 * Computes downsampled normalized peaks for crisp canvas waveform drawing.
 */
function computeWaveformPeaks(mono: Float32Array, targetBars = 220): number[] {
  const blockSize = Math.max(1, Math.floor(mono.length / targetBars));
  const peaks: number[] = [];
  let maxPeak = 0.0001;

  for (let i = 0; i < targetBars; i++) {
    const start = i * blockSize;
    const end = Math.min(mono.length, start + blockSize);
    let peak = 0;
    // Stride to keep decoding instantaneous even on 6-minute WAVs
    const stride = Math.max(1, Math.floor((end - start) / 256));
    for (let j = start; j < end; j += stride) {
      const abs = Math.abs(mono[j]);
      if (abs > peak) peak = abs;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }

  return peaks.map((p) => Math.round((p / maxPeak) * 100) / 100);
}

/**
 * Computes energy + positive onset flux envelope (~43 frames/sec).
 */
function computeEnvelopes(mono: Float32Array, sampleRate: number) {
  const hopSize = Math.max(256, Math.round(sampleRate * 0.023));
  const frameCount = Math.floor(mono.length / hopSize);
  const rms = new Float32Array(frameCount);
  const onset = new Float32Array(frameCount);

  let prevRms = 0;
  for (let f = 0; f < frameCount; f++) {
    const start = f * hopSize;
    const end = Math.min(mono.length, start + hopSize);
    let sumSq = 0;
    const stride = Math.max(1, Math.floor((end - start) / 128));
    let count = 0;
    for (let i = start; i < end; i += stride) {
      const v = mono[i];
      sumSq += v * v;
      count++;
    }
    const cur = count > 0 ? Math.sqrt(sumSq / count) : 0;
    rms[f] = cur;
    const diff = cur - prevRms;
    onset[f] = diff > 0 ? diff : 0;
    prevRms = cur * 0.72 + prevRms * 0.28;
  }

  return { rms, onset, hopSec: hopSize / sampleRate };
}

/**
 * Detects BPM in [68..162] using weighted autocorrelation on the onset envelope.
 */
function detectBpm(onset: Float32Array, hopSec: number): number {
  if (onset.length < 100) return 92;

  // Analyze up to the first 90 seconds (or middle if track is very long) for speed & accuracy
  const maxFrames = Math.min(onset.length, Math.floor(90 / hopSec));
  const startFrame = onset.length > maxFrames * 1.4 ? Math.floor(onset.length * 0.12) : 0;
  const endFrame = Math.min(onset.length, startFrame + maxFrames);
  const sliceLen = endFrame - startFrame;

  const minBpm = 68;
  const maxBpm = 162;
  const minLag = Math.max(1, Math.round(60 / (maxBpm * hopSec)));
  const maxLag = Math.min(sliceLen - 1, Math.round(60 / (minBpm * hopSec)));

  let bestScore = -1;
  let bestBpm = 92;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    for (let i = startFrame; i < endFrame - lag; i++) {
      corr += onset[i] * onset[i + lag];
    }
    const candidateBpm = 60 / (lag * hopSec);
    // Gentle Gaussian prior centered around 95 BPM (classic hip-hop / jazz rap pocket)
    const distFromCenter = (candidateBpm - 95) / 48;
    const prior = Math.exp(-0.5 * distFromCenter * distFromCenter * 0.55);
    const score = corr * (0.78 + 0.22 * prior);

    if (score > bestScore) {
      bestScore = score;
      bestBpm = candidateBpm;
    }
  }

  // Round to nearest integer BPM in safe bounds
  return Math.max(60, Math.min(180, Math.round(bestBpm)));
}

/**
 * Estimates the first beat phase offset (in seconds) maximizing onset energy on beat ticks.
 */
function detectFirstBeatSec(onset: Float32Array, hopSec: number, bpm: number): number {
  const beatSec = 60 / bpm;
  const candidates = 32;
  const maxDurationSec = Math.min(onset.length * hopSec, 45);
  let bestPhase = 0;
  let bestEnergy = -1;

  for (let c = 0; c < candidates; c++) {
    const phase = (c / candidates) * beatSec;
    let energy = 0;
    let ticks = 0;
    for (let t = phase; t < maxDurationSec; t += beatSec) {
      const f = Math.round(t / hopSec);
      if (f >= 0 && f < onset.length) {
        // Check tiny neighborhood ±1 frame for transient tolerance
        const local = Math.max(
          onset[f],
          f > 0 ? onset[f - 1] : 0,
          f + 1 < onset.length ? onset[f + 1] : 0,
        );
        energy += local;
        ticks++;
      }
    }
    const avg = ticks > 0 ? energy / ticks : 0;
    if (avg > bestEnergy) {
      bestEnergy = avg;
      bestPhase = phase;
    }
  }

  return Math.round(bestPhase * 100) / 100;
}

/**
 * Segments track into Intro / Verse / Hook / Bridge / Outro using bar-aligned energy shifts.
 */
function segmentSections(
  rms: Float32Array,
  hopSec: number,
  durationSec: number,
  bpm: number,
  firstBeatSec: number,
): BeatSection[] {
  const barSec = (60 / bpm) * 4;
  const chunkBars = durationSec >= barSec * 48 ? 8 : 4;
  const chunkSec = barSec * chunkBars;

  const chunks: Array<{ startSec: number; endSec: number; energy: number }> = [];
  let cursor = Math.max(0, firstBeatSec);

  // Include tiny leading silence if > 1.5s
  if (cursor > 1.5) {
    chunks.push({ startSec: 0, endSec: cursor, energy: 0.05 });
  } else {
    cursor = 0;
  }

  while (cursor < durationSec - 0.5) {
    const endSec = Math.min(durationSec, cursor + chunkSec);
    const fStart = Math.max(0, Math.floor(cursor / hopSec));
    const fEnd = Math.min(rms.length, Math.ceil(endSec / hopSec));
    let sum = 0;
    for (let f = fStart; f < fEnd; f++) {
      sum += rms[f];
    }
    const avg = fEnd > fStart ? sum / (fEnd - fStart) : 0;
    chunks.push({ startSec: cursor, endSec, energy: avg });
    cursor = endSec;
  }

  if (chunks.length === 0) {
    return [
      { id: makeId(), label: 'Verse 1', type: 'verse', startSec: 0, endSec: durationSec, energy: 0.6 },
    ];
  }

  // Normalize energy 0..1
  let minE = Infinity;
  let maxE = 0.0001;
  for (const c of chunks) {
    if (c.energy < minE) minE = c.energy;
    if (c.energy > maxE) maxE = c.energy;
  }
  const range = Math.max(0.0001, maxE - minE);
  const normChunks = chunks.map((c) => ({
    ...c,
    norm: (c.energy - minE) / range,
  }));

  // Group adjacent chunks with similar energy levels into sections (max ~16 bars if steady)
  const levelOf = (n: number): 'low' | 'mid' | 'high' => {
    if (n < 0.34) return 'low';
    if (n < 0.68) return 'mid';
    return 'high';
  };

  const merged: Array<{ startSec: number; endSec: number; energySum: number; count: number; level: 'low' | 'mid' | 'high' }> = [];
  for (const c of normChunks) {
    const lv = levelOf(c.norm);
    const prev = merged[merged.length - 1];
    const prevDuration = prev ? prev.endSec - prev.startSec : 0;
    const isTooLong = prevDuration >= barSec * 15.5;
    if (prev && prev.level === lv && !isTooLong) {
      prev.endSec = c.endSec;
      prev.energySum += c.norm;
      prev.count += 1;
    } else {
      merged.push({
        startSec: c.startSec,
        endSec: c.endSec,
        energySum: c.norm,
        count: 1,
        level: lv,
      });
    }
  }

  // Label sections musically
  let verseCount = 0;
  let hookCount = 0;
  let bridgeCount = 0;
  const sections: BeatSection[] = merged.map((seg, idx) => {
    const avgEnergy = Math.round((seg.energySum / seg.count) * 100) / 100;
    const isFirst = idx === 0;
    const isLast = idx === merged.length - 1;
    let type: BlockType = 'verse';
    let label = '';

    if (isFirst && merged.length > 1 && avgEnergy < 0.55) {
      type = 'intro';
      label = 'Intro';
    } else if (isLast && merged.length > 2 && avgEnergy < 0.52) {
      type = 'outro';
      label = 'Outro';
    } else if (seg.level === 'high') {
      hookCount++;
      type = 'hook';
      label = `Hook ${hookCount}`;
    } else if (seg.level === 'low' && !isFirst && !isLast) {
      bridgeCount++;
      type = 'bridge';
      label = bridgeCount > 1 ? `Bridge ${bridgeCount}` : 'Bridge';
    } else {
      verseCount++;
      type = 'verse';
      label = `Verse ${verseCount}`;
    }

    return {
      id: makeId(),
      label,
      type,
      startSec: Math.round(seg.startSec * 100) / 100,
      endSec: Math.round(seg.endSec * 100) / 100,
      energy: avgEnergy,
    };
  });

  return sections;
}

/**
 * DSP nhẹ nhận diện Kick (trầm 40–130Hz) và Snare/Clap (trung-cao 1.1kHz–3.8kHz)
 * bằng bộ lọc Biquad IIR trên tín hiệu mono đã giảm mẫu ~11kHz (chạy < 35ms).
 */
function detectKickAndSnare(
  mono: Float32Array,
  sampleRate: number,
): { kickTimes: number[]; snareTimes: number[] } {
  const decim = Math.max(1, Math.round(sampleRate / 11025));
  const sr = sampleRate / decim;
  const dsLen = Math.floor(mono.length / decim);
  if (dsLen < 256) return { kickTimes: [], snareTimes: [] };

  const ds = new Float32Array(dsLen);
  for (let i = 0; i < dsLen; i++) {
    ds[i] = mono[i * decim];
  }

  // 1) Lowpass Biquad @ 125Hz (Q=0.707) cho Kick
  const lpW0 = (2 * Math.PI * 125) / sr;
  const lpCos = Math.cos(lpW0);
  const lpAlpha = Math.sin(lpW0) / (2 * 0.707);
  const lpA0 = 1 + lpAlpha;
  const lpB0 = ((1 - lpCos) / 2) / lpA0;
  const lpB1 = (1 - lpCos) / lpA0;
  const lpB2 = lpB0;
  const lpA1 = (-2 * lpCos) / lpA0;
  const lpA2 = (1 - lpAlpha) / lpA0;

  // 2) Bandpass Biquad @ 1900Hz (Q=1.1) cho Snare / Clap
  const bpW0 = (2 * Math.PI * Math.min(1900, sr * 0.42)) / sr;
  const bpCos = Math.cos(bpW0);
  const bpAlpha = Math.sin(bpW0) / (2 * 1.1);
  const bpA0 = 1 + bpAlpha;
  const bpB0 = bpAlpha / bpA0;
  const bpB1 = 0;
  const bpB2 = -bpAlpha / bpA0;
  const bpA1 = (-2 * bpCos) / bpA0;
  const bpA2 = (1 - bpAlpha) / bpA0;

  const hop = Math.max(64, Math.round(sr * 0.012)); // ~12ms frames
  const frames = Math.floor(dsLen / hop);
  const lowEnv = new Float32Array(frames);
  const snareEnv = new Float32Array(frames);

  let lx1 = 0, lx2 = 0, ly1 = 0, ly2 = 0;
  let bx1 = 0, bx2 = 0, by1 = 0, by2 = 0;

  for (let f = 0; f < frames; f++) {
    const start = f * hop;
    const end = Math.min(dsLen, start + hop);
    let lowSq = 0;
    let snSq = 0;
    for (let i = start; i < end; i++) {
      const x = ds[i];
      const ly = lpB0 * x + lpB1 * lx1 + lpB2 * lx2 - lpA1 * ly1 - lpA2 * ly2;
      lx2 = lx1; lx1 = x; ly2 = ly1; ly1 = ly;
      lowSq += ly * ly;

      const by = bpB0 * x + bpB1 * bx1 + bpB2 * bx2 - bpA1 * by1 - bpA2 * by2;
      bx2 = bx1; bx1 = x; by2 = by1; by1 = by;
      snSq += by * by;
    }
    const n = end - start;
    lowEnv[f] = Math.sqrt(lowSq / n);
    snareEnv[f] = Math.sqrt(snSq / n);
  }

  const hopSec = hop / sr;

  const pickPeaks = (
    env: Float32Array,
    mult: number,
    minGapSec: number,
    floorRatio: number,
  ): number[] => {
    const flux = new Float32Array(env.length);
    let maxFlux = 0;
    for (let i = 1; i < env.length; i++) {
      const d = env[i] - env[i - 1];
      flux[i] = d > 0 ? d : 0;
      if (flux[i] > maxFlux) maxFlux = flux[i];
    }
    if (maxFlux <= 1e-6) return [];

    const win = Math.max(6, Math.round(0.32 / hopSec));
    const minGapFrames = Math.max(4, Math.round(minGapSec / hopSec));
    const absFloor = maxFlux * floorRatio;
    const out: number[] = [];
    let lastPicked = -minGapFrames;

    for (let i = 2; i < flux.length - 2; i++) {
      const cur = flux[i];
      if (cur < absFloor) continue;
      if (cur < flux[i - 1] || cur < flux[i + 1]) continue;
      if (i - lastPicked < minGapFrames) continue;

      const s = Math.max(0, i - win);
      const e = Math.min(flux.length, i + win);
      let sum = 0;
      for (let k = s; k < e; k++) sum += flux[k];
      const localAvg = sum / (e - s);

      if (cur > localAvg * mult) {
        out.push(Math.round(i * hopSec * 100) / 100);
        lastPicked = i;
      }
    }
    return out;
  };

  const kickTimes = pickPeaks(lowEnv, 2.35, 0.2, 0.14);
  const snareTimes = pickPeaks(snareEnv, 2.55, 0.24, 0.16);
  return { kickTimes, snareTimes };
}

export async function analyzeAudioBlob(blob: Blob): Promise<BeatAnalysisResult> {
  const arrayBuffer = await blob.arrayBuffer();
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const durationSec = buffer.duration;
    const mono = mixToMono(buffer);
    const waveformPeaks = computeWaveformPeaks(mono, 260);
    const { rms, onset, hopSec } = computeEnvelopes(mono, buffer.sampleRate);
    const bpm = detectBpm(onset, hopSec);
    const firstBeatSec = detectFirstBeatSec(onset, hopSec, bpm);
    const sections = segmentSections(rms, hopSec, durationSec, bpm, firstBeatSec);
    const { kickTimes, snareTimes } = detectKickAndSnare(mono, buffer.sampleRate);

    return {
      durationSec,
      bpm,
      firstBeatSec,
      waveformPeaks,
      sections,
      kickTimes,
      snareTimes,
    };
  } finally {
    await ctx.close().catch(() => undefined);
  }
}

export function getBarNumberAtTime(sec: number, bpm: number, firstBeatSec = 0): number {
  const safeBpm = Math.max(40, bpm || 92);
  const barSec = (60 / safeBpm) * 4;
  return Math.max(1, Math.floor(Math.max(0, sec - firstBeatSec) / barSec) + 1);
}

export function getTimeAtBar(bar: number, bpm: number, firstBeatSec = 0): number {
  const safeBpm = Math.max(40, bpm || 92);
  const barSec = (60 / safeBpm) * 4;
  return Math.max(0, firstBeatSec + Math.max(0, bar - 1) * barSec);
}

export function snapToNearestBeat(sec: number, bpm: number, firstBeatSec = 0): number {
  const safeBpm = Math.max(40, bpm || 92);
  const beatSec = 60 / safeBpm;
  const rel = sec - firstBeatSec;
  const snapped = Math.round(rel / beatSec) * beatSec + firstBeatSec;
  return Math.max(0, Math.round(snapped * 100) / 100);
}
