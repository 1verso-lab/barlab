# BarLab — Rap Lyric & Brainstorm Studio

Ứng dụng web tối giản phong cách **retro analog studio** chuyên hỗ trợ brainstorm, tìm vần và viết lời rap (ưu tiên tiếng Việt + hỗ trợ Anh–Việt), thiết kế để chạy mượt offline-first dưới dạng PWA và deploy thẳng lên **Cloudflare Pages** (`barlab.pages.dev`).

## Tính năng nổi bật

- **Lyric Editor theo block** (`Intro`, `Verse`, `Pre-Hook`, `Hook`, `Bridge`, `Outro`), sắp xếp lên/xuống, **Multi-Take (`A/B/C`)** cho từng câu.
- **Đếm âm tiết & ước lượng bar** theo BPM, cảnh báo nhẹ những câu lệch nhịp.
- **Rhyme Engine tiếng Việt & Anh–Việt**:
  - Tô màu đa vần trực tiếp dưới từng dòng (hiển thị tách biệt để không làm lệch con trỏ gõ tiếng Việt IME).
  - Tab **Tìm Vần** với 3 chế độ: *Vần chính*, *Vần thông*, *Đa vần*.
- **Brainstorm Studio**:
  - Vòng quay ý tưởng (Chủ đề, Góc nhìn, Flow, Biện pháp, Từ khóa) có khóa từng mục.
  - **Freestyle Timer** tự đổi từ khóa mỗi 4 hoặc 8 bar theo BPM.
  - **Gợi Ý AI** qua **Cloudflare Workers AI** (`@cf/meta/llama-3.1-8b-instruct`), tự fallback gợi ý khung local nếu chưa bật binding.
- **Beat Dock kiểu cassette deck**:
  - Nạp file `.mp3/.wav` local (lưu trong IndexedDB) kèm **Loop A–B**.
  - Nhúng link YouTube beat.
  - Metronome analog (Web Audio API) + **Tap Tempo** (`T`).
- **Ghi âm nháp (Voice Memo)** trực tiếp bằng `MediaRecorder`, lưu trong IndexedDB và đồng bộ lên **Cloudflare R2**.
- **Kho Punchline & Quick Capture (`Ctrl+K` / `⌘K`)** lọc theo `#tag`, chèn 1 click vào bài đang viết.
- **Zen / Stage Mode** toàn màn hình chữ lớn, tự động cuộn theo BPM.
- **Đăng nhập nhẹ & Đồng bộ Cloudflare**:
  - **Passcode** (PBKDF2-SHA256 lưu trong D1, session lưu trong KV).
  - **Magic Link** (one-time token trong KV; gửi email qua Resend nếu cấu hình `RESEND_API_KEY`, hoặc hiện link preview khi tự host nhanh).
- **Xuất / Nhập**: `.txt` sạch, `.md`, và sao lưu toàn bộ `.json`.

## Phím tắt

| Phím tắt | Tác dụng |
| :--- | :--- |
| `Ctrl/⌘ + K` | Mở Quick Capture / nhảy nhanh sang bài hát |
| `Ctrl/⌘ + Shift + R` | Bật / tắt tô màu vần |
| `Space` (ngoài ô nhập) | Phát / tạm dừng beat hoặc metronome |
| `T` (ngoài ô nhập) | Tap Tempo đo BPM |
| `Esc` | Đóng Zen Mode / modal |

## Chạy local

```bash
npm install
npm run dev
```

Build production và chạy thử kèm Cloudflare Pages Functions local:

```bash
npm run build
npm run db:migrate:local
npm run cf:dev
```

## Triển khai lên Cloudflare Pages (`barlab.pages.dev`)

1. **Đăng nhập Wrangler:**
   ```bash
   npx wrangler login
   ```
2. **Tạo tài nguyên D1, KV và R2:**
   ```bash
   npx wrangler d1 create barlab-db
   npx wrangler kv namespace create BARLAB_KV
   npx wrangler r2 bucket create barlab-memos
   ```
3. **Cập nhật ID vào `wrangler.jsonc`:**
   - Thay `REPLACE_WITH_YOUR_D1_DATABASE_ID` bằng `database_id` của D1.
   - Thay `REPLACE_WITH_YOUR_KV_NAMESPACE_ID` bằng `id` của KV.
4. **Chạy migration lên D1 remote:**
   ```bash
   npm run db:migrate:remote
   ```
5. **(Tùy chọn) Cấu hình Magic Link email qua Resend:**
   - Thêm secret `RESEND_API_KEY` (và biến `MAGIC_LINK_FROM`, `PUBLIC_APP_URL`) trong **Cloudflare Pages → Settings → Environment variables**.
   - Nếu không cấu hình, API vẫn tạo Magic Link one-time và trả về link đăng nhập preview để bạn test nhanh.
6. **Build & deploy:**
   ```bash
   npm run build
   npm run cf:deploy
   ```

> Mẹo: Bạn có thể kết nối trực tiếp repo GitHub này với **Cloudflare Pages** (Build command: `npm run build`, Output directory: `dist`) để mỗi lần `git push` sẽ tự động deploy lên `barlab.pages.dev`.

## Kiểm tra kiểu dữ liệu

```bash
npx tsc -b --noEmit
npx tsc -p tsconfig.functions.json --noEmit
```

## Cấu trúc chính

```text
barlab/
├── public/data/            # Từ điển vần VN/EN & bộ prompt brainstorm
├── migrations/0001_init.sql # Schema D1 (users, songs, punchlines, voice_memos)
├── functions/api/          # Pages Functions (health, auth, sync D1, memos R2, ai)
└── src/
    ├── lib/                # rhymeEngine, syllableCounter, audioEngine, storage, sync
    ├── store/              # Zustand store + offline-first persist
    └── components/         # TopBar, LeftSidebar, LyricEditor, RightPanel, BeatDock, Modals, Stage
```
