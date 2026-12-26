# Module: Collab Workspace

## Phạm vi
Không gian viết chung đồng bộ D1 với đầy đủ trải nghiệm Phòng Viết + BeatDock Waveform (tự tải beat từ R2 `/api/beats/:key` nếu đồng đội chưa cache), phân vai `@handle` theo block, nhận xét trích dẫn từng câu/block, kho beat chung, đẩy/kéo bản nháp giữa cá nhân và nhóm.

## File chính
- `src/components/collab/CollabWorkspace.tsx` — Container & API/state orchestration + gắn `BeatDock` qua `override`
- `src/components/collab/CollabProjectList.tsx` — Cột trái: danh sách project collab, tạo mới, đẩy bài cá nhân sang
- `src/components/collab/CollabLyricArea.tsx` — Giữa: trình soạn block/dòng, Rhyme Highlight, syllables, Multi-Take, phân vai `@handle`, trích dẫn vào chat
- `src/components/collab/CollabSideDrawer.tsx` — Cột phải: 3 tab `Trao đổi`, `Tìm Vần`, `Nhóm & Beat`
- `src/lib/collabApi.ts` — Client wrappers cho `/api/collab/*`
- `functions/api/collab/{projects,[id],[id]/members,[id]/comments,[id]/beats}.ts`
