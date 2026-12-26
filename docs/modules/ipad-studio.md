# Module: iPad Studio & Apple Pencil

## Phạm vi
Giao diện chuyên biệt **chỉ kích hoạt trên iPad** (nhận diện iPadOS 13+ giả lập Desktop Safari qua `MacIntel` + `maxTouchPoints > 1`, hoặc `/iPad/i`; hỗ trợ ghi đè test nhanh bằng `?ipad=1` / `?ipad=0`). Không ảnh hưởng PC, Mac, iPhone hay Android.

## File chính
- `src/lib/ipadDetect.ts` — `detectIsIpad` (kiểm tra nghiêm ngặt iPad) & `useIpadEnvironment` (bật trạng thái `pencilActive` khi phát hiện `pointerType === 'pen'`)
- `src/lib/__tests__/ipadDetect.test.ts` — Unit test ma trận thiết bị (iPadOS 13+, legacy iPad, Mac, Windows touch, iPhone, Android, `?ipad=1`/`?ipad=0`)
- `src/components/ipad/useIpadMultiTouch.ts` — Cử chỉ đa chạm toàn màn hình (chạm nhanh 2 ngón: Play/Pause, 3 ngón: bật/tắt tô màu vần)
- `src/components/ipad/PencilInkPad.tsx` — Sổ tay viết tay Apple Pencil (120Hz `getCoalescedEvents`, độ dày theo lực nhấn, **Chống tì tay / Palm Rejection**, bút/dạ quang/tẩy nét, giấy dòng kẻ/chấm lưới/trơn, undo/redo, tự lưu IndexedDB `barlab_ink_<songId>`)
- `src/components/ipad/inkCanvasHelpers.ts` — Hàm vẽ giấy, nét Bezier theo lực nhấn & kiểm tra va chạm tẩy nét thuần canvas cho `PencilInkPad`
- `src/components/ipad/IpadPencilPalette.tsx` — Bảng lệnh & **Bàn cử chỉ Pencil nổi** kéo thả được (`setPointerCapture` + đổi tay Trái/Phải + bàn cử chỉ 1 chạm/2 chạm/vuốt 4 hướng/nhấn giữ + lưới nút `44×44` + bảng gợi ý cử chỉ `?`)

## Cử chỉ Apple Pencil & Cảm ứng
- **Trên từng dòng lời (`BlockLineRow` khi `ipadMode`)**: cỡ chữ tối thiểu `16px` / vùng chạm `44px` tối ưu **Scribble**; vuốt phải trên cột mốc/số dòng để chấm mốc, vuốt trái để thêm/đổi Take.
- **Trên Bàn cử chỉ Pencil**: 1 chạm (Phát/Dừng), 2 chạm (Chấm mốc & nhảy câu), vuốt `←/→` (Lùi/Tiến 1 bar), vuốt `↑/↓` (Section trước/sau), nhấn giữ (Lặp section).
- **Đa chạm toàn màn hình**: 2 ngón (Play/Pause), 3 ngón (Bật/Tắt tô màu vần).
- **Drawer thông minh**: màn hình iPad dọc (`< xl`) mở `LeftSidebar`/`RightPanel` dạng slide-over để giữ trọn chiều ngang viết lời.
