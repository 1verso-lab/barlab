# CURRENT TASK

- **Nhánh:** `feat/fullwidth-scratchpad-switch`
- **Mục tiêu:** Đưa `Giấy nháp` (`ScratchpadPanel`) khỏi `RightPanel` chật hẹp lên thành màn hình chính chiếm **full chiều ngang** (rộng hơn cả phần Verse), có thanh switch **`Viết Verse` ↔ `Giấy nháp`** rõ ràng hoạt động đồng nhất trên PC, iPad và Mobile; đồng thời chuyển panel nổi `IpadPencilPalette` sang dạng **thanh dọc bám mép** (`54px` thu gọn / `188px` 2 cột mở rộng).
- **File chạm:**
  - `src/types/index.ts`
  - `src/store/types.ts`
  - `src/store/slices/uiSlice.ts`
  - `src/components/tools/RightPanel.tsx`
  - `src/components/tools/ScratchpadPanel.tsx`
  - `src/components/editor/LyricEditor.tsx`
  - `src/components/layout/TopBar.tsx`
  - `src/App.tsx`
  - `src/components/ipad/IpadPencilPalette.tsx`
  - `docs/modules/lyric-editor.md`
  - `docs/modules/ipad-studio.md`
- **Tiêu chí xong:** `npm run check` xanh 100%, merge `--no-ff` vào `main`, dọn `CURRENT.md`, push GitHub và deploy Cloudflare Pages.
- **Không làm gì:** Không sửa persist key `'barlab_state_v1'` hay `partialize`, không sửa `wrangler.jsonc`.
