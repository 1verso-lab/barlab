import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  ActiveLineTarget,
  BlockType,
  CloudBindings,
  CloudUser,
  LyricBlock,
  LyricLine,
  MobileTab,
  Punchline,
  RightPanelTab,
  Song,
  VoiceMemoMeta,
} from '../types';
import { BLOCK_TYPE_LABELS } from '../types';
import { fetchHealth, fetchMe, mergeByUpdatedAt, pullSync, pushSync } from '../lib/sync';

function uid(prefix = 'id'): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

function nowIso(): string {
  return new Date().toISOString();
}

function makeLine(text = ''): LyricLine {
  return {
    id: uid('ln'),
    takes: [{ id: uid('tk'), text, createdAt: nowIso() }],
    activeTakeIndex: 0,
  };
}

function createSampleSong(): Song {
  const ts = nowIso();
  return {
    id: 'song_demo_dem_den_vang',
    title: 'Đêm Đèn Vàng',
    bpm: 92,
    mood: 'Boom bap · tự sự',
    updatedAt: ts,
    beat: { kind: 'metronome', label: 'Metronome 92 BPM' },
    blocks: [
      {
        id: 'blk_demo_v1',
        type: 'verse',
        label: 'Verse 1',
        lines: [
          {
            id: 'ln_demo_1',
            activeTakeIndex: 0,
            takes: [
              { id: 'tk_1a', text: 'Đèn đường vàng hắt bóng giữa màn đêm dài', createdAt: ts },
              { id: 'tk_1b', text: 'Quán quen tắt nhạc chỉ còn ánh đèn phai', createdAt: ts },
            ],
          },
          makeLine('Dòng người vội vã chẳng nhìn lại chân ai'),
          makeLine('Cà phê nguội đắng, giấy nháp đầy tương lai'),
          makeLine('Băng cassette cũ vẫn quay nhịp không sai'),
          makeLine('Ta giấu mệt mỏi sau ánh mắt lạc lối'),
          makeLine('Chạy theo hào quang giữa muôn vàn bóng tối'),
          makeLine('Có những câu hỏi tự nuốt vội trên môi'),
          makeLine('Nhạc vẫn cứ vang để lòng mình yên thôi'),
        ],
      },
      {
        id: 'blk_demo_h1',
        type: 'hook',
        label: 'Hook',
        lines: [
          makeLine('Chẳng cần ai nhớ tên giữa phố phường ồn ào'),
          makeLine('Giữ từng nhịp thở chậm dưới ánh đèn ngôi sao'),
          makeLine('Đi qua bao đêm sâu vết xước thành niềm tự hào'),
          makeLine('Vần rơi đúng phách bốn dù cuộc đời lao đao'),
        ],
      },
    ],
  };
}

function createSamplePunchlines(): Punchline[] {
  const ts = nowIso();
  return [
    {
      id: 'pl_demo_1',
      text: 'Đầu óc như băng từ: tua lại ký ức vẫn hơi rè',
      note: 'Ẩn dụ retro cassette',
      tags: ['wordplay', 'đời'],
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'pl_demo_2',
      text: 'Họ chạy theo spotlight, tao viết trong góc tối có đèn bàn',
      note: 'Đối lập sáng–tối cho Verse 2',
      tags: ['flex', 'hook'],
      createdAt: ts,
      updatedAt: ts,
    },
    {
      id: 'pl_demo_3',
      text: 'Giữa thành phố triệu tiếng còi xe, im lặng lại kêu to nhất',
      note: 'Nghịch lý mở bài boom bap',
      tags: ['buồn', 'đời'],
      createdAt: ts,
      updatedAt: ts,
    },
  ];
}

export type SyncStatus = 'idle' | 'syncing' | 'ok' | 'error';

interface BarLabState {
  songs: Song[];
  activeSongId: string;
  punchlines: Punchline[];
  memos: VoiceMemoMeta[];
  activeLine: ActiveLineTarget | null;

  // UI toggles
  rhymeHighlight: boolean;
  zenMode: boolean;
  leftOpen: boolean;
  rightOpen: boolean;
  activeRightTab: RightPanelTab;
  activeMobileTab: MobileTab;
  quickCaptureOpen: boolean;
  authModalOpen: boolean;

  // Cloud state (not persisted)
  user: CloudUser | null;
  bindings: CloudBindings;
  syncStatus: SyncStatus;
  syncMessage: string | null;
  lastSyncedAt: string | null;

