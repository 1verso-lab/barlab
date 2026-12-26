import type { LyricBlock, Song } from '../../types';
import { BLOCK_TYPE_LABELS } from '../../types';
import { predictNextLineCue } from '../../lib/lineCadence';
import { mergeByUpdatedAt } from '../../lib/sync';
import { createSampleSong, makeLine, nowIso, uid } from '../storeHelpers';
import type { BarLabSliceCreator, SongSlice } from '../types';

export function createSongSlice(initialSong: Song): BarLabSliceCreator<SongSlice> {
  return (set, get) => ({
    songs: [initialSong],
    activeSongId: initialSong.id,
    activeLine: { blockId: initialSong.blocks[0].id, lineId: initialSong.blocks[0].lines[0].id },

    selectSong: (id) => {
      const song = get().songs.find((s) => s.id === id);
      if (!song) return;
      const firstBlock = song.blocks[0];
      const firstLine = firstBlock?.lines[0];
      set({
        activeSongId: id,
        activeLine: firstBlock && firstLine ? { blockId: firstBlock.id, lineId: firstLine.id } : null,
      });
    },

    createSong: (title) => {
      const ts = nowIso();
      const block: LyricBlock = {
        id: uid('blk'),
        type: 'verse',
        label: 'Verse 1',
        lines: [makeLine('')],
      };
      const song: Song = {
        id: uid('song'),
        title: (title || '').trim() || `Bản nháp ${get().songs.length + 1}`,
        bpm: 92,
        mood: '',
        blocks: [block],
        beat: { kind: 'metronome', label: 'Metronome 92 BPM' },
        updatedAt: ts,
      };
      set((s) => ({
        songs: [song, ...s.songs],
        activeSongId: song.id,
        activeLine: { blockId: block.id, lineId: block.lines[0].id },
      }));
    },

    duplicateSong: (id) => {
      const source = get().songs.find((s) => s.id === id);
      if (!source) return;
      const ts = nowIso();
      const copy: Song = {
        ...JSON.parse(JSON.stringify(source)),
        id: uid('song'),
        title: `${source.title} (Bản sao)`,
        updatedAt: ts,
      };
      set((s) => ({
        songs: [copy, ...s.songs],
        activeSongId: copy.id,
      }));
    },

    deleteSong: (id) => {
      set((s) => {
        const remaining = s.songs.filter((song) => song.id !== id);
        if (remaining.length === 0) {
          const fresh = createSampleSong();
          return {
            songs: [fresh],
            activeSongId: fresh.id,
            activeLine: { blockId: fresh.blocks[0].id, lineId: fresh.blocks[0].lines[0].id },
          };
        }
        const nextActive = s.activeSongId === id ? remaining[0].id : s.activeSongId;
        return { songs: remaining, activeSongId: nextActive };
      });
    },

    updateSongMeta: (id, patch) => {
      set((s) => ({
        songs: s.songs.map((song) =>
          song.id === id ? { ...song, ...patch, updatedAt: nowIso() } : song,
        ),
      }));
    },

    addBlock: (type) => {
      const songId = get().activeSongId;
      const song = get().songs.find((x) => x.id === songId);
      if (!song) return;
      const sameTypeCount = song.blocks.filter((b) => b.type === type).length;
      const base = BLOCK_TYPE_LABELS[type];
      const label =
        type === 'verse' || type === 'pre-hook'
          ? `${base} ${sameTypeCount + 1}`
          : sameTypeCount > 0
            ? `${base} ${sameTypeCount + 1}`
            : base;
      const newLine = makeLine('');
      const newBlock: LyricBlock = { id: uid('blk'), type, label, lines: [newLine] };
      set((s) => ({
        songs: s.songs.map((x) =>
          x.id === songId
            ? { ...x, blocks: [...x.blocks, newBlock], updatedAt: nowIso() }
            : x,
        ),
        activeLine: { blockId: newBlock.id, lineId: newLine.id },
      }));
    },

    updateBlockLabel: (blockId, label) => {
      const songId = get().activeSongId;
      set((s) => ({
        songs: s.songs.map((x) =>
          x.id === songId
            ? {
                ...x,
                blocks: x.blocks.map((b) => (b.id === blockId ? { ...b, label } : b)),
                updatedAt: nowIso(),
              }
            : x,
        ),
      }));
    },

    moveBlock: (blockId, direction) => {
      const songId = get().activeSongId;
      set((s) => ({
        songs: s.songs.map((x) => {
          if (x.id !== songId) return x;
          const idx = x.blocks.findIndex((b) => b.id === blockId);
          if (idx === -1) return x;
          const targetIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (targetIdx < 0 || targetIdx >= x.blocks.length) return x;
          const next = [...x.blocks];
          const [moved] = next.splice(idx, 1);
          next.splice(targetIdx, 0, moved);
          return { ...x, blocks: next, updatedAt: nowIso() };
        }),
      }));
    },

    deleteBlock: (blockId) => {
      const songId = get().activeSongId;
      set((s) => ({
        songs: s.songs.map((x) => {
          if (x.id !== songId) return x;
          const next = x.blocks.filter((b) => b.id !== blockId);
          return {
            ...x,
            blocks: next.length > 0 ? next : [{ id: uid('blk'), type: 'verse', label: 'Verse 1', lines: [makeLine('')] }],
            updatedAt: nowIso(),
          };
        }),
      }));
    },

    setActiveLine: (target) => set({ activeLine: target }),

    updateLineText: (blockId, lineId, text) => {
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
                        lines: b.lines.map((l) => {
                          if (l.id !== lineId) return l;
                          const takes = l.takes.map((t, i) =>
                            i === l.activeTakeIndex ? { ...t, text } : t,
                          );
                          return { ...l, takes };
                        }),
                      }
                    : b,
                ),
              }
            : x,
        ),
      }));
    },

    addLineAfter: (blockId, afterLineId, initialText = '') => {
      const songId = get().activeSongId;
      const newLine = makeLine(initialText);
      set((s) => ({
        songs: s.songs.map((x) => {
          if (x.id !== songId) return x;
          return {
            ...x,
            updatedAt: nowIso(),
            blocks: x.blocks.map((b) => {
              if (b.id !== blockId) return b;
              const insertIdx = afterLineId
                ? b.lines.findIndex((l) => l.id === afterLineId)
                : b.lines.length - 1;
              const predictedCue =
                insertIdx >= 0 ? predictNextLineCue(b.lines, insertIdx, b.endSec) : undefined;
              const lineToInsert =
                predictedCue !== undefined ? { ...newLine, cueSec: predictedCue } : newLine;
              if (!afterLineId || insertIdx === -1) {
                return { ...b, lines: [...b.lines, lineToInsert] };
              }
              const next = [...b.lines];
              next.splice(insertIdx + 1, 0, lineToInsert);
              return { ...b, lines: next };
            }),
          };
        }),
        activeLine: { blockId, lineId: newLine.id },
      }));
      return newLine.id;
    },

    deleteLine: (blockId, lineId) => {
      const songId = get().activeSongId;
      set((s) => ({
        songs: s.songs.map((x) => {
          if (x.id !== songId) return x;
          return {
            ...x,
            updatedAt: nowIso(),
            blocks: x.blocks.map((b) => {
              if (b.id !== blockId) return b;
              const filtered = b.lines.filter((l) => l.id !== lineId);
              return { ...b, lines: filtered.length > 0 ? filtered : [makeLine('')] };
            }),
          };
        }),
      }));
    },

    addTake: (blockId, lineId, text) => {
      const songId = get().activeSongId;
      set((s) => ({
        songs: s.songs.map((x) => {
          if (x.id !== songId) return x;
          return {
            ...x,
            updatedAt: nowIso(),
            blocks: x.blocks.map((b) =>
              b.id === blockId
                ? {
                    ...b,
                    lines: b.lines.map((l) => {
                      if (l.id !== lineId) return l;
                      const currentText = l.takes[l.activeTakeIndex]?.text ?? '';
                      const nextTakes = [
                        ...l.takes,
                        { id: uid('tk'), text: text ?? currentText, createdAt: nowIso() },
                      ];
                      return { ...l, takes: nextTakes, activeTakeIndex: nextTakes.length - 1 };
                    }),
                  }
                : b,
            ),
          };
        }),
      }));
    },

    switchTake: (blockId, lineId, index) => {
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
                        lines: b.lines.map((l) =>
                          l.id === lineId && index >= 0 && index < l.takes.length
                            ? { ...l, activeTakeIndex: index }
                            : l,
                        ),
                      }
                    : b,
                ),
              }
            : x,
        ),
      }));
    },

    deleteTake: (blockId, lineId, index) => {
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
                        lines: b.lines.map((l) => {
                          if (l.id !== lineId || l.takes.length <= 1) return l;
                          const nextTakes = l.takes.filter((_, i) => i !== index);
                          const nextIdx = Math.min(l.activeTakeIndex, nextTakes.length - 1);
                          return { ...l, takes: nextTakes, activeTakeIndex: nextIdx };
                        }),
                      }
                    : b,
                ),
              }
            : x,
        ),
      }));
    },

    insertTextIntoActiveLine: (text, mode = 'append') => {
      const state = get();
      const song = state.songs.find((s) => s.id === state.activeSongId);
      if (!song || song.blocks.length === 0) return;

      const targetBlock =
        song.blocks.find((b) => b.id === state.activeLine?.blockId) ?? song.blocks[song.blocks.length - 1];
      const targetLine =
        targetBlock.lines.find((l) => l.id === state.activeLine?.lineId) ??
        targetBlock.lines[targetBlock.lines.length - 1];

      if (mode === 'newline' || !targetLine) {
        state.addLineAfter(targetBlock.id, targetLine?.id, text);
        return;
      }
      const current = targetLine.takes[targetLine.activeTakeIndex]?.text ?? '';
      const sep = current.length === 0 || /\s$/.test(current) ? '' : ' ';
      state.updateLineText(targetBlock.id, targetLine.id, `${current}${sep}${text}`);
    },

    createStarterVerse: (lineCount = 8) => {
      const songId = get().activeSongId;
      const song = get().songs.find((s) => s.id === songId);
      if (!song) return;
      const targetBlock = song.blocks[0];
      if (!targetBlock) return;
      const needed = Math.max(0, lineCount - targetBlock.lines.length);
      if (needed === 0) return;
      const extra = Array.from({ length: needed }, () => makeLine(''));
      set((s) => ({
        songs: s.songs.map((x) =>
          x.id === songId
            ? {
                ...x,
                updatedAt: nowIso(),
                blocks: x.blocks.map((b, i) =>
                  i === 0 ? { ...b, lines: [...b.lines, ...extra] } : b,
                ),
              }
            : x,
        ),
      }));
    },

    importData: (songs, punchlines) => {
      if (songs.length === 0 && punchlines.length === 0) return;
      set((s) => {
        const mergedSongs = mergeByUpdatedAt(s.songs, songs);
        const mergedPunchlines = mergeByUpdatedAt(s.punchlines, punchlines);
        return {
          songs: mergedSongs.length > 0 ? mergedSongs : s.songs,
          punchlines: mergedPunchlines,
          activeSongId: mergedSongs[0]?.id ?? s.activeSongId,
        };
      });
    },
  });
}
