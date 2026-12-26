# Module: Lyric Editor & Stage

## Phạm vi
Soạn lời theo block (`Intro`, `Verse`, `Pre-Hook`, `Hook`, `Chorus`, `Bridge`, `Outro`), Multi-Take `A/B/C` cho từng câu, đếm âm tiết VN/EN & ước lượng bar theo BPM, tô màu đa vần, Follow Playhead, chế độ **Karaoke / Teleprompter**, Zen / Stage Mode toàn màn hình.

## File chính
- `src/components/editor/LyricEditor.tsx` — Shell danh sách block, mood/stats, Karaoke toggle, điều hướng bàn phím xuyên block
- `src/components/editor/BlockCard.tsx` — Card từng block với header 2 hàng gọn gàng, bấm mốc giờ để tua & tự dừng (`pause`), `Nối +Xs`, legend vần bấm để lọc nhóm
- `src/components/editor/BlockLineRow.tsx` — Hàng từng câu dùng font **`Be Vietnam Pro`** (`.font-lyric`), CSS Grid `<textarea rows={1}>` tự xuống dòng kèm backdrop mirror tô màu vần inline trực tiếp trên chữ (an toàn IME tiếng Việt); khi `ipadMode` chạy chế độ **Scribble-Lock** (chỉ 1 dòng active là `<textarea>` khung `92px+`, dòng khác là `<div>` tĩnh chống nhảy câu)
- `src/components/tools/ScratchpadPanel.tsx` — Khung **Giấy nháp tự do (`Nháp`)** gắn theo từng bài (`song.scratchpad`), tự lưu + chèn mốc `@ Mốc` + đẩy nhanh `→ Chèn vào Verse` / `+ Punchline`
- `src/components/stage/ZenStageMode.tsx` — Stage mode chữ lớn, cuộn theo BPM
- `src/lib/syllableCounter.ts` — `stripAnnotations`, `tokenizeWords`, `countWordSyllables`, `countLineSyllables`, `estimateBars`
- `src/lib/__tests__/syllableCounter.test.ts` — Unit test nền

## Phím tắt & UX
- Bấm mốc giờ block hoặc câu (`00:32`, `00:34`, ...): tua đúng mốc và **tự tạm dừng** để chỉnh sửa; chuột phải xóa mốc, bấm hồng tâm để ghi đè mốc.
- `Tab / Shift+Tab / ArrowUp / ArrowDown`: nhảy câu xuyên block.
- `Enter / Backspace`: tạo / gộp dòng.
- `Alt+Enter`: Tap-to-Cue (gắn `currentPlaybackSec` vào câu & nhảy xuống câu kế).
- Tô màu vần hiển thị lớp riêng để không làm lệch bộ gõ tiếng Việt IME.