  // Song actions
  selectSong: (id: string) => void;
  createSong: (title?: string) => void;
  duplicateSong: (id: string) => void;
  deleteSong: (id: string) => void;
  updateSongMeta: (id: string, patch: Partial<Pick<Song, 'title' | 'bpm' | 'mood' | 'beat'>>) => void;

  // Block actions
  addBlock: (type: BlockType) => void;
  updateBlockLabel: (blockId: string, label: string) => void;
  moveBlock: (blockId: string, direction: 'up' | 'down') => void;
  deleteBlock: (blockId: string) => void;

  // Line & Take actions
  setActiveLine: (target: ActiveLineTarget | null) => void;
  updateLineText: (blockId: string, lineId: string, text: string) => void;
  addLineAfter: (blockId: string, afterLineId?: string, initialText?: string) => string;
  deleteLine: (blockId: string, lineId: string) => void;
  addTake: (blockId: string, lineId: string, text?: string) => void;
  switchTake: (blockId: string, lineId: string, index: number) => void;
  deleteTake: (blockId: string, lineId: string, index: number) => void;
  insertTextIntoActiveLine: (text: string, mode?: 'append' | 'newline') => void;

  // Punchline Vault
  addPunchline: (text: string, note: string, tags: string[]) => void;
  deletePunchline: (id: string) => void;
  insertPunchlineToSong: (punchline: Punchline) => void;

  // Voice Memos
  addMemo: (memo: VoiceMemoMeta) => void;
  markMemoSynced: (id: string, syncedKey?: string) => void;
  deleteMemo: (id: string) => void;

  // Import/replace
  importData: (songs: Song[], punchlines: Punchline[]) => void;

  // UI actions
  setRhymeHighlight: (val: boolean) => void;
  toggleRhymeHighlight: () => void;
  setZenMode: (val: boolean) => void;
  setLeftOpen: (val: boolean) => void;
  setRightOpen: (val: boolean) => void;
  setActiveRightTab: (tab: RightPanelTab) => void;
  setActiveMobileTab: (tab: MobileTab) => void;
  setQuickCaptureOpen: (val: boolean) => void;
  setAuthModalOpen: (val: boolean) => void;

  // Cloud actions
  initCloud: () => Promise<void>;
  setUser: (user: CloudUser | null) => void;
  syncNow: () => Promise<void>;
  pullFromCloud: () => Promise<void>;
}

const initialSong = createSampleSong();

