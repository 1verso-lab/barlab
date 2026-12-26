import { describe, expect, it } from 'vitest';
import type { LyricBlock } from '../../types';
import {
  detectBlockCadence,
  extrapolateBlockLines,
  predictNextLineCue,
} from '../lineCadence';

describe('lineCadence', () => {
  const mk = (id: string, text: string, cueSec?: number) => ({
    id,
    cueSec,
    takes: [{ id: `tk_${id}`, text, createdAt: '' }],
    activeTakeIndex: 0,
  });

  it('detects cadence, extrapolates remaining lines safely, and predicts next line cues', () => {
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
