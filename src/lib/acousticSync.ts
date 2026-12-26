/**
 * Acoustic Sync Click DSP (Premiere / DaVinci style audio sync).
 *
 * PC speakers emit a short 40ms 2600 Hz sync beep right before beat playback starts.
 * When the phone finishes recording, the PC detects the exact millisecond the beep ends
 * inside the uploaded room recording via Goertzel tone energy ratio, cutting Wi-Fi latency
 * down to ~5–15ms without relying on synchronized system clocks.
 */

export const SYNC_BEEP_FREQ_HZ = 2600;
export const SYNC_BEEP_DURATION_SEC = 0.04;

export interface SyncBeepDetection {
  offsetSec: number;
  confidence: number;
  found: boolean;
}

/**
 * Plays a crisp 40ms 2600 Hz sync beep through the PC audio output
 * and resolves right when the beep finishes so beat playback can begin immediately after.
 */
export function playSyncBeep(): Promise<void> {
  return new Promise((resolve) => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new AudioCtx();
      const start = () => {
        const now = ctx.currentTime + 0.01;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(SYNC_BEEP_FREQ_HZ, now);

        gain.gain.setValueAtTime(0.0001, now);
        gain.gain.linearRampToValueAtTime(0.65, now + 0.004);
        gain.gain.setValueAtTime(0.65, now + SYNC_BEEP_DURATION_SEC - 0.005);
        gain.gain.linearRampToValueAtTime(0.0001, now + SYNC_BEEP_DURATION_SEC);

        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + SYNC_BEEP_DURATION_SEC + 0.005);

        window.setTimeout(() => {
          void ctx.close().catch(() => undefined);
          resolve();
        }, Math.ceil((SYNC_BEEP_DURATION_SEC + 0.015) * 1000));
      };
      if (ctx.state === 'suspended') {
        void ctx.resume().then(start).catch(() => resolve());
      } else {
        start();
      }
    } catch {
      resolve();
    }
  });
}

/**
 * Computes narrowband Goertzel energy ratio at SYNC_BEEP_FREQ_HZ over a sliding window
 * inside the first `maxSearchSec` seconds of mono PCM audio.
 */
export function detectSyncBeepOffsetSec(
  mono: Float32Array,
  sampleRate: number,
  maxSearchSec = 4.5,
): SyncBeepDetection {
  const maxSamples = Math.min(mono.length, Math.floor(sampleRate * maxSearchSec));
  const winSize = Math.max(64, Math.round(sampleRate * 0.015)); // 15ms window
  const hopSize = Math.max(32, Math.round(sampleRate * 0.005)); // 5ms hop
  if (maxSamples < winSize * 2 || sampleRate < SYNC_BEEP_FREQ_HZ * 2.1) {
    return { offsetSec: 0, confidence: 0, found: false };
  }

  const omega = (2 * Math.PI * SYNC_BEEP_FREQ_HZ) / sampleRate;
  const coeff = 2 * Math.cos(omega);
  const frames = Math.floor((maxSamples - winSize) / hopSize) + 1;
  const toneEnergies = new Float32Array(frames);
  const purities = new Float32Array(frames);

  let medianSum = 0;
  for (let f = 0; f < frames; f++) {
    const start = f * hopSize;
    let s1 = 0;
    let s2 = 0;
    let totalSq = 0;
    for (let i = 0; i < winSize; i++) {
      const x = mono[start + i];
      totalSq += x * x;
      const s0 = x + coeff * s1 - s2;
      s2 = s1;
      s1 = s0;
    }
    const tonePow = Math.max(0, s1 * s1 + s2 * s2 - coeff * s1 * s2) / ((winSize * winSize) / 2);
    const totalPow = totalSq / winSize + 1e-10;
    const purity = Math.min(1, tonePow / totalPow);
    // Combine absolute tone amplitude with spectral purity at 2600 Hz
    const score = Math.sqrt(tonePow) * (0.25 + purity * 1.75);
    toneEnergies[f] = score;
    purities[f] = purity;
    medianSum += score;
  }

  // Use lower 75% mean as noise baseline to avoid the beep skewing its own SNR
  const sorted = Array.from(toneEnergies).sort((a, b) => a - b);
  const baseCount = Math.max(1, Math.floor(sorted.length * 0.75));
  let baseSum = 0;
  for (let i = 0; i < baseCount; i++) baseSum += sorted[i];
  const baseline = Math.max(1e-6, baseSum / baseCount || medianSum / frames);

  let peakIdx = 0;
  let peakScore = 0;
  for (let f = 0; f < frames; f++) {
    if (toneEnergies[f] > peakScore) {
      peakScore = toneEnergies[f];
      peakIdx = f;
    }
  }

  const snr = peakScore / baseline;
  const peakPurity = purities[peakIdx];
  if (snr < 3.5 || peakPurity < 0.25) {
    return { offsetSec: 0, confidence: 0, found: false };
  }

  // Walk backward to beep start, then add SYNC_BEEP_DURATION_SEC for exact beat-start instant
  const threshold = peakScore * 0.45;
  let startIdx = peakIdx;
  while (startIdx > 0 && toneEnergies[startIdx - 1] >= threshold) {
    startIdx--;
  }
  const beepStartSec = (startIdx * hopSize) / sampleRate;
  const offsetSec = Math.max(0, Math.round((beepStartSec + SYNC_BEEP_DURATION_SEC) * 1000) / 1000);
  const confidence = Math.min(1, Math.round((snr / 12) * 100) / 100);
  return { offsetSec, confidence, found: true };
}

export async function detectSyncBeepFromBlob(blob: Blob): Promise<SyncBeepDetection> {
  try {
    const arrayBuffer = await blob.arrayBuffer();
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new AudioCtx();
    try {
      const buffer = await ctx.decodeAudioData(arrayBuffer.slice(0));
      const ch0 = buffer.getChannelData(0);
      return detectSyncBeepOffsetSec(ch0, buffer.sampleRate);
    } finally {
      await ctx.close().catch(() => undefined);
    }
  } catch {
    return { offsetSec: 0, confidence: 0, found: false };
  }
}
