import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createSampleSong } from './storeHelpers';
import { createBeatVaultSlice } from './slices/beatVaultSlice';
import { createCloudAiSlice } from './slices/cloudAiSlice';
import { createMemoPunchlineSlice } from './slices/memoPunchlineSlice';
import { createPlaybackCueSlice } from './slices/playbackCueSlice';
import { createSongSlice } from './slices/songSlice';
import { createUiSlice } from './slices/uiSlice';
import type { BarLabState, SyncStatus } from './types';

export type { BarLabState, SyncStatus };

const initialSong = createSampleSong();

export const useBarLabStore = create<BarLabState>()(
  persist(
    (...args) => ({
      ...createSongSlice(initialSong)(...args),
      ...createBeatVaultSlice(...args),
      ...createPlaybackCueSlice(...args),
      ...createMemoPunchlineSlice(...args),
      ...createUiSlice(...args),
      ...createCloudAiSlice(...args),
    }),
    {
      name: 'barlab_state_v1',
      partialize: (state) => ({
        songs: state.songs,
        activeSongId: state.activeSongId,
        punchlines: state.punchlines,
        memos: state.memos,
        beats: state.beats,
        rhymeHighlight: state.rhymeHighlight,
        leadSeconds: state.leadSeconds,
        preRollEnabled: state.preRollEnabled,
        openRouterKey: state.openRouterKey,
        aiModel: state.aiModel,
        aiTone: state.aiTone,
        leftOpen: state.leftOpen,
        rightOpen: state.rightOpen,
      }),
    },
  ),
);
