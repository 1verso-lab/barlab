# Module: iPad Studio & Apple Pencil

## Phạm vi
Giao diện chuyên biệt **chỉ kích hoạt trên iPad** (iPadOS 13+ giả lập Desktop Safari qua `MacIntel` + `maxTouchPoints > 1`, hoặc `/iPad/i`; hỗ trợ test nhanh bằng `?ipad=1` / `?ipad=0`). Tối ưu **Apple Pencil Scribble-to-Text native** và cử chỉ/phím tắt thay bàn phím. Xem [ADR-003](../decisions/ADR-003-ipad-scribble-over-web-ink.md).

## File chính
- `src/lib/ipadDetect.ts` — `detectIsIpad` & `useIpadEnvironment` (bật `pencilActive` khi phát hiện `pointerType === 'pen'`)
- `src/lib/__tests__/ipadDetect.test.ts` — Unit test ma trận thiết bị
- `src/components/ipad/useIpadMultiTouch.ts` — Cử chỉ chạm nhanh đồng thời toàn màn hình (2 ngón: Play/Pause, 3 ngón: bật/tắt tô màu vần)
- `src/components/ipad/IpadPencilPalette.tsx` — Bảng nổi kéo thả được + đổi tay Trái/Phải + **Bàn cử chỉ** (`touchstart`/`touchmove` non-passive `preventDefault`, hiển thị hướng vuốt trực tiếp) + lưới 9 nút `44×44` gồm cả **`Bài hát` (thanh trái)** và **`Công cụ` (thanh phải)**

## Cơ chế Scribble-Lock & Drawer
- **Scribble-Lock (`BlockLineRow` khi `ipadMode`)**: chỉ dòng đang active mới là `<textarea>` trong khung rộng `min-h-[84px]`, có thanh nút 1 chạm (`← Trước / Tiếp → / + Dòng / Mốc / +T / Xong`). Mọi dòng còn lại là `<div>` tĩnh chỉ kích hoạt khi chạm chủ đích (`drift <= 10px`, `< 380ms`), giúp nét bút tràn xuống dưới không bao giờ nhảy nhầm sang câu khác.
- **Bàn cử chỉ**: 1 chạm (Phát/Dừng), 2 chạm nhanh (Chấm mốc câu), vuốt `←/→` (`24px`, Lùi/Tiến 1 bar), vuốt `↑/↓` (Section trước/sau), nhấn giữ `380ms` (Lặp section).
- **Drawer thông minh**: giữ giao diện iPad kể cả ở Split View hẹp; trên màn `< xl`, mở thanh trái (`Bài hát`) sẽ tự đóng thanh phải (`Công cụ`) và ngược lại, nằm gọn bên dưới `TopBar` (`top-14`).
