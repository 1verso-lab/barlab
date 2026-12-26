import { describe, expect, it } from 'vitest';
import {
  detectSyncBeepOffsetSec,
  SYNC_BEEP_DURATION_SEC,
  SYNC_BEEP_FREQ_HZ,
} from '../acousticSync';

describe('acousticSync', () => {
  it('detects the end of a 40ms 2600 Hz sync beep inside noisy room audio', () => {
    const sr = 22050;
    const durationSec = 2.5;
    const total = Math.floor(sr * durationSec);
    const pcm = new Float32Array(total);

    // Deterministic gentle room noise + low-freq speech rumble
    let seed = 1337;
    const rand = () => {
      seed = (seed * 16807) % 2147483647;
      return (seed / 2147483647) * 2 - 1;
    };
    for (let i = 0; i < total; i++) {
      const t = i / sr;
      pcm[i] = rand() * 0.03 + Math.sin(2 * Math.PI * 180 * t) * 0.05;
    }

    // Embed 40ms 2600 Hz sync beep starting at 0.65s
    const beepStartSec = 0.65;
    const startSample = Math.floor(beepStartSec * sr);
    const beepSamples = Math.floor(SYNC_BEEP_DURATION_SEC * sr);
    for (let i = 0; i < beepSamples; i++) {
      const dt = i / sr;
      pcm[startSample + i] += Math.sin(2 * Math.PI * SYNC_BEEP_FREQ_HZ * dt) * 0.55;
    }

    const res = detectSyncBeepOffsetSec(pcm, sr);
    expect(res.found).toBe(true);
    expect(Math.abs(res.offsetSec - (beepStartSec + SYNC_BEEP_DURATION_SEC))).toBeLessThanOrEqual(0.025);
  });

  it('returns found=false when no sync beep is present', () => {
    const sr = 22050;
    const pcm = new Float32Array(sr * 2);
    for (let i = 0; i < pcm.length; i++) {
      pcm[i] = Math.sin((2 * Math.PI * 220 * i) / sr) * 0.1;
    }
    const res = detectSyncBeepOffsetSec(pcm, sr);
    expect(res.found).toBe(false);
    expect(res.offsetSec).toBe(0);
  });
});
