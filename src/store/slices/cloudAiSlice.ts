import { fetchHealth, fetchMe, mergeByUpdatedAt, pullSync, pushSync } from '../../lib/sync';
import { nowIso } from '../storeHelpers';
import type { BarLabSliceCreator, CloudAiSlice } from '../types';

export const createCloudAiSlice: BarLabSliceCreator<CloudAiSlice> = (set, get) => ({
  openRouterKey: '',
  aiModel: 'auto',
  aiTone: 'đời thường, sắc gọn',
  user: null,
  authChecked: false,
  hasUsers: true,
  bindings: { d1: false, kv: false, r2: false, ai: false, magicEmail: false },
  syncStatus: 'idle',
  syncMessage: null,
  lastSyncedAt: null,

  setAiSettings: (patch) => set((s) => ({ ...s, ...patch })),

  initCloud: async () => {
    const [health, me] = await Promise.all([fetchHealth(), fetchMe()]);
    if (health) {
      set({ bindings: health.bindings });
    }
    if (me) {
      set({
        user: me.authenticated && me.user ? me.user : null,
        hasUsers: me.hasUsers ?? true,
        authChecked: true,
      });
      if (me.authenticated && me.user) {
        void get().pullFromCloud();
      }
    } else {
      set({ authChecked: true });
    }
  },

  setUser: (user) => set({ user, authChecked: true }),

  syncNow: async () => {
    const state = get();
    if (!state.user) {
      set({ authModalOpen: true });
      return;
    }
    set({ syncStatus: 'syncing', syncMessage: 'Đang đồng bộ D1...' });
    const pushRes = await pushSync(state.songs, state.punchlines, state.beats);
    if (!pushRes.ok) {
      set({ syncStatus: 'error', syncMessage: pushRes.error || 'Lỗi đồng bộ.' });
      return;
    }
    const pullRes = await pullSync();
    if (pullRes.ok && pullRes.data) {
      const mergedSongs = mergeByUpdatedAt(state.songs, pullRes.data.songs);
      const mergedPunch = mergeByUpdatedAt(state.punchlines, pullRes.data.punchlines);
      const localBeats = state.beats.map((b) => ({ ...b, updatedAt: b.updatedAt || b.createdAt }));
      const remoteBeats = (pullRes.data.beats ?? []).map((b) => ({ ...b, updatedAt: b.updatedAt || b.createdAt }));
      const mergedBeats = mergeByUpdatedAt(localBeats, remoteBeats);
      set({
        songs: mergedSongs.length > 0 ? mergedSongs : state.songs,
        punchlines: mergedPunch,
        beats: mergedBeats,
        syncStatus: 'ok',
        lastSyncedAt: pullRes.data.syncedAt,
        syncMessage: 'Đã đồng bộ Bài, Kho & Beat với Cloudflare D1.',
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
    const localBeats = state.beats.map((b) => ({ ...b, updatedAt: b.updatedAt || b.createdAt }));
    const remoteBeats = (pullRes.data.beats ?? []).map((b) => ({ ...b, updatedAt: b.updatedAt || b.createdAt }));
    const mergedBeats = mergeByUpdatedAt(localBeats, remoteBeats);
    set({
      songs: mergedSongs.length > 0 ? mergedSongs : state.songs,
      punchlines: mergedPunch,
      beats: mergedBeats,
      syncStatus: 'ok',
      lastSyncedAt: pullRes.data.syncedAt,
      syncMessage: `Đã đồng bộ ${pullRes.data.songs.length} bài, ${pullRes.data.punchlines.length} câu, ${remoteBeats.length} beat.`,
    });
  },
});
