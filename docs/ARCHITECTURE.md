# ARCHITECTURE.md — Kiến trúc BarLab

## 1. Bức tranh tổng thể
BarLab là ứng dụng web **offline-first PWA** chạy trên **Cloudflare Pages**:
- **Frontend (`src/`)**: React 19 + TypeScript strict + Vite 8 + Tailwind CSS v4 + Zustand (persist `barlab_state_v1` vào `localStorage` + audio blobs vào IndexedDB qua `idb-keyval`).
- **Backend (`functions/api/`)**: Cloudflare Pages Functions phục vụ REST API cùng origin (`/api/*`).
- **Dữ liệu tĩnh (`public/data/`)**: `vn-rhymes.json` (39.070 từ tiếng Việt + từ rap EN–VN), `prompts.json` (Prompt Roulette).

## 2. Cloudflare Bindings (`wrangler.jsonc`)
| Binding | Tài nguyên | Vai trò |
| --- | --- | --- |
| `DB` | D1 `barlab-db` | `users`, `invites`, `songs`, `punchlines`, `beats`, `collab_*` |
| `BARLAB_KV` | KV `BARLAB_KV` | Sessions (`sid:*`), Magic Link one-time tokens |
| `BARLAB_R2` | R2 `barlab-memos` | Voice memos & file beat audio (giới hạn 50MB/beat) |
| `AI` | Workers AI | Fallback AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `llama-3.1-8b-instruct-fast`) |

> **Lưu ý:** Không thêm `"observability"` vào `wrangler.jsonc` (Pages schema từ chối field này).

## 3. D1 Migrations (`migrations/`)
- `0001_init.sql` — `users`, `songs`, `punchlines`, `voice_memos`
- `0002_invites_and_beats.sql` — `invites`, `beats`
- `0003_collab_and_demos.sql` — bảng phòng `collab_*` và metadata demo

## 4. State & Đồng bộ
- **Zustand store (`src/store/useBarLabStore.ts`)**: composer mỏng ghép 6 slice trong `src/store/slices/` (`songSlice`, `beatVaultSlice`, `playbackCueSlice`, `memoPunchlineSlice`, `uiSlice`, `cloudAiSlice`), kèm `storeHelpers.ts` và `types.ts`. Persist key: `'barlab_state_v1'`.
- **Offline-first sync (`src/lib/sync.ts`)**: `mergeByUpdatedAt` hợp nhất song/punchline/beat giữa client và D1.
- **Audio blobs (`src/lib/storage.ts`)**: IndexedDB cache cục bộ; khi đồng đội mở Collab hoặc thiếu blob local sẽ tự kéo từ `/api/beats/:key` hoặc `/api/memos/:key` trên R2.

## 5. 3 Không gian làm việc (TopBar cố định trái)
1. **Kho Beat (`beats`)**: quản lý, nạp nhiều file, auto-tag, phân tích BPM/sections, BeatPrep Studio.
2. **Phòng Viết (`studio`)**: LyricEditor + RightPanel (`Tìm Vần`, `Brainstorm`, `Demo`, `Xuất`) + BeatDock ở đáy.
3. **Collab (`collab`)**: không gian viết nhóm đồng bộ D1 + BeatDock dùng chung với fallback R2.
