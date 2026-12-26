# Module: iPad Studio & Apple Pencil

## Phạm vi
Giao diện chuyên biệt **chỉ kích hoạt trên iPad** (iPadOS 13+ giả lập Desktop Safari qua `MacIntel` + `maxTouchPoints > 1`, hoặc `/iPad/i`; hỗ trợ test nhanh bằng `?ipad=1` / `?ipad=0`). Ưu tiên không gian viết lời (`Be Vietnam Pro`), thanh beat gọn có thể **ẩn hoàn toàn** và bảng nổi thu gọn vẫn hiện nút chính. Xem [ADR-003](../decisions/ADR-003-ipad-scribble-over-web-ink.md).

## File chính
- `src/lib/ipadDetect.ts` — `detectIsIpad` & `useIpadEnvironment` (bật `pencilActive` khi phát hiện `pointerType === 'pen'`)
- `src/lib/__tests__/ipadDetect.test.ts` — Unit test ma trận thiết bị
- `src/components/ipad/useIpadMultiTouch.ts` — Cử chỉ chạm nhanh đồng thời toàn màn hình (2 ngón: Play/Pause, 3 ngón: bật/tắt tô màu vần)
- `src/components/ipad/IpadTransportBar.tsx` — Thanh Transport **1 hàng `56px`** riêng cho iPad (Play/Pause `44px`, nút **`↺` về đầu loop**, cụm Loop `2c/4c/8c/A/B/←1B/1B→`, `Sóng`, `REC`, menu **`⋯`** gom công cụ phụ, và nút **`Ẩn`** thu cả thanh thành pill `Hiện Beat`)
- `src/components/ipad/IpadPencilPalette.tsx` — Thanh nổi **dạng dọc bám mép** mặc định thu gọn `54px` (`Play/Pause`, `↺ Reloop`, `Ô trái`, `Ô phải`, tay kéo & `Mở full`); mở rộng thành panel dọc `188px` gồm Bàn cử chỉ non-passive + lưới 2 cột + nút `Vần` + ẩn/hiện dock + đổi mép Trái/Phải + `?` (tự hít gọn về mép khi thu nhỏ)

## Cơ chế Scribble-Lock, Waveform & Không gian viết
- **TopBar mỏng `48px`** (`h-12`) + **thanh nhảy nhanh Section** trên đầu trang viết lời (`LyricEditor`, `max-w-[840px]`), header `BlockCard` gom 1 hàng gọn (bỏ cụm `[-4s | 4 | +4s]` trùng lặp).
- **Waveform iPad (`WaveformCanvas` khi `ipadMode`)**: cao `96px`, kéo mép loop `18px` / ranh giới `14px` bằng Pointer Events `touch-none`; **bộ đếm phách LED `w-7 h-7` luôn hiện ngay trên đầu waveform**; thanh công cụ chỉnh nhịp thu gọn sau nút **`Chỉnh nhịp`**.
- **Đồng bộ Phòng Viết & Collab**: `CollabWorkspace` dùng chung `BlockLineRow` (Scribble-Lock, `Be Vietnam Pro`, nút `Xóa` dòng), thanh nhảy nhanh Section, drawer trái/phải (`inDrawer`, tự đóng bên đối diện `< xl`), `BeatDock` ẩn/hiện, cử chỉ 2/3 ngón và `IpadPencilPalette` (4 nút thu gọn).
- **Scribble-Lock (`BlockLineRow` khi `ipadMode`)**: font chữ lời `Be Vietnam Pro` (`.font-lyric`), dòng nghỉ là `<div>` tĩnh (`16.5px`), chỉ dòng đang chọn mở `<textarea>` trong khung `min-h-[92px]` (`18px`) kèm nút 1 chạm (`← Trước / Tiếp → / + Dòng / Mốc / +T / Xóa / Xong`).
- **Drawer thông minh**: giữ giao diện iPad kể cả ở Split View hẹp; trên màn `< xl`, mở thanh trái (`Bài hát`) tự đóng thanh phải (`Công cụ`) và ngược lại, nằm dưới `TopBar` (`top-12`).
