# CURRENT.md — Task đang làm

> Chỉ ghi **1 việc duy nhất** khi ở Lock-in Mode. Xong việc & merge vào `main` thì dọn trống file này.

- **Task:** Tự dừng beat khi bấm vào mốc giờ + tách & tối ưu UI `BlockCard`
- **Nhánh:** `fix/cue-seek-pause-and-block-ui`
- **Mục tiêu:** Bấm mốc giờ block/dòng sẽ tua đúng mốc và tự dừng để dễ chỉnh; gom header `BlockCard` thành 2 hàng gọn gàng (không rớt `↑ ↓ 🗑`), bỏ placeholder lặp lại trên dòng trống, tách `BlockCard.tsx` khỏi `LyricEditor.tsx`.
- **File dự kiến chạm:** `src/store/types.ts`, `src/store/slices/playbackCueSlice.ts`, `src/components/beat/useBeatPlayback.ts`, `src/components/editor/BlockCard.tsx`, `src/components/editor/LyricEditor.tsx`, `docs/modules/lyric-editor.md`
- **Tiêu chí xong:** `npm run check` xanh, cả `BlockCard.tsx` và `LyricEditor.tsx` đều `< 450` dòng, merge `main` + deploy Cloudflare Pages.
- **KHÔNG làm trong task này:** Không sửa DSP/beat tracker hay các file quá ngưỡng ngoài phạm vi `LyricEditor.tsx`.
