# Module: iPad Studio & Apple Pencil

## Phạm vi
Giao diện chuyên biệt **chỉ kích hoạt trên iPad** (iPadOS 13+ giả lập Desktop Safari qua `MacIntel` + `maxTouchPoints > 1`, hoặc `/iPad/i`; hỗ trợ test nhanh bằng `?ipad=1` / `?ipad=0`). Tối ưu **Apple Pencil Scribble-to-Text native**, waveform cảm ứng lớn, thanh transport 2 hàng `44px` và bảng nổi thu gọn vẫn chứa nút chính. Xem [ADR-003](../decisions/ADR-003-ipad-scribble-over-web-ink.md).

## File chính
- `src/lib/ipadDetect.ts` — `detectIsIpad` & `useIpadEnvironment` (bật `pencilActive` khi phát hiện `pointerType === 'pen'`)
- `src/lib/__tests__/ipadDetect.test.ts` — Unit test ma trận thiết bị
- `src/components/ipad/useIpadMultiTouch.ts` — Cử chỉ chạm nhanh đồng thời toàn màn hình (2 ngón: Play/Pause, 3 ngón: bật/tắt tô màu vần)
- `src/components/ipad/IpadTransportBar.tsx` — Thanh Transport 2 hàng riêng cho iPad (nút Play/Pause `44px`, cụm Loop `2c/4c/8c/A/B/←1B/1B→` `40px`, `REC`, và hàng phụ `Sóng / Chấm mốc / Pre / Speed / CLICK / Đổi Beat / Mic ĐT`)
- `src/components/ipad/IpadPencilPalette.tsx` — Bảng nổi mặc định **thu gọn thành thanh pill ngang có sẵn nút chính** (`Phát/Dừng, -1B, Lặp, Mốc, Bài hát, Công cụ, Mở full`); mở rộng thành Bàn cử chỉ non-passive + lưới 3×3 + đổi tay Trái/Phải + `?`

## Cơ chế Scribble-Lock, Waveform & Drawer
- **Waveform iPad (`WaveformCanvas` khi `ipadMode`)**: cao `112px` (gần gấp đôi `66px`), vùng chạm kéo mép loop `18px` / ranh giới `14px`, dùng Pointer Events + `setPointerCapture` + `touch-none`, kèm cụm nút **`Zoom − / + / Toàn bài`**.
- **Scribble-Lock (`BlockLineRow` khi `ipadMode`)**: chỉ dòng đang active mới là `<textarea>` trong khung rộng `min-h-[84px]`, có thanh nút 1 chạm (`← Trước / Tiếp → / + Dòng / Mốc / +T / Xong`). Mọi dòng khác là `<div>` tĩnh chỉ mở khi chạm chủ đích (`drift <= 10px`, `< 380ms`).
- **Drawer thông minh**: giữ giao diện iPad kể cả ở Split View hẹp; trên màn `< xl`, mở thanh trái (`Bài hát`) tự đóng thanh phải (`Công cụ`) và ngược lại, nằm dưới `TopBar` (`top-14`).
