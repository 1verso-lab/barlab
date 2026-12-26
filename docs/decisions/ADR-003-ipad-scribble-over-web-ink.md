# ADR-003: Bỏ Sổ tay viết tay HTML5 Canvas, tập trung Apple Pencil Scribble-Lock native

- **Trạng thái:** Đã chốt (2026-12-26)
- **Bối cảnh:**
  1. Thử nghiệm thực tế trên iPad cho thấy Sổ Bút HTML5 Canvas (`PencilInkPad`) không đạt độ mượt/phản hồi native như Apple Notes và gây lag khi viết tay dài.
  2. Mục tiêu chính của người dùng trên iPad là viết lời **Scribble-to-Text** (viết tay trực tiếp thành chữ) — nhưng khi các dòng lời đều là `<textarea>`, nét bút tràn xuống dưới dễ khiến iPadOS Scribble tự nhảy nhầm sang câu kế tiếp.
- **Quyết định:**
  1. Xóa hoàn toàn `PencilInkPad.tsx`, `inkCanvasHelpers.ts`, và các helper lưu trữ JSON dư (`saveJson`/`loadJson`).
  2. Áp dụng chế độ **Scribble-Lock** trên iPad (`ipadMode`): **chỉ đúng 1 dòng đang chọn** render `<textarea>` trong khung rộng `min-h-[84px]`, kèm thanh điều hướng 1 chạm (`← Trước / Tiếp → / + Dòng / Mốc / +T / Xong`). Mọi dòng khác render `<div>` tĩnh và chỉ mở khóa sửa khi chạm chủ đích (`drift <= 10px`).
  3. Thay nút `Sổ Bút` trên bảng nổi bằng nút **`Bài hát`** (mở thanh trái `LeftSidebar`) và sửa cử chỉ trên `useIpadMultiTouch` + `IpadPencilPalette` (chặn `touchstart`/`touchmove` passive: false).