export const useBarLabStore = create<BarLabState>()(
  persist(
    (set, get) => ({
      songs: [initialSong],
      activeSongId: initialSong.id,
      punchlines: createSamplePunchlines(),
      memos: [],
      activeLine: { blockId: initialSong.blocks[0].id, lineId: initialSong.blocks[0].lines[0].id },

      rhymeHighlight: true,
      zenMode: false,
      leftOpen: true,
      rightOpen: true,
      activeRightTab: 'rhyme',
      activeMobileTab: 'editor',
      quickCaptureOpen: false,
      authModalOpen: false,

      user: null,
      bindings: { d1: false, kv: false, r2: false, ai: false, magicEmail: false },
      syncStatus: 'idle',
      syncMessage: null,
      lastSyncedAt: null,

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
        const label = type === 'verse' || type === 'pre-hook' ? `${base} ${sameTypeCount + 1}` : sameTypeCount > 0 ? `${base} ${sameTypeCount + 1}` : base;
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
                if (!afterLineId) {
                  return { ...b, lines: [...b.lines, newLine] };
                }
                const idx = b.lines.findIndex((l) => l.id === afterLineId);
                if (idx === -1) return { ...b, lines: [...b.lines, newLine] };
                const next = [...b.lines];
                next.splice(idx + 1, 0, newLine);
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
          targetBlock.lines.find((l) => l.id === state.activeLine?.lineId) ?? targetBlock.lines[targetBlock.lines.length - 1];

        if (mode === 'newline' || !targetLine) {
          state.addLineAfter(targetBlock.id, targetLine?.id, text);
          return;
        }
        const current = targetLine.takes[targetLine.activeTakeIndex]?.text ?? '';
        const sep = current.length === 0 || /\s$/.test(current) ? '' : ' ';
        state.updateLineText(targetBlock.id, targetLine.id, `${current}${sep}${text}`);
      },

      addPunchline: (text, note, tags) => {
        const trimmed = text.trim();
        if (!trimmed) return;
        const ts = nowIso();
        const item: Punchline = {
          id: uid('pl'),
          text: trimmed,
          note: note.trim(),
          tags: tags.map((t) => t.trim().toLowerCase().replace(/^#/, '')).filter(Boolean),
          createdAt: ts,
          updatedAt: ts,
        };
        set((s) => ({ punchlines: [item, ...s.punchlines] }));
      },

      deletePunchline: (id) => {
        set((s) => ({ punchlines: s.punchlines.filter((p) => p.id !== id) }));
      },

      insertPunchlineToSong: (punchline) => {
        get().insertTextIntoActiveLine(punchline.text, 'newline');
      },

      addMemo: (memo) => set((s) => ({ memos: [memo, ...s.memos] })),

      markMemoSynced: (id, syncedKey) =>
        set((s) => ({
          memos: s.memos.map((m) =>
            m.id === id ? { ...m, syncedToR2: true, key: syncedKey ?? m.key } : m,
          ),
        })),

      deleteMemo: (id) => set((s) => ({ memos: s.memos.filter((m) => m.id !== id) })),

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

      setRhymeHighlight: (val) => set({ rhymeHighlight: val }),
      toggleRhymeHighlight: () => set((s) => ({ rhymeHighlight: !s.rhymeHighlight })),
      setZenMode: (val) => set({ zenMode: val }),
      setLeftOpen: (val) => set({ leftOpen: val }),
      setRightOpen: (val) => set({ rightOpen: val }),
      setActiveRightTab: (tab) => set({ activeRightTab: tab, rightOpen: true }),
      setActiveMobileTab: (tab) => set({ activeMobileTab: tab }),
      setQuickCaptureOpen: (val) => set({ quickCaptureOpen: val }),
      setAuthModalOpen: (val) => set({ authModalOpen: val }),

      initCloud: async () => {
        const [health, me] = await Promise.all([fetchHealth(), fetchMe()]);
        if (health) {
          set({ bindings: health.bindings });
        }
        if (me?.authenticated && me.user) {
          set({ user: me.user });
        }
      },

      setUser: (user) => set({ user }),

      syncNow: async () => {
        const state = get();
        if (!state.user) {
          set({ authModalOpen: true });
          return;
        }
        set({ syncStatus: 'syncing', syncMessage: 'Đang đồng bộ D1...' });
        const pushRes = await pushSync(state.songs, state.punchlines);
        if (!pushRes.ok) {
          set({ syncStatus: 'error', syncMessage: pushRes.error || 'Lỗi đồng bộ.' });
          return;
        }
        const pullRes = await pullSync();
        if (pullRes.ok && pullRes.data) {
          const mergedSongs = mergeByUpdatedAt(state.songs, pullRes.data.songs);
          const mergedPunch = mergeByUpdatedAt(state.punchlines, pullRes.data.punchlines);
          set({
            songs: mergedSongs.length > 0 ? mergedSongs : state.songs,
            punchlines: mergedPunch,
            syncStatus: 'ok',
            lastSyncedAt: pullRes.data.syncedAt,
            syncMessage: 'Đã đồng bộ với Cloudflare D1.',
          });
        } else {
          set({
            syncStatus: 'ok',
            lastSyncedAt: pushRes.syncedAt ?? nowIso(),
            syncMessage: 'Đã lưu lên Cloudflare D1.',
          });
        }
      },

      pullFromCloud: async () => {
        const state = get();
        if (!state.user) {
          set({ authModalOpen: true });
          return;
        }
        set({ syncStatus: 'syncing', syncMessage: 'Đang tải từ D1...' });
        const pullRes = await pullSync();
        if (!pullRes.ok || !pullRes.data) {
          set({ syncStatus: 'error', syncMessage: pullRes.error || 'Không tải được dữ liệu.' });
          return;
        }
        const mergedSongs = mergeByUpdatedAt(state.songs, pullRes.data.songs);
        const mergedPunch = mergeByUpdatedAt(state.punchlines, pullRes.data.punchlines);
        set({
          songs: mergedSongs.length > 0 ? mergedSongs : state.songs,
          punchlines: mergedPunch,
          syncStatus: 'ok',
          lastSyncedAt: pullRes.data.syncedAt,
          syncMessage: `Đã hợp nhất ${pullRes.data.songs.length} bài & ${pullRes.data.punchlines.length} punchline.`,
        });
      },
    }),
    {
      name: 'barlab_state_v1',
      partialize: (state) => ({
        songs: state.songs,
        activeSongId: state.activeSongId,
        punchlines: state.punchlines,
        memos: state.memos,
        rhymeHighlight: state.rhymeHighlight,
        leftOpen: state.leftOpen,
        rightOpen: state.rightOpen,
      }),
    },
  ),
);
