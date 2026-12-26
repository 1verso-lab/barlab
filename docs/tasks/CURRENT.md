# CURRENT TASK

- **Nhánh:** `feat/unified-topbar-collab-sync-newline`
- **Mục tiêu:**
  1. Thu gọn `TopBar` thành thanh `48px` (`h-12`) tối giản, đồng nhất 100% khi đổi giữa `Kho Beat` / `Phòng Viết` / `Collab` và `Viết Verse` / `Giấy nháp`.
  2. Tạo `WorkspaceSubBar` dùng chung để đồng bộ hoàn toàn giao diện & trải nghiệm giữa `Phòng Viết` và `Collab` (cùng switch `Viết Verse ↔ Giấy nháp` full-width, cùng nút mở cột trái/phải, tên bài/project và công cụ).
  3. Thêm nút **`↵ Xuống dòng`** trong `ScratchpadPanel` (tối ưu cho Apple Pencil Scribble trên iPad, không làm mất focus khi bấm).
- **File chạm:**
  - `src/components/layout/TopBar.tsx`
  - `src/components/editor/WorkspaceSubBar.tsx` (mới)
  - `src/components/tools/ScratchpadPanel.tsx`
  - `src/components/editor/LyricEditor.tsx`
  - `src/components/collab/CollabLyricArea.tsx`
  - `src/components/collab/CollabWorkspace.tsx`
  - `src/App.tsx`
  - `docs/modules/lyric-editor.md`
  - `docs/modules/collab.md`
- **Tiêu chí xong:** `npm run check` xanh 100%, merge `--no-ff` vào `main`, dọn `CURRENT.md`, push GitHub và deploy Cloudflare Pages.
- **Không làm gì:** Không sửa persist key `'barlab_state_v1'` hay `partialize`, không sửa `wrangler.jsonc`.
