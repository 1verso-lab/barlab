import { describe, expect, it } from 'vitest';
import type { BeatSection, LyricBlock } from '../../types';
import { buildGridBlocksFromSections, computeTapGrid } from '../rhythmGrid';

describe('rhythmGrid', () => {
  it('computes BPM and downbeat phase lock for 60 BPM and 119 BPM taps', () => {
    expect(computeTapGrid([1.0], 4)).toBeNull();

    // ~60 BPM (1.0s per beat) starting at 1.2s in a 4s bar
    const slow = computeTapGrid([1.2, 2.2, 3.2, 4.2, 5.2], 4);
    expect(slow).not.toBeNull();
    expect(slow!.bpm).toBe(60);
    expect(slow!.firstBeatSec).toBeCloseTo(1.2, 2);

    // ~119 BPM (~0.504s per beat)
    const fastTaps = [0.5, 1.004, 1.508, 2.012, 2.516, 3.02];
    const fast = computeTapGrid(fastTaps, 4);
    expect(fast).not.toBeNull();
    expect(fast!.bpm).toBe(119);
    expect(fast!.tapCount).toBe(6);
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
});
