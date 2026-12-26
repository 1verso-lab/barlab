# Module: Rhyme Engine & AI Composer

## Phạm vi
Tra cứu từ điển 39.070 từ tiếng Việt thực (`Viet11K` + `Viet39K`) + từ rap EN–VN (`public/data/vn-rhymes.json`), pre-index O(1) (`<1ms/lần tra`), phân tầng **6 dấu thanh + bỏ âm đệm + gom nguyên âm đôi**, bộ kiểm âm client `scorePhraseRhymeText`, router AI OpenRouter `:free` fallback Workers AI.

## File chính
- `src/lib/rhymeEngine.ts` — `extractVietnameseRime`, `scorePhraseRhyme`, `scorePhraseRhymeText`, `buildRhymeIndex`, `findRhymesIndexed`, `getSyllableHintsForAi`, `analyzeSongRhymes`
- `src/lib/__tests__/rhymeEngine.test.ts` — Unit test nền
- `src/components/tools/RhymeFinder.tsx` — Giao diện tra vần & ngăn AI ghép vần đôi
- `src/components/tools/BrainstormPanel.tsx` — Prompt Roulette + Freestyle ưu tiên Metronome (`50–220 BPM`, `±5`, presets)
- `functions/api/ai.ts` — Router AI: OpenRouter `:free` (header `X-OpenRouter-Key`, tối đa 2 thử, timeout `4.5s`) → Workers AI

## Thứ tự tầng vần (`RhymeTier`)
1. `double_exact` — Vần đôi chuẩn
2. `double_slant` — Vần đôi mở rộng
3. `single_tone` — Đồng dấu (6 thanh)
4. `single_rime` — Vần đơn
5. `slant` — Vần thông
