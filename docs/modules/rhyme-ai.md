# Module: Rhyme Engine & AI Composer

## Phạm vi
Tra cứu từ điển 39.070 từ tiếng Việt thực (`Viet11K` + `Viet39K`) + từ rap EN–VN (`public/data/vn-rhymes.json`), pre-index O(1) (`<1ms/lần tra`), phân tầng **6 dấu thanh + bỏ âm đệm + gom nguyên âm đôi**, bộ kiểm âm client `scorePhraseRhymeText`, router AI OpenRouter `:free` fallback Workers AI.

## File chính
- `src/lib/rhymeEngine.ts` — `extractVietnameseRime`, `scorePhraseRhyme`, `scorePhraseRhymeText`, `buildRhymeIndex`, `findRhymesIndexed`, `getSyllableHintsForAi` (re-export `analyzeSongRhymes` & `RHYME_PALETTE`)
- `src/lib/rhymeHighlighter.ts` — Tô màu vần thông minh (giữ nguyên ký tự gốc, lọc hư từ giữa câu, cửa sổ gần nhau, bắt vần đôi áp chót, 10 màu xoay vòng)
- `src/lib/__tests__/rhymeEngine.test.ts` — Unit test cho phân tích âm tiết, từ điển & chấm điểm vần
- `src/lib/__tests__/rhymeHighlighter.test.ts` — Unit test cho bảo toàn ký tự, lọc hư từ, vần đôi, cửa sổ khoảng cách & vần nội bộ
- `src/components/tools/RhymeFinder.tsx` — Giao diện tra vần & ngăn AI ghép vần đôi
- `src/components/tools/BrainstormPanel.tsx` — Prompt Roulette + Freestyle ưu tiên Metronome (`50–220 BPM`, `±5`, presets)
- `functions/api/ai.ts` — Router AI: OpenRouter `:free` (header `X-OpenRouter-Key`, tối đa 2 thử, timeout `4.5s`) → Workers AI

## Thứ tự tầng vần (`RhymeTier`)
1. `double_exact` — Vần đôi chuẩn
2. `double_slant` — Vần đôi mở rộng
3. `single_tone` — Đồng dấu (6 thanh)
4. `single_rime` — Vần đơn
5. `slant` — Vần thông
