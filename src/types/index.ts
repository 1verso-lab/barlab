export type BlockType = 'intro' | 'verse' | 'pre-hook' | 'hook' | 'chorus' | 'bridge' | 'outro';

export type EditorView = 'verse' | 'scratchpad';

export type RightPanelTab = 'rhyme' | 'brainstorm' | 'memos' | 'export';

export type MobileTab = 'editor' | 'rhyme' | 'brainstorm' | 'vault';

export interface LineTake {
  id: string;
  text: string;
  createdAt: string;
}

export interface LyricLine {
  id: string;
  takes: LineTake[];
  activeTakeIndex: number;
  cueSec?: number | null;
}

export interface LyricBlock {
  id: string;
  type: BlockType;
  label: string;
  lines: LyricLine[];
  startSec?: number | null;
  endSec?: number | null;
  assignee?: string;
}

export interface BeatSection {
  id: string;
  label: string;
  type: BlockType;
  startSec: number;
  endSec: number;
  energy: number;
}

export interface BeatConfig {
  kind: 'none' | 'local' | 'youtube' | 'metronome';
  label?: string;
  youtubeUrl?: string;
  localBlobKey?: string;
  beatItemId?: string;
  loopStartSec?: number | null;
  loopEndSec?: number | null;
  durationSec?: number;
  firstBeatSec?: number;
  beatsPerBar?: 3 | 4;
  detectedBpm?: number;
  sections?: BeatSection[];
  waveformPeaks?: number[];
  kickTimes?: number[];
  snareTimes?: number[];
}

export interface BeatItem {
  id: string;
  title: string;
  producer?: string;
  musicalKey?: string;
  tags?: string[];
  notes?: string;
  blobKey: string;
  mimeType: string;
  sizeBytes: number;
  durationSec?: number;
  bpm?: number;
  firstBeatSec?: number;
  beatsPerBar?: 3 | 4;
  sections?: BeatSection[];
  waveformPeaks?: number[];
  kickTimes?: number[];
  snareTimes?: number[];
  ready?: boolean;
  createdAt: string;
  updatedAt?: string;
  deletedAt?: string | null;
  syncedToR2?: boolean;
}

export interface Song {
  id: string;
  title: string;
  bpm: number;
  mood: string;
  blocks: LyricBlock[];
  beat: BeatConfig;
  scratchpad?: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface Punchline {
  id: string;
  text: string;
  note: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface VoiceMemoMeta {
  id: string;
  key: string;
  songId: string;
  blockId?: string;
  label: string;
  takeTag?: 'Take A' | 'Take B' | 'Take C' | 'Rough' | 'Final';
  note?: string;
  durationMs: number;
  contentType: string;
  createdAt: string;
  syncedToR2?: boolean;
  beatStartSec?: number;
  beatEndSec?: number;
  beatBlobKey?: string;
  starred?: boolean;
  trimOffsetSec?: number;
  isRoomTake?: boolean;
}

export interface CollabProjectSummary {
  id: string;
  ownerId: string;
  title: string;
  bpm: number;
  mood: string;
  updatedAt: string;
  myRole: string;
  memberCount: number;
  commentCount: number;
}

export interface CollabMember {
  userId: string;
  handle: string;
  displayName: string;
  role: 'owner' | 'artist' | 'producer' | 'mixer';
  joinedAt: string;
}

export interface CollabComment {
  id: string;
  userId: string;
  handle: string;
  displayName: string;
  blockId?: string;
  blockLabel?: string;
  quoteText?: string;
  body: string;
  createdAt: string;
}

export interface CollabSharedBeat {
  id: string;
  uploaderHandle: string;
  title: string;
  meta: Record<string, unknown>;
  createdAt: string;
}

export interface CollabProjectDetail {
  id: string;
  ownerId: string;
  title: string;
  bpm: number;
  mood: string;
  beat: BeatConfig;
  blocks: LyricBlock[];
  updatedAt: string;
}

export interface CloudUser {
  id: string;
  handle: string;
  displayName?: string;
  role?: 'owner' | 'member';
}

export interface InviteEntry {
  code: string;
  createdBy: string;
  label: string;
  maxUses: number;
  usesCount: number;
  expiresAt: number;
  createdAt: string;
}

export interface CloudBindings {
  d1: boolean;
  kv: boolean;
  r2: boolean;
  ai: boolean;
  magicEmail: boolean;
}

export interface PromptsData {
  topics: string[];
  perspectives: string[];
  flows: string[];
  devices: string[];
  keywords: string[];
}

export interface ActiveLineTarget {
  blockId: string;
  lineId: string;
}

export const BLOCK_TYPE_LABELS: Record<BlockType, string> = {
  intro: 'Intro',
  verse: 'Verse',
  'pre-hook': 'Pre-Hook',
  hook: 'Hook',
  chorus: 'Chorus',
  bridge: 'Bridge',
  outro: 'Outro',
};
