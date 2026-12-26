# Module: Lyric Editor & Stage

## Phạm vi
Soạn lời theo block (`Intro`, `Verse`, `Pre-Hook`, `Hook`, `Chorus`, `Bridge`, `Outro`), Multi-Take `A/B/C` cho từng câu, đếm âm tiết VN/EN & ước lượng bar theo BPM, tô màu đa vần, Follow Playhead, chế độ **Karaoke / Teleprompter**, Zen / Stage Mode toàn màn hình.

## File chính
- `src/components/editor/LyricEditor.tsx` — Editor chính + Karaoke + shortcuts
- `src/components/tools/ScratchpadPanel.tsx` — Khung **Giấy nháp tự do (`Nháp`)** gắn theo từng bài (`song.scratchpad`), tự lưu + chèn mốc `@ Mốc` + đẩy nhanh `→ Chèn vào Verse` / `+ Punchline`
- `src/components/stage/ZenStageMode.tsx` — Stage mode chữ lớn, cuộn theo BPM
- `src/lib/syllableCounter.ts` — `stripAnnotations`, `tokenizeWords`, `countWordSyllables`, `countLineSyllables`, `estimateBars`
- `src/lib/__tests__/syllableCounter.test.ts` — Unit test nền

## Phím tắt & UX
- `Tab / Shift+Tab / ArrowUp / ArrowDown`: nhảy câu xuyên block.
- `Enter / Backspace`: tạo / gộp dòng.
- `Alt+Enter`: Tap-to-Cue (gắn `currentPlaybackSec` vào câu & nhảy xuống câu kế).
- Tô màu vần hiển thị lớp riêng để không làm lệch bộ gõ tiếng Việt IME.
