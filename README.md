# BarLab — Rap Lyric & Brainstorm Studio

Ứng dụng web tối giản phong cách **retro jazz-lounge studio** hỗ trợ brainstorm, tìm vần tiếng Việt 6 thanh, phân tích beat và viết lời rap nhóm (offline-first PWA trên **Cloudflare Pages**).

- **Live:** `https://barlab-1gn.pages.dev`
- **Tài liệu nội bộ:** bắt đầu từ [`AGENTS.md`](AGENTS.md) và [`docs/INDEX.md`](docs/INDEX.md).

## Tính năng chính

- **Kho Beat & Beat Prep Studio:** Nạp nhiều beat (sync R2 tới 50MB), auto-analyze BPM/sections, auto-tag (`#boombap`, `#freestyle`, `#jazz`, `#lofi`), chỉnh ranh giới section & preset trước khi viết.
- **BeatDock DAW:** Waveform HiDPI 2.400 đỉnh, lưới phách chuẩn `4/4 ↔ 3/4`, nút `Đặt B1`, bộ đếm phách trực quan 60fps `1–2–3–4`, sửa BPM trực tiếp (tự đọc BPM từ tên file), Auto-Loop `4B / 8B`, Pre-roll `-1B/-2B`, tốc độ `0.75×–1.1×` giữ tông, tiếng `CLICK` khóa theo `audio.currentTime`, Zoom/Drag-pan/Overview Scrollbar, cue pins.
- **Phòng Viết (`LyricEditor`):** Block CRUD (`Intro`, `Verse`, `Pre-Hook`, `Hook`, `Chorus`, `Bridge`, `Outro`), Multi-Take `A/B/C`, đếm âm tiết VN/EN & ước lượng bar, Rhyme Highlighter tách lớp IME, Follow Playhead, **Karaoke / Teleprompter**, Zen / Stage Mode.
- **Động cơ Vần Đôi 6 Thanh & AI:** Từ điển 39.070 từ tiếng Việt thực (`Viet11K` + `Viet39K`) + từ rap EN–VN, pre-index O(1) (`<1ms`), xếp tầng `Vần đôi chuẩn → Vần đôi → Đồng dấu → Vần đơn → Vần thông`, kết hợp OpenRouter `:free` (key lưu cục bộ) + fallback Cloudflare Workers AI và bộ kiểm âm client.
- **Brainstorm & Freestyle:** Prompt Roulette + Freestyle ưu tiên Metronome (`50–220 BPM`, `±5`, presets).
- **Collab Workspace:** Không gian viết chung đồng bộ D1 + trọn bộ BeatDock Waveform (tự tải beat từ R2), phân vai `@handle` theo block, nhận xét trích dẫn từng câu/block, kho beat chung.
- **Auth Gate mời riêng:** User đầu tiên làm `owner`, người sau dùng mã mời `BAR-XXXXXX` (Passcode PBKDF2-SHA256 / Magic Link).

## Lệnh phát triển

```powershell
npm install
npm run dev           # Vite dev server
npm run typecheck     # Kiểm tra TS frontend + Cloudflare Functions
npm run test          # Chạy Vitest cho các engine thuần logic
npm run build         # Build production (dist/)
npm run check         # Chạy toàn bộ typecheck + test + build
```

### Cloudflare Local & Deploy

```powershell
npm run db:migrate:local
npm run cf:dev
npm run db:migrate:remote
npx wrangler pages deploy dist --project-name=barlab --branch=main --commit-dirty=false
```

## Cấu trúc chính

```text
barlab/
├── AGENTS.md           # Quy tắc 2-Gear Mode & guardrails (Tier 0)
├── docs/               # Tài liệu phân tầng (INDEX, ARCHITECTURE, modules, decisions, tasks)
├── public/data/        # Từ điển vần VN/EN (39K) & bộ prompt brainstorm
├── migrations/         # D1 SQL migrations (0001–0003)
├── functions/api/      # Cloudflare Pages Functions (auth, sync, beats/memos R2, collab, ai)
└── src/
    ├── store/          # Zustand store + slices (persist barlab_state_v1)
    ├── lib/            # rhymeEngine, syllableCounter, beatAnalyzer, audioEngine, storage, sync
    └── components/     # auth, beat, collab, editor, layout, stage, tools, ui, vault
```
