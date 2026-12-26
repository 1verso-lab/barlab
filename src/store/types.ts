import type { StateCreator } from 'zustand';
import type {
  ActiveLineTarget,
  BeatItem,
  BeatSection,
  BlockType,
  CloudBindings,
  CloudUser,
  EditorView,
  MobileTab,
  Punchline,
  RightPanelTab,
  Song,
  VoiceMemoMeta,
} from '../types';

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error';

export interface SongSlice {
  songs: Song[];
  activeSongId: string;
  activeLine: ActiveLineTarget | null;

  selectSong: (id: string) => void;
  createSong: (title?: string) => void;
  duplicateSong: (id: string) => void;
  deleteSong: (id: string) => void;
  updateSongMeta: (id: string, patch: Partial<Pick<Song, 'title' | 'bpm' | 'mood' | 'beat' | 'scratchpad'>>) => void;

  addBlock: (type: BlockType) => void;
  updateBlockLabel: (blockId: string, label: string) => void;
  moveBlock: (blockId: string, direction: 'up' | 'down') => void;
  deleteBlock: (blockId: string) => void;

  setActiveLine: (target: ActiveLineTarget | null) => void;
  updateLineText: (blockId: string, lineId: string, text: string) => void;
  addLineAfter: (blockId: string, afterLineId?: string, initialText?: string) => string;
  deleteLine: (blockId: string, lineId: string) => void;
  addTake: (blockId: string, lineId: string, text?: string) => void;
  switchTake: (blockId: string, lineId: string, index: number) => void;
  deleteTake: (blockId: string, lineId: string, index: number) => void;
  insertTextIntoActiveLine: (text: string, mode?: 'append' | 'newline') => void;
  createStarterVerse: (lineCount?: number) => void;

  importData: (songs: Song[], punchlines: Punchline[]) => void;
}

export interface BeatVaultSlice {
  beats: BeatItem[];
  editingBeatId: string | null;

  addBeatItem: (item: BeatItem) => void;
  updateBeatItem: (id: string, patch: Partial<BeatItem>) => void;
  deleteBeatItem: (id: string) => void;
  attachBeatToActiveSong: (beatId: string) => void;
  createSongFromBeat: (beatId: string) => void;
  setEditingBeatId: (beatId: string | null) => void;
}

export interface PlaybackCueSlice {
  currentPlaybackSec: number;
  seekRequest: { sec: number; autoplay?: boolean; pause?: boolean; nonce: number } | null;
  focusLineRequest: { blockId: string; lineId: string; nonce: number } | null;
  memoPlayRequest: { memoId: string; nonce: number } | null;
  preRollEnabled: boolean;
  preRollBars: 0 | 1 | 2;
  leadSeconds: number;
  karaokeMode: boolean;

  setCurrentPlaybackSec: (sec: number) => void;
  requestSeek: (sec: number, autoplay?: boolean, applyPreRoll?: boolean, pause?: boolean) => void;
  requestFocusLine: (blockId: string, lineId: string) => void;
  requestPlayMemo: (memoId: string) => void;
  clearMemoPlayRequest: () => void;
  setPreRollEnabled: (val: boolean) => void;
  setPreRollBars: (bars: 0 | 1 | 2) => void;
  setLeadSeconds: (sec: number) => void;
  toggleKaraokeMode: () => void;
  setLineCue: (blockId: string, lineId: string, sec: number | null) => void;
  setBlockCue: (blockId: string, startSec: number | null, endSec?: number | null) => void;
  stampCurrentTimeToActiveLine: () => void;
  stampAndAdvanceLine: () => void;
  autoSpaceBlockLineCues: (blockId: string) => void;
  extrapolateBlockCues: (blockId: string) => void;
  applySectionsToBlocks: (sections: BeatSection[], barsPerLine?: 1 | 2) => void;
  loopSection: (startSec: number, endSec: number) => void;
}

export interface MemoPunchlineSlice {
  punchlines: Punchline[];
  memos: VoiceMemoMeta[];

  addPunchline: (text: string, note: string, tags: string[]) => void;
  deletePunchline: (id: string) => void;
  insertPunchlineToSong: (punchline: Punchline) => void;

  addMemo: (memo: VoiceMemoMeta) => void;
  updateMemo: (id: string, patch: Partial<VoiceMemoMeta>) => void;
  markMemoSynced: (id: string, syncedKey?: string) => void;
  deleteMemo: (id: string) => void;
}

export interface UiSlice {
  rhymeHighlight: boolean;
  zenMode: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  activeRightTab: RightPanelTab;
  activeMobileTab: MobileTab;
  editorView: EditorView;
  quickCaptureOpen: boolean;
  authModalOpen: boolean;
  workspaceMode: 'studio' | 'beats' | 'collab';
  beatPickerOpen: boolean;

  setRhymeHighlight: (val: boolean) => void;
  toggleRhymeHighlight: () => void;
  setZenMode: (val: boolean) => void;
  setLeftOpen: (val: boolean) => void;
  setRightOpen: (val: boolean) => void;
  setActiveRightTab: (tab: RightPanelTab) => void;
  setActiveMobileTab: (tab: MobileTab) => void;
  setEditorView: (view: EditorView) => void;
  setQuickCaptureOpen: (val: boolean) => void;
  setAuthModalOpen: (val: boolean) => void;
  setWorkspaceMode: (mode: 'studio' | 'beats' | 'collab') => void;
  setBeatPickerOpen: (open: boolean) => void;
}

export interface CloudAiSlice {
  openRouterKey: string;
  aiModel: string;
  aiTone: string;
  user: CloudUser | null;
  authChecked: boolean;
  hasUsers: boolean;
  bindings: CloudBindings;
  syncStatus: SyncStatus;
  syncMessage: string | null;
  lastSyncedAt: string | null;

  setAiSettings: (patch: { openRouterKey?: string; aiModel?: string; aiTone?: string }) => void;
  initCloud: () => Promise<void>;
  setUser: (user: CloudUser | null) => void;
  syncNow: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
}

export type BarLabState = SongSlice &
  BeatVaultSlice &
  PlaybackCueSlice &
  MemoPunchlineSlice &
  UiSlice &
  CloudAiSlice;

export type BarLabSliceCreator<T> = StateCreator<BarLabState, [], [], T>;
