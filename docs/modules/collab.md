# Module: Collab Workspace

## Phạm vi
Không gian viết chung đồng bộ D1 với đầy đủ trải nghiệm Phòng Viết + BeatDock Waveform (tự tải beat từ R2 `/api/beats/:key` nếu đồng đội chưa cache), phân vai `@handle` theo block, nhận xét trích dẫn từng câu/block, kho beat chung, đẩy/kéo bản nháp giữa cá nhân và nhóm.

## File chính
- `src/components/collab/CollabWorkspace.tsx` — Container & API/state orchestration + gắn `BeatDock` qua `override` + đồng bộ **switch `Viết Verse ↔ Giấy nháp` full-width** (lưu nháp theo project vào `localStorage`), **drawer trái/phải, BeatDock ẩn/hiện & `IpadPencilPalette`** trên cả PC/iPad
- `src/components/collab/CollabProjectList.tsx` — Cột trái (hỗ trợ `inDrawer` trên iPad & khi mở Giấy nháp): danh sách project collab, tạo mới, đẩy bài cá nhân sang
- `src/components/collab/CollabLyricArea.tsx` — Giữa: dùng chung **`WorkspaceSubBar`** (tên project, nút toggle trái/phải, `Tải lại` / `Về cá nhân` / `Lưu chung`) và **`ScratchpadPanel`** (full-width + nút `↵ Xuống dòng`); tái sử dụng **`BlockLineRow`** (font `Be Vietnam Pro`, tô vần inline + lọc nhóm vần, Scribble-Lock + nút `Xóa` dòng & thanh nhảy nhanh Section trên iPad), phân vai `@handle`, trích dẫn vào chat
- `src/components/collab/CollabSideDrawer.tsx` — Cột phải (hỗ trợ `inDrawer` trên iPad): 3 tab `Trao đổi`, `Tìm Vần`, `Nhóm & Beat`
- `src/lib/collabApi.ts` — Client wrappers cho `/api/collab/*`
- `functions/api/collab/{projects,[id],[id]/members,[id]/comments,[id]/beats}.ts`
