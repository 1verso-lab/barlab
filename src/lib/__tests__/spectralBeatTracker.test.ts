import { describe, expect, it } from 'vitest';
import { trackBeatGridFromPcm } from '../spectralBeatTracker';

function synthesizePianoTrack(
  bpm: number,
  firstBeatSec: number,
  beatsPerBar: 3 | 4,
  durationSec = 45,
  sampleRate = 22050,
  chordEveryBeats = 8,
): Float32Array {
  const total = Math.floor(durationSec * sampleRate);
  const pcm = new Float32Array(total);
  const beatSec = 60 / bpm;

  const chordFreqs = [
    [130.81, 196.0, 261.63, 329.63], // C major
    [110.0, 164.81, 220.0, 261.63],  // A minor
    [174.61, 220.0, 261.63, 349.23], // F major
    [196.0, 246.94, 293.66, 392.0],  // G major
  ];

  // Add subtle soft background sustain pad + crisp piano chord & pulse attacks
  let beatIdx = 0;
  for (let t = firstBeatSec; t < durationSec - 0.1; t += beatSec) {
    const isChordChange = beatIdx % chordEveryBeats === 0;
    const isDownbeat = beatIdx % beatsPerBar === 0;
    const chord = chordFreqs[Math.floor(beatIdx / chordEveryBeats) % chordFreqs.length];
    const startSample = Math.floor(t * sampleRate);
    const noteLen = Math.floor((isChordChange ? beatSec * 3.8 : beatSec * 1.4) * sampleRate);
    const amp = isChordChange ? 0.55 : isDownbeat ? 0.36 : 0.2;

    for (let i = 0; i < noteLen && startSample + i < total; i++) {
      const dt = i / sampleRate;
      // Fast 4ms piano hammer attack + long pedal sustain decay
      const env = (dt < 0.004 ? dt / 0.004 : Math.exp(-dt * (isChordChange ? 1.15 : 2.8))) * amp;
      let sample = 0;
      if (isChordChange) {
        for (let fIdx = 0; fIdx < chord.length; fIdx++) {
          const f = chord[fIdx];
          sample += (Math.sin(2 * Math.PI * f * dt) + 0.45 * Math.sin(4 * Math.PI * f * dt)) * 0.22;
        }
      } else {
        const f = chord[beatIdx % chord.length] * 2;
        sample += (Math.sin(2 * Math.PI * f * dt) + 0.35 * Math.sin(4 * Math.PI * f * dt)) * 0.5;
      }
      pcm[startSample + i] += sample * env;
    }
    beatIdx++;
  }
  return pcm;
}

describe('spectralBeatTracker', () => {
  it('locks non-integer 118.42 BPM 4/4 sustained piano even with wrong hintBpm=128', () => {
    const pcm = synthesizePianoTrack(118.42, 0.72, 4, 48, 22050, 8);
    const res = trackBeatGridFromPcm(pcm, 22050, { beatsPerBar: 4, hintBpm: 128 });

    // Accept exact fundamental (59.21) or double-time (118.42) within 0.08 BPM
    const err = Math.min(Math.abs(res.bpm - 118.42), Math.abs(res.bpm - 59.21));
    expect(err).toBeLessThanOrEqual(0.08);
    const barSec = (60 / res.bpm) * 4;
    const diff = Math.abs(res.firstBeatSec - 0.72);
    expect(Math.min(diff, barSec - diff)).toBeLessThanOrEqual(0.04);
  });

  it('locks 59.50 / 119.00 BPM slow piano ballad with octave-consistent precision', () => {
    const pcm = synthesizePianoTrack(59.5, 0.55, 4, 52, 22050, 4);
    const res = trackBeatGridFromPcm(pcm, 22050, { beatsPerBar: 4, hintBpm: 63 });

    const err1x = Math.abs(res.bpm - 59.5);
    const err2x = Math.abs(res.bpm - 119.0);
    expect(Math.min(err1x, err2x)).toBeLessThanOrEqual(0.08);
    const barSec = (60 / res.bpm) * 4;
    const diff = Math.abs(res.firstBeatSec - 0.55);
    expect(Math.min(diff, barSec - diff)).toBeLessThanOrEqual(0.04);
  });

  it('locks 96.00 BPM 3/4 waltz piano accurately', () => {
    const pcm = synthesizePianoTrack(96.0, 0.4, 3, 45, 22050, 3);
    const res = trackBeatGridFromPcm(pcm, 22050, { beatsPerBar: 3 });

    expect(Math.abs(res.bpm - 96.0)).toBeLessThanOrEqual(0.1);
    const barSec = (60 / res.bpm) * 3;
    const diff = Math.abs(res.firstBeatSec - 0.4);
    expect(Math.min(diff, barSec - diff)).toBeLessThanOrEqual(0.04);
  });
});
