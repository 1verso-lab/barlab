# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Thiết kế lại bố cục iPad: waveform cao 112px hỗ trợ Pointer/Zoom, thanh Transport 2 hàng rộng rãi và bảng nổi thu gọn vẫn hiện nút chính
- **Nhánh:** `feat/ipad-layout-and-compact-palette`
- **Mục tiêu:** Tăng chiều cao waveform trên iPad lên `112px` kèm kéo mép loop/ranh giới bằng Pointer Events + nút Zoom `-/+/Toàn bài`; tách `IpadTransportBar.tsx` 2 hàng `44px` chỉ render trên iPad; mặc định thu gọn `IpadPencilPalette` thành thanh pill ngang chứa sẵn nút chính (`Phát/Dừng, -1B, Lặp, Mốc, Bài hát, Công cụ, Mở full`).
- **File dự kiến chạm:** `src/components/beat/{WaveformCanvas,BeatDock}.tsx`, `src/components/ipad/{IpadTransportBar,IpadPencilPalette}.tsx`, `src/App.tsx`, `docs/modules/{ipad-studio,beat-engine}.md`, `docs/tasks/CURRENT.md`
- **Tiêu chí xong:** `npm run check` xanh, `IpadTransportBar.tsx <= 210`, `IpadPencilPalette.tsx <= 350`, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa `TransportBar.tsx` của desktop hay thuật toán Beat Grid.
