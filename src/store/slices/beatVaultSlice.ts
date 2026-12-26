import type { LyricBlock, Song } from '../../types';
import { buildBlocksFromSections, makeLine, nowIso, uid } from '../storeHelpers';
import type { BarLabSliceCreator, BeatVaultSlice } from '../types';

export const createBeatVaultSlice: BarLabSliceCreator<BeatVaultSlice> = (set, get) => ({
  beats: [],
  editingBeatId: null,

  addBeatItem: (item) =>
    set((s) => ({
      beats: [
        { ...item, updatedAt: item.updatedAt || nowIso() },
        ...s.beats.filter((b) => b.blobKey !== item.blobKey),
      ],
    })),

  updateBeatItem: (id, patch) =>
    set((s) => ({
      beats: s.beats.map((b) => (b.id === id ? { ...b, ...patch, updatedAt: nowIso() } : b)),
    })),

  deleteBeatItem: (id) =>
    set((s) => ({
      beats: s.beats.filter((b) => b.id !== id),
    })),

  setEditingBeatId: (beatId) => set({ editingBeatId: beatId }),

  createSongFromBeat: (beatId) => {
    const state = get();
    const item = state.beats.find((b) => b.id === beatId);
    if (!item) return;
    const ts = nowIso();
    const bpm = item.bpm ?? 92;
    const sections = item.sections ?? [];

    const blocks: LyricBlock[] =
      sections.length > 0
        ? buildBlocksFromSections(sections, bpm, {
            beatsPerBar: item.beatsPerBar,
            firstBeatSec: item.firstBeatSec,
            barsPerLine: bpm >= 110 ? 2 : 1,
          })
        : [{ id: uid('blk'), type: 'verse', label: 'Verse 1', lines: [makeLine('')] }];

    const moodParts = [item.musicalKey, ...(item.tags ?? [])].filter(Boolean);
    const song: Song = {
      id: uid('song'),
      title: item.title,
      bpm,
      mood: moodParts.join(' · '),
      blocks,
      beat: {
        kind: 'local',
        label: item.title,
        localBlobKey: item.blobKey,
        beatItemId: item.id,
        durationSec: item.durationSec,
        firstBeatSec: item.firstBeatSec,
        detectedBpm: item.bpm,
        sections: item.sections,
        waveformPeaks: item.waveformPeaks,
        kickTimes: item.kickTimes,
        snareTimes: item.snareTimes,
        loopStartSec: null,
        loopEndSec: null,
      },
      updatedAt: ts,
    };

    set((s) => ({
      songs: [song, ...s.songs],
      activeSongId: song.id,
      activeLine: blocks[0]?.lines[0]
        ? { blockId: blocks[0].id, lineId: blocks[0].lines[0].id }
        : null,
      editingBeatId: null,
      workspaceMode: 'studio',
    }));
  },

  attachBeatToActiveSong: (beatId) => {
    const state = get();
    const item = state.beats.find((b) => b.id === beatId);
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!item || !song) return;
    state.updateSongMeta(song.id, {
      bpm: item.bpm ?? song.bpm,
      beat: {
        kind: 'local',
        label: item.title,
        localBlobKey: item.blobKey,
        beatItemId: item.id,
        durationSec: item.durationSec,
        firstBeatSec: item.firstBeatSec,
        detectedBpm: item.bpm,
        sections: item.sections,
        waveformPeaks: item.waveformPeaks,
        kickTimes: item.kickTimes,
        snareTimes: item.snareTimes,
        loopStartSec: null,
        loopEndSec: null,
      },
    });
  },
});
