# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Gỡ Sổ Bút web lag, sửa cử chỉ iPad, bổ sung mở thanh trái & khóa Scribble từng câu
- **Nhánh:** `fix/ipad-scribble-lock-and-gestures`
- **Mục tiêu:** Xóa `PencilInkPad` + `inkCanvasHelpers` (ghi `ADR-003`); sửa `useIpadMultiTouch` và `IpadPencilPalette` (non-passive `touchstart`/`touchmove` + nút mở thanh trái `Bài hát`); trên `ipadMode` chỉ render 1 `<textarea>` đang active trong ô Scribble rộng rãi để viết Apple Pencil không nhảy sang câu dưới.
- **File dự kiến chạm:** `src/lib/storage.ts`, `src/components/ipad/{useIpadMultiTouch.ts,IpadPencilPalette.tsx}`, `src/components/editor/{BlockCard,BlockLineRow}.tsx`, `src/App.tsx`, `docs/decisions/ADR-003-ipad-scribble-over-web-ink.md`, `docs/modules/{ipad-studio,lyric-editor}.md`, `docs/INDEX.md`, `docs/tasks/CURRENT.md`
- **Tiêu chí xong:** `npm run check` xanh, `BlockLineRow.tsx <= 350`, `IpadPencilPalette.tsx <= 330`, `App.tsx <= 360`, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa DSP/beat engine hay giao diện PC/Mac/iPhone/Android.
