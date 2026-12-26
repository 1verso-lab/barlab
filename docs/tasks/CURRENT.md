# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Giao diện đặc biệt chỉ dành cho iPad tối ưu cho Apple Pencil (viết lời Scribble, Sổ tay bút viết Palm Rejection, bảng cử chỉ & phím tắt nổi)
- **Nhánh:** `feat/ipad-apple-pencil-studio`
- **Mục tiêu:** Tự nhận diện nghiêm ngặt chỉ iPad (hoặc `?ipad=1` để thử nghiệm); thêm Sổ tay viết tay Apple Pencil (`PencilInkPad`), bảng cử chỉ nổi kéo thả + đổi tay Trái/Phải (`IpadPencilPalette`), cử chỉ đa chạm 2/3 ngón, và chế độ Scribble rộng rãi + vuốt chấm mốc/take trên từng dòng lời — không ảnh hưởng PC/Mac/iPhone/Android.
- **File dự kiến chạm:** `src/lib/ipadDetect.ts`, `src/lib/__tests__/ipadDetect.test.ts`, `src/lib/storage.ts`, `src/components/ipad/{useIpadMultiTouch.ts,PencilInkPad.tsx,IpadPencilPalette.tsx}`, `src/components/editor/{LyricEditor,BlockCard,BlockLineRow}.tsx`, `src/index.css`, `src/App.tsx`, `docs/modules/{ipad-studio,lyric-editor}.md`, `docs/INDEX.md`, `docs/tasks/CURRENT.md`
- **Tiêu chí xong:** `npm run check` xanh, các file mới đều `<= 340` dòng, `App.tsx <= 360` dòng, merge `main`, dọn trống `CURRENT.md`, push & deploy.
- **KHÔNG làm trong task này:** Không sửa backend/schema, không thay đổi trải nghiệm trên desktop/mobile thường.
