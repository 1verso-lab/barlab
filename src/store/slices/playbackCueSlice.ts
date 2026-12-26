import { detectBlockCadence, extrapolateBlockLines } from '../../lib/lineCadence';
import { buildBlocksFromSections, makeLine, nowIso } from '../storeHelpers';
import type { BarLabSliceCreator, PlaybackCueSlice } from '../types';

export const createPlaybackCueSlice: BarLabSliceCreator<PlaybackCueSlice> = (set, get) => ({
  currentPlaybackSec: 0,
  seekRequest: null,
  focusLineRequest: null,
  memoPlayRequest: null,
  preRollEnabled: false,
  preRollBars: 0,
  leadSeconds: 4,
  karaokeMode: false,

  setCurrentPlaybackSec: (sec) => set({ currentPlaybackSec: sec }),

  requestSeek: (sec, autoplay = false, applyPreRoll = false, pause = false) => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    const bpm = Math.max(40, song?.bpm || 92);
    const barSec = (60 / bpm) * 4;
    const preRollSec =
      applyPreRoll && state.preRollBars > 0
        ? state.preRollBars * barSec
        : applyPreRoll && state.preRollEnabled
          ? barSec * 0.5
          : 0;
    const target = Math.max(0, sec - preRollSec);
    set({
      seekRequest: {
        sec: Math.round(target * 100) / 100,
        autoplay,
        pause,
        nonce: Date.now() + Math.random(),
      },
    });
  },

  requestFocusLine: (blockId, lineId) =>
    set({
      activeLine: { blockId, lineId },
      focusLineRequest: { blockId, lineId, nonce: Date.now() + Math.random() },
    }),

  requestPlayMemo: (memoId) =>
    set({
      memoPlayRequest: { memoId, nonce: Date.now() + Math.random() },
    }),

  clearMemoPlayRequest: () => set({ memoPlayRequest: null }),

  setPreRollEnabled: (val) => set({ preRollEnabled: val, preRollBars: val ? 1 : 0 }),
  setPreRollBars: (bars) => set({ preRollBars: bars, preRollEnabled: bars > 0 }),
  setLeadSeconds: (sec) => set({ leadSeconds: Math.max(1, Math.min(30, Math.round(sec) || 4)) }),
  toggleKaraokeMode: () => set((s) => ({ karaokeMode: !s.karaokeMode })),

  setLineCue: (blockId, lineId, sec) => {
    const songId = get().activeSongId;
    const rounded = sec === null ? null : Math.max(0, Math.round(sec * 100) / 100);
    set((s) => ({
      songs: s.songs.map((x) =>
        x.id === songId
          ? {
              ...x,
              updatedAt: nowIso(),
              blocks: x.blocks.map((b) => {
                if (b.id !== blockId) return b;
                const lineIdx = b.lines.findIndex((l) => l.id === lineId);
                if (lineIdx === -1) return b;
                const updatedLines = b.lines.map((l) =>
                  l.id === lineId ? { ...l, cueSec: rounded } : l,
                );
                const updatedBlock = { ...b, lines: updatedLines };

                // Auto-extrapolate remaining lines when user sets line 2 cue after line 1
                if (rounded !== null && lineIdx === 1 && updatedLines[0]?.cueSec != null) {
                  const step = rounded - updatedLines[0].cueSec;
                  if (step >= 0.35 && step <= 16 && (updatedBlock.endSec != null || updatedBlock.lines.length > 2)) {
                    return {
                      ...updatedBlock,
                      lines: extrapolateBlockLines(updatedBlock, {
                        fromIndex: 1,
                        stepSec: step,
                        makeLineFn: makeLine,
                      }),
                    };
                  }
                }
                return updatedBlock;
              }),
            }
          : x,
      ),
    }));
  },

  setBlockCue: (blockId, startSec, endSec) => {
    const songId = get().activeSongId;
    set((s) => ({
      songs: s.songs.map((x) =>
        x.id === songId
          ? {
              ...x,
              updatedAt: nowIso(),
              blocks: x.blocks.map((b) =>
                b.id === blockId
                  ? {
                      ...b,
                      startSec: startSec === null ? null : Math.max(0, Math.round(startSec * 100) / 100),
                      endSec:
                        endSec === undefined
                          ? b.endSec
                          : endSec === null
                            ? null
                            : Math.max(0, Math.round(endSec * 100) / 100),
                    }
                  : b,
              ),
            }
          : x,
      ),
    }));
  },

  stampCurrentTimeToActiveLine: () => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song || song.blocks.length === 0) return;
    const targetBlock =
      song.blocks.find((b) => b.id === state.activeLine?.blockId) ?? song.blocks[0];
    const targetLine =
      targetBlock.lines.find((l) => l.id === state.activeLine?.lineId) ?? targetBlock.lines[0];
    if (!targetLine) return;
    let cue = state.currentPlaybackSec;
    if (song.beat.kind === 'local') {
      const beatSec = 60 / Math.max(40, song.bpm || 92);
      const firstBeat = song.beat.firstBeatSec ?? 0;
      const snapped = Math.round((cue - firstBeat) / beatSec) * beatSec + firstBeat;
      if (snapped >= 0 && Math.abs(cue - snapped) <= 0.14) cue = snapped;
    }
    state.setLineCue(targetBlock.id, targetLine.id, cue);
  },

  stampAndAdvanceLine: () => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song || song.blocks.length === 0) return;
    const flat: Array<{ blockId: string; lineId: string }> = [];
    for (const b of song.blocks) {
      for (const l of b.lines) flat.push({ blockId: b.id, lineId: l.id });
    }
    if (flat.length === 0) return;
    const curIdx = flat.findIndex(
      (x) => x.blockId === state.activeLine?.blockId && x.lineId === state.activeLine?.lineId,
    );
    const idx = curIdx >= 0 ? curIdx : 0;
    const cur = flat[idx];
    let cue = state.currentPlaybackSec;
    if (song.beat.kind === 'local') {
      const beatSec = 60 / Math.max(40, song.bpm || 92);
      const firstBeat = song.beat.firstBeatSec ?? 0;
      const snapped = Math.round((cue - firstBeat) / beatSec) * beatSec + firstBeat;
      if (snapped >= 0 && Math.abs(cue - snapped) <= 0.14) cue = snapped;
    }
    state.setLineCue(cur.blockId, cur.lineId, cue);
    const next = flat[idx + 1];
    if (next) {
      state.requestFocusLine(next.blockId, next.lineId);
    }
  },

  autoSpaceBlockLineCues: (blockId) => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song) return;
    const block = song.blocks.find((b) => b.id === blockId);
    if (!block || block.startSec == null || block.endSec == null || block.endSec <= block.startSec) return;
    const count = Math.max(1, block.lines.length);
    const span = block.endSec - block.startSec;
    const step = span / count;
    set((s) => ({
      songs: s.songs.map((x) =>
        x.id === song.id
          ? {
              ...x,
              updatedAt: nowIso(),
              blocks: x.blocks.map((b) =>
                b.id === blockId
                  ? {
                      ...b,
                      lines: b.lines.map((l, idx) => ({
                        ...l,
                        cueSec: Math.round((block.startSec! + idx * step) * 100) / 100,
                      })),
                    }
                  : b,
              ),
            }
          : x,
      ),
    }));
  },

  extrapolateBlockCues: (blockId) => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song) return;
    const block = song.blocks.find((b) => b.id === blockId);
    if (!block) return;
    const cadence = detectBlockCadence(block.lines);
    if (!cadence) return;
    const nextLines = extrapolateBlockLines(block, {
      fromIndex: cadence.anchorIdx,
      stepSec: cadence.stepSec,
      makeLineFn: makeLine,
      fallbackCount: block.endSec == null ? Math.max(8, block.lines.length + 4) : undefined,
    });
    set((s) => ({
      songs: s.songs.map((x) =>
        x.id === song.id
          ? {
              ...x,
              updatedAt: nowIso(),
              blocks: x.blocks.map((b) => (b.id === blockId ? { ...b, lines: nextLines } : b)),
            }
          : x,
      ),
    }));
  },

  applySectionsToBlocks: (sections, barsPerLine = 1) => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song || sections.length === 0) return;

    const newBlocks = buildBlocksFromSections(sections, song.bpm || 92, {
      beatsPerBar: song.beat.beatsPerBar,
      firstBeatSec: song.beat.firstBeatSec,
      barsPerLine,
      existingBlocks: song.blocks,
    });
    set((s) => ({
      songs: s.songs.map((x) =>
        x.id === song.id ? { ...x, blocks: newBlocks, updatedAt: nowIso() } : x,
      ),
      activeLine: newBlocks[0]?.lines[0]
        ? { blockId: newBlocks[0].id, lineId: newBlocks[0].lines[0].id }
        : null,
    }));
  },

  loopSection: (startSec, endSec) => {
    const state = get();
    const song = state.songs.find((s) => s.id === state.activeSongId);
    if (!song) return;
    state.updateSongMeta(song.id, {
      beat: {
        ...song.beat,
        loopStartSec: Math.round(startSec * 100) / 100,
        loopEndSec: Math.round(endSec * 100) / 100,
      },
    });
    state.requestSeek(startSec, true, false);
  },
});
