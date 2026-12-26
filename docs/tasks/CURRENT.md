# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Dọn gọn quy trình, xóa code chết Pocket Mic cũ, tách `lineCadence.ts` & đồng bộ docs
- **Nhánh:** `chore/workflow-cleanup`
- **Mục tiêu:** Đưa repo về sát quy tắc `AGENTS.md`: xóa file thử nghiệm cũ (`acousticSync`, `pocket/upload|audio`), tách helper cadence ra khỏi `rhythmGrid.ts` (`< 450` dòng), ghi `ADR-002`, đồng bộ `INDEX.md`, `vault-demos.md`, `beat-engine.md` và cập nhật `BACKLOG.md`.
- **File dự kiến chạm:** `src/lib/lineCadence.ts`, `src/lib/__tests__/lineCadence.test.ts`, `src/lib/rhythmGrid.ts`, `src/lib/__tests__/rhythmGrid.test.ts`, `src/store/slices/{playbackCueSlice,songSlice}.ts`, `src/components/editor/BlockCard.tsx`, `docs/decisions/ADR-002-webrtc-live-phone-mic.md`, `docs/INDEX.md`, `docs/modules/{vault-demos,beat-engine}.md`, `docs/tasks/{CURRENT,BACKLOG}.md`
- **Tiêu chí xong:** `npm run check` xanh, `rhythmGrid.ts < 450` dòng, `lineCadence.ts < 250` dòng, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa tính năng hay tách các file lớn khác đang nằm trong `BACKLOG.md`.
