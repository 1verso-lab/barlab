# docs/INDEX.md — Bản đồ định vị BarLab

> Đọc file này để nhảy thẳng tới đúng doc + thư mục code, tránh grep toàn bộ repo.

| Muốn sửa / tìm hiểu | Đọc doc | Thư mục / File chính |
| --- | --- | --- |
| BeatDock, Waveform, Beat Grid 4/4–3/4, BPM, CLICK, AudioEngine | [beat-engine.md](modules/beat-engine.md) | `src/components/beat/`, `src/lib/audioEngine.ts`, `src/lib/beatAnalyzer.ts` |
| LyricEditor, Block/Take, Nháp tự do, Karaoke, Shortcuts, đếm âm tiết | [lyric-editor.md](modules/lyric-editor.md) | `src/components/editor/`, `src/components/tools/ScratchpadPanel.tsx`, `src/lib/syllableCounter.ts`, `src/components/stage/` |
| Từ điển 39K, vần đôi 6 thanh, AI OpenRouter / Workers AI | [rhyme-ai.md](modules/rhyme-ai.md) | `src/components/tools/RhymeFinder.tsx`, `src/lib/rhymeEngine.ts`, `functions/api/ai.ts` |
| Phòng Collab, phân vai, comment, shared beat R2 | [collab.md](modules/collab.md) | `src/components/collab/`, `src/lib/collabApi.ts`, `functions/api/collab/` |
| Kho Beat, BeatPrepModal, Auto-tag, Voice Demo, Mic ĐT WebRTC, IndexedDB | [vault-demos.md](modules/vault-demos.md) | `src/components/vault/`, `src/components/pocket/`, `src/lib/livePhoneMic.ts`, `src/components/tools/VoiceMemoPanel.tsx`, `src/lib/beatTagger.ts` |
| Giao diện iPad & Apple Pencil (Scribble, Sổ Bút, Bàn cử chỉ nổi) | [ipad-studio.md](modules/ipad-studio.md) | `src/components/ipad/`, `src/lib/ipadDetect.ts` |
| Auth Gate, Mã mời, D1/KV/R2 sync, Migrations, Deploy | [auth-infra.md](modules/auth-infra.md) | `src/components/auth/`, `src/lib/sync.ts`, `functions/api/auth/`, `migrations/` |
| Tổng quan kiến trúc, luồng dữ liệu, Cloudflare bindings | [ARCHITECTURE.md](ARCHITECTURE.md) | `src/store/`, `functions/api/`, `wrangler.jsonc` |

## Quy hoạch & Lịch sử
- Việc đang làm: [tasks/CURRENT.md](tasks/CURRENT.md)
- Backlog & Nợ kỹ thuật: [tasks/BACKLOG.md](tasks/BACKLOG.md)
- Quyết định kiến trúc (ADR): [ADR-001](decisions/ADR-001-beatgrid-over-stem-dsp.md), [ADR-002](decisions/ADR-002-webrtc-live-phone-mic.md), [ADR-003](decisions/ADR-003-ipad-scribble-over-web-ink.md)
- Lịch sử cũ (34 commit đầu): [archive/DEVLOG-v1.md](archive/DEVLOG-v1.md) *(chỉ mở khi cần tra cứu lịch sử)*
