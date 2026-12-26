# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Phóng to bộ đếm nhịp trên waveform, bỏ 5 nút thừa (`Gõ nhịp`, `Phân tích`, `+Phần`, `Zoom phần`, `-4B/+4B`), đồng bộ Collab theo Phòng Viết trên iPad
- **Nhánh:** `feat/waveform-cleanup-beat-counter-and-ipad-collab`
- **Mục tiêu:** Đưa bộ đếm nhịp `B17 [1][2][3][4]` lớn rõ ngay trên waveform (PC, Mobile & iPad); gỡ bỏ 5 nút thừa trên mọi thiết bị; nâng cấp `CollabLyricArea` tái sử dụng `BlockLineRow` (Be Vietnam Pro, tô vần inline, Scribble-Lock + nút `Xóa` dòng trên iPad) và gắn drawer + `IpadPencilPalette` + `BeatDock` ẩn/hiện cho Collab trên iPad.
- **File dự kiến chạm:** `src/components/beat/{WaveformToolbar,BeatDock}.tsx`, `src/components/editor/BlockLineRow.tsx`, `src/components/collab/{CollabLyricArea,CollabWorkspace}.tsx`, `src/App.tsx`, `docs/modules/{beat-engine,collab,ipad-studio}.md`, `docs/tasks/{CURRENT,BACKLOG}.md`
- **Tiêu chí xong:** `npm run check` xanh, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa backend API `/api/collab/*` hay thuật toán Beat Tracker.
