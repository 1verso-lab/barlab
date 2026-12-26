# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Sửa lỗi mất chữ khi viết lời dài (auto-wrap textarea) & nâng cấp cơ chế đánh dấu vần inline
- **Nhánh:** `feat/editor-wrap-and-smart-rhyme-highlight`
- **Mục tiêu:** Đổi `<input>` thành `<textarea rows={1}>` tự xuống dòng theo CSS Grid kèm backdrop mirror tô màu vần trực tiếp trên chữ (không nhân đôi dòng); nâng cấp `analyzeSongRhymes` sang `rhymeHighlighter.ts` (lọc từ hư, cửa sổ gần nhau, bắt vần đôi, 10 màu xoay vòng, legend lọc nhóm vần).
- **File dự kiến chạm:** `src/lib/rhymeHighlighter.ts`, `src/lib/__tests__/rhymeHighlighter.test.ts`, `src/lib/rhymeEngine.ts`, `src/components/editor/{LyricEditor,BlockCard,BlockLineRow}.tsx`, `docs/modules/{rhyme-ai,lyric-editor}.md`, `docs/tasks/{CURRENT,BACKLOG}.md`
- **Tiêu chí xong:** `npm run check` xanh, `rhymeHighlighter.ts < 350`, `LyricEditor.tsx < 250`, `BlockCard.tsx <= 350`, `BlockLineRow.tsx <= 300`, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa DSP/beat engine hay tách `CollabLyricArea.tsx`.
