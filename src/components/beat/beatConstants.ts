import type { BeatConfig, BeatSection, BlockType, LyricBlock } from '../../types';

export const ALL_SECTION_TYPES: BlockType[] = [
  'intro',
  'verse',
  'pre-hook',
  'hook',
  'chorus',
  'bridge',
  'outro',
];

export const SECTION_COLORS: Record<BlockType, { fill: string; stroke: string; text: string }> = {
  intro: { fill: 'rgba(108, 142, 173, 0.22)', stroke: 'rgba(108, 142, 173, 0.72)', text: '#9dc0de' },
  verse: { fill: 'rgba(224, 159, 62, 0.2)', stroke: 'rgba(224, 159, 62, 0.72)', text: '#f0bc6b' },
  'pre-hook': { fill: 'rgba(155, 114, 170, 0.22)', stroke: 'rgba(155, 114, 170, 0.72)', text: '#cbaadd' },
  hook: { fill: 'rgba(209, 96, 61, 0.24)', stroke: 'rgba(209, 96, 61, 0.78)', text: '#ee8e72' },
  chorus: { fill: 'rgba(201, 122, 64, 0.24)', stroke: 'rgba(201, 122, 64, 0.78)', text: '#f0ab72' },
  bridge: { fill: 'rgba(108, 154, 139, 0.22)', stroke: 'rgba(108, 154, 139, 0.72)', text: '#8fc2b1' },
  outro: { fill: 'rgba(140, 132, 119, 0.2)', stroke: 'rgba(140, 132, 119, 0.6)', text: '#bdb4a4' },
};

export interface BeatDockOverride {
  song: {
    id: string;
    bpm: number;
    beat: BeatConfig;
    blocks: LyricBlock[];
  };
  activeLine: { blockId: string; lineId: string } | null;
  onUpdateSongMeta: (patch: { bpm?: number; beat?: BeatConfig }) => void;
  onApplySectionsToBlocks: (sections: BeatSection[], barsPerLine?: 1 | 2) => void;
  onStampCurrentTime: () => void;
  onStampAndAdvance: () => void;
  onFocusLine: (blockId: string, lineId: string) => void;
  onLoopSection: (startSec: number, endSec: number) => void;
  onOpenBeatPicker?: () => void;
}

export interface LineCuePoint {
  sec: number;
  text: string;
  hasText: boolean;
  blockId: string;
  lineId: string;
  blockLabel: string;
  lineNum: number;
  isActive: boolean;
}

export interface ZoomWindow {
  start: number;
  end: number;
  label?: string;
}
