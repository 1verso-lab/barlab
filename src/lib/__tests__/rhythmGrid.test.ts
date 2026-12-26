import { describe, expect, it } from 'vitest';
import type { BeatSection, LyricBlock } from '../../types';
import {
  autoAlignGridFromPeaks,
  buildGridBlocksFromSections,
  computeTapGrid,
  detectBlockCadence,
  extrapolateBlockLines,
  predictNextLineCue,
} from '../rhythmGrid';

describe('rhythmGrid', () => {
  it('computes BPM and downbeat phase lock for 60 BPM and 119 BPM taps', () => {
    expect(computeTapGrid([1.0], 4)).toBeNull();

    // ~60 BPM (1.0s per beat) starting at 1.2s in a 4s bar
    const slow = computeTapGrid([1.2, 2.2, 3.2, 4.2, 5.2], 4);
    expect(slow).not.toBeNull();
    expect(slow!.bpm).toBe(60);
    expect(slow!.firstBeatSec).toBeCloseTo(1.2, 2);

    // ~119 BPM (~0.5042s per beat)
    const fastTaps = [0.5, 1.0042, 1.5084, 2.0126, 2.5168, 3.021];
    const fast = computeTapGrid(fastTaps, 4);
    expect(fast).not.toBeNull();
    expect(fast!.bpm).toBe(119);
    expect(fast!.tapCount).toBe(6);

    // OLS regression handles jittery human taps cleanly to 0.1 BPM
    const jittery = [0.51, 1.00, 1.52, 2.01, 2.53, 3.02, 3.53, 4.04];
    const ols = computeTapGrid(jittery, 4);
    expect(ols).not.toBeNull();
    expect(ols!.bpm).toBeGreaterThan(117.5);
    expect(ols!.bpm).toBeLessThan(120.5);
  });

  it('auto-aligns non-integer 118.4 BPM 2-bar chord attacks and 59.5 BPM slow kicks from 2400 peaks', () => {
    const makeSyntheticPeaks = (
      trueBpm: number,
      trueFirstBeat: number,
      durationSec: number,
      attackEveryBeats: number,
      count = 2400,
    ) => {
      const beatSec = 60 / trueBpm;
      const period = beatSec * attackEveryBeats;
      const peaks: number[] = [];
      for (let i = 0; i < count; i++) {
        const t = (i / count) * durationSec;
        if (t < trueFirstBeat) {
          peaks.push(0.06);
          continue;
        }
        const phase = (t - trueFirstBeat) % period;
        // Sharp valley-to-attack decay matching real piano/chord waveform
        const val = phase < 0.04 ? 0.96 : Math.max(0.08, 0.9 * Math.exp(-phase * 0.95));
        peaks.push(Math.round(val * 100) / 100);
      }
      return peaks;
    };

    const duration = 120;
    const peaks1184 = makeSyntheticPeaks(118.4, 0.85, duration, 8);
    const lockFast = autoAlignGridFromPeaks(peaks1184, duration, 124, 4);
    expect(lockFast).not.toBeNull();
    expect(Math.abs(lockFast!.bpm - 118.4)).toBeLessThanOrEqual(0.15);
    const barSec1184 = (60 / lockFast!.bpm) * 4;
    const phaseDiff = Math.abs(lockFast!.firstBeatSec - 0.85);
    const wrappedDiff = Math.min(phaseDiff, barSec1184 - phaseDiff);
    expect(wrappedDiff).toBeLessThanOrEqual(0.08);

    const peaks595 = makeSyntheticPeaks(59.5, 0.6, duration, 4);
    const lockSlow = autoAlignGridFromPeaks(peaks595, duration, 61, 4);
    expect(lockSlow).not.toBeNull();
    expect(Math.abs(lockSlow!.bpm - 59.5)).toBeLessThanOrEqual(0.15);
    const barSec595 = (60 / lockSlow!.bpm) * 4;
    const phaseDiffSlow = Math.abs(lockSlow!.firstBeatSec - 0.6);
    expect(Math.min(phaseDiffSlow, barSec595 - phaseDiffSlow)).toBeLessThanOrEqual(0.08);
  });

  it('ignores old taps after a pause longer than 2.5s', () => {
    const res = computeTapGrid([0.5, 1.5, 8.0, 8.5, 9.0, 9.5], 4);
    expect(res).not.toBeNull();
    expect(res!.bpm).toBe(120);
    expect(res!.tapCount).toBe(4);
  });

  it('slices lines accurately on 4/4 and 3/4 grids with 1B or 2B per line', () => {
    const sections: BeatSection[] = [
      { id: 's1', label: 'Verse 1', type: 'verse', startSec: 0, endSec: 16, energy: 0.6 },
    ];

    // 60 BPM, 4/4 => barSec = 4s => 1B/line gives 4 lines at 0, 4, 8, 12
    const blocks44 = buildGridBlocksFromSections(sections, {
      bpm: 60,
      beatsPerBar: 4,
      firstBeatSec: 0,
      barsPerLine: 1,
      makeLineFn: (text = '') => ({ id: Math.random().toString(), takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_1',
    });
    expect(blocks44[0].lines.map((l) => l.cueSec)).toEqual([0, 4, 8, 12]);

    // 120 BPM, 4/4 => barSec = 2s => 2B/line gives 4 lines at 0, 4, 8, 12
    const blocks2b = buildGridBlocksFromSections(sections, {
      bpm: 120,
      beatsPerBar: 4,
      firstBeatSec: 0,
      barsPerLine: 2,
      makeLineFn: (text = '') => ({ id: Math.random().toString(), takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_1',
    });
    expect(blocks2b[0].lines.map((l) => l.cueSec)).toEqual([0, 4, 8, 12]);

    // 60 BPM, 3/4 => barSec = 3s, firstBeatSec = 0.5 => cues at 0.5, 3.5, 6.5, 9.5, 12.5, 15.5
    const blocks34 = buildGridBlocksFromSections(sections, {
      bpm: 60,
      beatsPerBar: 3,
      firstBeatSec: 0.5,
      barsPerLine: 1,
      makeLineFn: (text = '') => ({ id: Math.random().toString(), takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_1',
    });
    expect(blocks34[0].lines.map((l) => l.cueSec)).toEqual([0.5, 3.5, 6.5, 9.5, 12.5, 15.5]);
  });

  it('preserves existing written lyrics when re-slicing blocks', () => {
    const sections: BeatSection[] = [
      { id: 's1', label: 'Verse 1', type: 'verse', startSec: 0, endSec: 8, energy: 0.6 },
    ];
    const existing: LyricBlock[] = [
      {
        id: 'old_blk',
        label: 'Verse 1',
        type: 'verse',
        lines: [
          { id: 'l1', takes: [{ id: 't1', text: 'Câu một đã viết', createdAt: '' }], activeTakeIndex: 0 },
          { id: 'l2', takes: [{ id: 't2', text: 'Câu hai đã viết', createdAt: '' }], activeTakeIndex: 0 },
          { id: 'l3', takes: [{ id: 't3', text: 'Câu ba giữ lại', createdAt: '' }], activeTakeIndex: 0 },
        ],
      },
    ];
    const next = buildGridBlocksFromSections(sections, {
      bpm: 60,
      beatsPerBar: 4,
      firstBeatSec: 0,
      barsPerLine: 1,
      existingBlocks: existing,
      makeLineFn: (text = '') => ({ id: 'new', takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_new',
    });
    expect(next[0].id).toBe('old_blk');
    expect(next[0].lines.map((l) => l.takes[0].text)).toEqual([
      'Câu một đã viết',
      'Câu hai đã viết',
      'Câu ba giữ lại',
    ]);
    expect(next[0].lines[0].cueSec).toBe(0);
    expect(next[0].lines[1].cueSec).toBe(4);
  });

  it('anchors first line near section start instead of skipping the first bar', () => {
    // Verse 1 starts at 32.0s; at 119 BPM (4/4), barSec ≈ 2.0168s, firstBeatSec = 1.5s.
    // Nearest bar to 32.0s is bar 15 (~31.75s), NOT bar 16 (~33.77s).
    const sections: BeatSection[] = [
      { id: 'v1', label: 'Verse 1', type: 'verse', startSec: 32.0, endSec: 48.0, energy: 0.7 },
    ];
    const blocks = buildGridBlocksFromSections(sections, {
      bpm: 119,
      beatsPerBar: 4,
      firstBeatSec: 1.5,
      barsPerLine: 1,
      makeLineFn: (text = '') => ({ id: 'ln', takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_v1',
    });
    expect(blocks[0].lines[0].cueSec).toBeCloseTo(31.75, 1);
    expect(blocks[0].lines[0].cueSec!).toBeLessThan(32.5);

    // Section start far from both bar and beat grid keeps exact sec.startSec
    const offGridSections: BeatSection[] = [
      { id: 'v2', label: 'Verse 2', type: 'verse', startSec: 32.0, endSec: 44.0, energy: 0.7 },
    ];
    const offGridBlocks = buildGridBlocksFromSections(offGridSections, {
      bpm: 60,
      beatsPerBar: 4,
      firstBeatSec: 1.5,
      barsPerLine: 1,
      makeLineFn: (text = '') => ({ id: 'ln', takes: [{ id: 't', text, createdAt: '' }], activeTakeIndex: 0 }),
      uidFn: () => 'blk_v2',
    });
    expect(offGridBlocks[0].lines[0].cueSec).toBe(32);
  });

  it('detects cadence, extrapolates remaining lines safely, and predicts next line cues', () => {
    const mk = (id: string, text: string, cueSec?: number) => ({
      id,
      cueSec,
      takes: [{ id: `tk_${id}`, text, createdAt: '' }],
      activeTakeIndex: 0,
    });

    const lines = [mk('l1', 'Câu 1', 32), mk('l2', 'Câu 2', 34), mk('l3', 'Câu 3'), mk('l4', '')];
    const cadence = detectBlockCadence(lines);
    expect(cadence).toEqual({ anchorIdx: 1, anchorCueSec: 34, stepSec: 2 });

    // With endSec = 42, target cues after l2 (34) are 36, 38, 40 (stops before 42 - 0.15)
    const boundedBlock: LyricBlock = {
      id: 'b1',
      type: 'verse',
      label: 'Verse 1',
      startSec: 32,
      endSec: 42,
      lines,
    };
    const filled = extrapolateBlockLines(boundedBlock, {
      fromIndex: 1,
      stepSec: 2,
      makeLineFn: (text = '') => mk('new', text),
    });
    expect(filled.map((l) => l.cueSec)).toEqual([32, 34, 36, 38, 40]);
    expect(filled[2].takes[0].text).toBe('Câu 3');

    // Never deletes written text beyond endSec
    const blockWithLongText: LyricBlock = {
      id: 'b2',
      type: 'verse',
      label: 'Verse 2',
      startSec: 32,
      endSec: 38,
      lines: [mk('l1', 'A', 32), mk('l2', 'B', 34), mk('l3', 'C', 36), mk('l4', 'Giữ lại')],
    };
    const kept = extrapolateBlockLines(blockWithLongText, {
      fromIndex: 1,
      stepSec: 2,
      makeLineFn: (text = '') => mk('new', text),
    });
    expect(kept.length).toBe(4);
    expect(kept[3].takes[0].text).toBe('Giữ lại');

    // Without endSec, uses fallbackCount
    const unboundedBlock: LyricBlock = {
      id: 'b3',
      type: 'verse',
      label: 'Verse 3',
      lines: [mk('l1', 'A', 10), mk('l2', 'B', 12.5)],
    };
    const expanded = extrapolateBlockLines(unboundedBlock, {
      fromIndex: 1,
      stepSec: 2.5,
      fallbackCount: 5,
      makeLineFn: (text = '') => mk('new', text),
    });
    expect(expanded.map((l) => l.cueSec)).toEqual([10, 12.5, 15, 17.5, 20]);

    // predictNextLineCue: append & insert-between
    expect(predictNextLineCue([mk('a', '', 32), mk('b', '', 34)], 1, 40)).toBe(36);
    expect(predictNextLineCue([mk('a', '', 32), mk('b', '', 36)], 0, 44)).toBe(34);
    expect(predictNextLineCue([mk('a', '', 32), mk('b', '', 34)], 1, 35.5)).toBeUndefined();
  });
});
