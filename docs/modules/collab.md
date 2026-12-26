# Module: Collab Workspace

## Phạm vi
Không gian viết chung đồng bộ D1 với đầy đủ trải nghiệm Phòng Viết + BeatDock Waveform (tự tải beat từ R2 `/api/beats/:key` nếu đồng đội chưa cache), phân vai `@handle` theo block, nhận xét trích dẫn từng câu/block, kho beat chung, đẩy/kéo bản nháp giữa cá nhân và nhóm.

## File chính
- `src/components/collab/CollabWorkspace.tsx` — Container & state/API orchestration
- `src/lib/collabApi.ts` — Client wrappers cho `/api/collab/*`
- `functions/api/collab/projects.ts` — Danh sách & tạo project collab
- `functions/api/collab/[id].ts` — Chi tiết / lưu project collab
- `functions/api/collab/[id]/members.ts` — Quản lý thành viên & vai trò
- `functions/api/collab/[id]/comments.ts` — Nhận xét trích dẫn block/câu
- `functions/api/collab/[id]/beats.ts` — Kho beat chia sẻ trong phòng
