import type { Punchline } from '../../types';
import { createSamplePunchlines, nowIso, uid } from '../storeHelpers';
import type { BarLabSliceCreator, MemoPunchlineSlice } from '../types';

export const createMemoPunchlineSlice: BarLabSliceCreator<MemoPunchlineSlice> = (set, get) => ({
  punchlines: createSamplePunchlines(),
  memos: [],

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

  updateMemo: (id, patch) =>
    set((s) => ({
      memos: s.memos.map((m) => (m.id === id ? { ...m, ...patch } : m)),
    })),

  markMemoSynced: (id, syncedKey) =>
    set((s) => ({
      memos: s.memos.map((m) =>
        m.id === id ? { ...m, syncedToR2: true, key: syncedKey ?? m.key } : m,
      ),
    })),

  deleteMemo: (id) => set((s) => ({ memos: s.memos.filter((m) => m.id !== id) })),
});
