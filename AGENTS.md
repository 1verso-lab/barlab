# AGENTS.md — Quy tắc làm việc cho BarLab

> File **Tier 0** (luôn đọc đầu session, giữ ≤ 80 dòng). Sau file này, đọc [`docs/INDEX.md`](docs/INDEX.md) và **đúng 1 file** trong `docs/modules/` liên quan tới task.

## Dự án
**BarLab** — Rap Lyric & Brainstorm Studio (React 19 + Vite 8 + TypeScript + Tailwind v4 + Zustand + PWA + Cloudflare Pages Functions: D1 / KV / R2 / Workers AI). Live: `https://barlab-1gn.pages.dev`.

## 2-Gear Mode (Cơ chế 2 số)
- **Số 1 — Explore Mode (`exp/*`)**: Khi đang dò hướng / prototype UI / thử thuật toán mới. **Được phép messy**: tạm bỏ qua ngưỡng kích thước file, unit test và cập nhật docs để ra thứ chạy được nhanh nhất.
  - Nếu hướng **bỏ**: xóa nhánh `exp/*`, ghi 3–5 dòng vào `docs/decisions/` (đã thử gì, sao không hợp).
  - Nếu hướng **chốt giữ**: chuyển sang Lock-in Mode.
- **Số 2 — Lock-in Mode (`feat/*`, `fix/*`, `refactor/*` → `main`)**:
  1. Ghi scope ngắn gọn vào `docs/tasks/CURRENT.md` (mục tiêu, file chạm, tiêu chí xong, không làm gì).
  2. Code gọn, chạy `npm run check` xanh.
  3. Xóa code chết/log tạm; cập nhật đúng 1 file `docs/modules/<tên>.md` nếu có đổi hành vi/cấu trúc.
  4. Merge vào `main`, xóa nhánh đã merge, dọn trống `docs/tasks/CURRENT.md` (ghi nợ phát sinh vào `docs/tasks/BACKLOG.md`).

## Quy ước 3-Tier Context (Tiết kiệm Token)
- **Tier 0**: `AGENTS.md` (file này).
- **Tier 1**: `docs/INDEX.md` + `docs/ARCHITECTURE.md` (chỉ đọc ARCHITECTURE khi đụng backend/schema/sync).
- **Tier 2**: Chỉ mở đúng 1 file `docs/modules/*.md` thuộc miền đang sửa. **Không** đọc toàn bộ repo hay `docs/archive/`.

## Guardrails Kỹ thuật (khi ở Lock-in Mode)
- **Ngưỡng file**: mục tiêu ≤ 350 dòng/file. Vượt 450 dòng → tách trước khi thêm feature mới.
- **Windows PowerShell 5.1**: dùng `;` và kiểm tra `$LASTEXITCODE`, **không** dùng `&&` hay `||`.
- **Cloudflare Pages `wrangler.jsonc`**: **TUYỆT ĐỐI KHÔNG** thêm trường `"observability"`.
- **60fps hot paths**: playhead, loop A–B, beat counter LED giữ trong `ref` + `requestAnimationFrame` — không đẩy vào React state mỗi frame.
- **Store persist**: giữ nguyên key `'barlab_state_v1'` và danh sách `partialize` nếu không có migration rõ ràng.
- **UX & Thẩm mỹ**:
  - Tiếng Việt tự nhiên, tối giản, ấm áp kiểu phòng thu jazz/retro.
  - Không dùng icon ngôi sao / đũa phép AI cliché.
  - Không dùng `<select>` native — dùng `src/components/ui/CustomSelect.tsx`.
  - Mọi ô nhập số (BPM, số giây tiến/lùi) phải xóa trống được bằng Backspace để gõ số mới mà không cần bôi đen.

## Lệnh chuẩn
```powershell
npm run dev           # Vite dev server (5173)
npm run typecheck     # tsc frontend + tsc functions
npm run test          # Vitest run (engine thuần logic)
npm run build         # tsc -b && vite build
npm run check         # typecheck + test + build (bắt buộc xanh trước khi merge main)
npx wrangler pages deploy dist --project-name=barlab --branch=main --commit-dirty=false
```
