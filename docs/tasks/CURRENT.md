# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Thu gọn thanh nổi iPad chỉ còn 4 nút chính & thêm nút xóa dòng trong ô viết Scribble
- **Nhánh:** `fix/ipad-minimal-pill-and-delete-line`
- **Mục tiêu:** Trên pill thu gọn của `IpadPencilPalette`, chỉ giữ `Play/Pause`, `Reloop`, `Ô trái`, `Ô phải` (kèm tay kéo & nút mở rộng, chuyển nút `Beat` vào panel đầy đủ). Thêm nút `Xóa` dòng ngay dưới khung viết `BlockLineRow` khi `scribbleActive && canDeleteLine`.
- **File dự kiến chạm:** `src/components/ipad/IpadPencilPalette.tsx`, `src/components/editor/BlockLineRow.tsx`, `docs/modules/ipad-studio.md`, `docs/tasks/CURRENT.md`
- **Tiêu chí xong:** `npm run check` xanh, `BlockLineRow.tsx <= 315`, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa desktop/mobile UI hay thuật toán Beat Grid.
