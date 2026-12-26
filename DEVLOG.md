# BarLab — Development Log & Engineering Handoff

> Tài liệu ghi lại toàn bộ lịch sử phát triển, kiến trúc, quyết định kỹ thuật, hạ tầng Cloudflare và quy trình triển khai của **BarLab** (Rap Lyric & Brainstorm Studio) để tiếp nối mượt mà ở workspace / session Antigravity mới.

---

## 1. Thông tin Dự án & Hạ tầng Live

| Hạng mục | Giá trị |
| --- | --- |
| **Tên dự án** | **BarLab** — Rap Lyric & Brainstorm Studio (phong cách tối giản, warm retro jazz-lounge) |
| **GitHub Repo** | `https://github.com/1verso-lab/barlab` (nhánh `main`) |
| **Local Repo** | `C:\Users\admin\.gemini\antigravity\scratch\barlab` |
| **Cloudflare Pages URL** | `https://barlab-1gn.pages.dev` |
| **Cloudflare Account ID** | `53272ba3f4f951af3e23b67eed63cdc3` |
| **D1 Database (`DB`)** | `barlab-db` (`4c95b248-0219-46bc-81c6-048f16cd7394`) |
| **KV Namespace (`BARLAB_KV`)** | `1fb17880089b4a2f84c23e39196881e0` |
| **R2 Bucket (`BARLAB_R2`)** | `barlab-memos` (lưu voice memos + file beat tới 50MB) |
| **Workers AI (`AI`)** | Cloudflare Workers AI binding (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`, `@cf/meta/llama-3.1-8b-instruct-fast`) |
| **Migrations đã áp dụng remote** | `0001_init.sql`, `0002_invites_and_beats.sql`, `0003_collab_and_demos.sql` |

---

## 2. Kiến trúc & Bản đồ Mã nguồn

### Frontend (`src/`)
- **Typography & Theme:** `Fraunces` (display) + `Plus Jakarta Sans` (UI/lyrics) + `IBM Plex Mono` (metronome/bars/cues) trong `index.html` & `src/index.css`. Không dùng icon ngôi sao/đũa phép cliché; toàn bộ dropdown dùng portal `src/components/ui/CustomSelect.tsx` (0 thẻ `<select>` native).
- **State & Persistence (`src/store/useBarLabStore.ts`):** Zustand + localStorage persist + IndexedDB blob cache (`src/lib/storage.ts`) + đồng bộ D1/R2 (`src/lib/sync.ts`).
- **3 Chế độ làm việc chính (khóa hình học TopBar cố định bên trái để không giật layout):**
  1. **Kho Beat (`src/components/vault/`):** `BeatLibraryView.tsx`, `BeatPrepModal.tsx`, `BeatPickerModal.tsx` — nạp nhiều beat, phân tích trước BPM/section, auto-tagging (`src/lib/beatTagger.ts`), lọc theo tag, đồng bộ R2.
  2. **Phòng Viết (`src/components/editor/`, `src/components/beat/`, `src/components/tools/`):**
     - `LyricEditor.tsx`: Block CRUD (`Intro`, `Verse`, `Pre-Hook`, `Hook`, `Chorus`, `Bridge`, `Outro`), Multi-Take A/B/C, đếm âm tiết (`src/lib/syllableCounter.ts`), Rhyme Highlighter, Follow Playhead, chế độ **Karaoke / Teleprompter**, phím tắt `Tab / Shift+Tab / Arrow / Enter / Backspace / Alt+Enter (Tap-to-Cue)`.
     - `BeatDock.tsx`: Waveform HiDPI 2.400 đỉnh (max-peak pooling trong RAM), Lưới phách chuẩn `4/4 ↔ 3/4`, nút `Đặt B1`, Bộ đếm phách trực quan 60fps `1–2–3–4`, sửa BPM trực tiếp, Zoom phần + kéo ngang (drag-to-pan) + Mini Overview Scrollbar + `Theo phát`, Auto-Loop `4B / 8B` 60fps, lấy đà `-1B / -2B`, đổi tốc độ `0.75× / 0.85× / 1× / 1.1×` giữ nguyên tông, tiếng `CLICK` khóa trực tiếp theo `audio.currentTime`, cue pins thông minh kèm tooltip nổi & bấm để focus dòng.
     - `RhymeFinder.tsx`: Từ điển thực 39.070 từ tiếng Việt (`Viet11K` + `Viet39K`) + từ rap EN→VN (`public/data/vn-rhymes.json`), pre-index O(1) (`<1ms/lần tra`), phân tầng **6 dấu thanh + bỏ âm đệm + gom nguyên âm đôi** (`Vần đôi chuẩn → Vần đôi → Đồng dấu → Vần đơn → Vần thông`) + ngăn **AI Ghép Vần Đôi & Trau Chuốt Câu** (có bộ kiểm âm `scorePhraseRhymeText` lọc 100% từ lạc vần).
     - `BrainstormPanel.tsx`: Prompt Roulette + Freestyle ưu tiên Metronome (gõ thẳng BPM `50–220`, bước `±5`, preset `80/90/100/120/140`, lọc beat tag `#boombap/#freestyle/#jazz/#lofi`).
     - `VoiceMemoPanel.tsx`: Kho Demo cá nhân gắn Take A/B/C/Rough/Final + ghi chú + gắn block + sync R2.
  3. **Collab (`src/components/collab/CollabWorkspace.tsx`):** Không gian viết chung đồng bộ D1 với đầy đủ trải nghiệm Phòng Viết + **BeatDock Waveform** (tự kéo beat từ R2 `/api/beats/:key` nếu máy đồng đội chưa cache), phân vai `@handle` theo block, chat nhận xét trích dẫn từng câu/block, kho beat chung, đẩy/kéo bản nháp giữa cá nhân và nhóm.
- **Bảo mật & Cài đặt AI (`src/components/auth/`):**
  - `AuthGateScreen.tsx`: Khóa toàn bộ ứng dụng theo phong cách Lumiere — tài khoản đầu tiên làm `owner`, người sau phải có mã mời `BAR-XXXXXX`.
  - `AuthModal.tsx`: 3 tab `Tài khoản`, `Mã mời`, `Cài đặt AI` (gắn OpenRouter API Key lưu cục bộ qua header `X-OpenRouter-Key`, tự tải danh sách model `:free` live, chọn văn phong mặc định, nút test kết nối 1 chạm).

### Backend (`functions/api/`)
- `auth/{passcode,magic-link,me,logout,invites}.ts`: Đăng nhập nhẹ (Passcode / Magic Link), session cookie, quản lý mã mời.
- `sync.ts`, `health.ts`: Đồng bộ D1 (songs, punchlines, beats) và kiểm tra trạng thái bindings.
- `beats/[key].ts`, `memos/[key].ts`: Upload & stream audio lên R2 (giới hạn 50MB cho beat).
- `collab/{projects,[id],[id]/members,[id]/comments,[id]/beats}.ts`: Toàn bộ API phòng Collab.
- `ai.ts`: Router AI hỗ trợ OpenRouter `:free` (tối đa 2 lần thử nhanh với timeout `4.5s`, hỗ trợ model reasoning không cắt nội dung) → tự fallback tức thì sang Cloudflare Workers AI (`@cf/meta/llama-3.3-70b-instruct-fp8-fast`).

---

## 3. Nhật ký Phát triển (Chronological Changelog)

### Giai đoạn 1 — Khởi tạo & Triển khai Cloudflare (2026-12-24)
- `b5a259a` — Khởi tạo BarLab (Vite + React + TypeScript + Tailwind + Zustand + PWA + Cloudflare Pages Functions + D1/KV/R2/AI).
- `dafb79a` — Ngừng theo dõi `tsconfig.tsbuildinfo`.
- `fcc99e8` — Cấu hình bindings live trên Cloudflare Pages (`DB`, `BARLAB_KV`, `BARLAB_R2`, `AI`) và deploy bản đầu tiên lên `barlab-1gn.pages.dev`.

### Giai đoạn 2 — Xử lý Âm thanh, Kho Beat & Đại tu Flow (2026-12-24)
- `b9b4849` — Xây dựng `beatAnalyzer.ts` tự nhận diện BPM, phách đầu, tách đoạn (Intro/Verse/Hook/Bridge/Outro), vẽ Waveform HiDPI, mốc tua câu (`cueSec`) và tinh chỉnh vibe jazz đèn mờ.
- `586d838` — Xây dựng Kho Beat (`BeatLibraryView`) hỗ trợ kéo thả nhiều file, tự phân tích, sync R2 và bật `skipWaiting` cho PWA SW để tránh cache bản cũ.
- `de5923c` — Thay toàn bộ icon ngôi sao/đũa phép xấu, cho phép kéo thả trực tiếp ranh giới các phần beat và sửa tên/loại ngay trên waveform.
- `27c42a4` — Thêm **Beat Prep Studio** (`BeatPrepModal`) để chỉnh chuẩn preset beat trước khi đưa vào viết lời.
- `305b8e1` — Bổ sung `Chorus` thành loại Block & Section độc lập.
- `9dcf123` — Đại tu UX tổng thể: 3 tab topbar, `BeatPickerModal`, Follow Playhead, đồng bộ beat lên D1, và **cổng đăng nhập mời riêng kiểu Lumiere** (`AuthGateScreen` + mã mời `BAR-XXXXXX`).
- `ee85b7f` — Điều hướng nhanh giữa các câu xuyên block bằng `Tab / Shift+Tab / ArrowUp / ArrowDown`.
- `ae2af72` & `9cf30f4` — Thêm cụm tua tiến/lùi số giây tùy chỉnh tách riêng bên cạnh mốc đầu block.

### Giai đoạn 3 — Kho Vần 39K, Freestyle, Collab & UI Polish (2026-12-25)
- `b434db6` — Thay kho vần sinh giả bằng **39.070 từ tiếng Việt thật** từ `duyet/vietnamese-wordlist` (`Viet11K` + `Viet39K`) + từ rap EN–VN.
- `8cd04cb` — Cho phép xóa trống ô số giây bằng Backspace rồi gõ số mới không cần bôi đen.
- `c4618e0` & `ac8f155` — Chuyển Freestyle sang ưu tiên **Metronome** (kèm chế độ beat tag `#boombap/#freestyle/#jazz/#lofi`), xây hệ thống auto-tagging beat (`beatTagger.ts`), bỏ gợi ý viết hộ kém chất lượng để tập trung AI vào phụ vần & trau chuốt câu.
- `6694750` — Xây dựng **Collab Workspace** (phân vai, góp ý trích dẫn block/câu, kho beat chung, đẩy/kéo bài cá nhân) + nâng cấp **Kho Demo cá nhân** (Take A/B/C/Rough/Final).
- `0d1a40d` — Đại tu UI/Typography (`Fraunces` + `Plus Jakarta Sans` + `IBM Plex Mono`), thay toàn bộ `<select>` native bằng portal `CustomSelect`, thiết kế lại nút Tìm/Lưu nhanh & thẻ phòng thu.
- `8060f7f` — Đồng nhất trải nghiệm viết giữa Collab và Phòng Viết, khóa kích thước & tọa độ TopBar chống giật khi chuyển tab, thêm animation mượt và **pre-index O(1)** kho 39K vần (`<1ms/lần tra`, chống khựng khi gõ).

### Giai đoạn 4 — AI OpenRouter `:free` & Động cơ Vần Đôi 6 Thanh (2026-12-25)
- `f143763`, `c1c7208`, `d99e235`, `0db92b3` — Thêm tab **Cài đặt AI** gắn OpenRouter API Key trực tiếp trong app, đồng bộ danh sách model `:free` live, xử lý model reasoning (giữ token budget, lọc `<think>`), phát hiện lỗi privacy policy của OpenRouter và tự fallback sang Workers AI khi gặp `429`.
- `3f5aa66` — Cho nhập trực tiếp BPM trong Freestyle (`50–220`), đổi bước nhảy thành `±5` và thêm nút preset `80 / 90 / 100 / 120 / 140`.
- `e38e14a`, `d1158c8`, `f9bdf81`, `69f6826` — Nâng cấp `rhymeEngine.ts` lên **động cơ ngữ âm 6 thanh** (tách riêng `ngang/huyền/hỏi/ngã/sắc/nặng`, bỏ âm đệm `oai↔ai`, gom họ nguyên âm `iên/ên/êm`, xếp tầng **Vần đôi chuẩn → Vần đôi → Đồng dấu → Vần đơn → Vần thông**), kết hợp **AI Ghép Vần Đôi + bộ kiểm âm `scorePhraseRhymeText`** ở client và timeout `4.5s` để phản hồi nhanh (~1–2s).

### Giai đoạn 5 — Đại tu BeatDock DAW, Waveform Siêu Nét & Đồng bộ Nhịp (2026-12-25)
- `75d62e3` — Thêm Zoom phần, tooltip nổi cho cue pin (ẩn chấm xanh rác ở dòng trống khi zoom out), đổi tốc độ beat `0.75×–1.1×` giữ tông, Pre-roll `-1B/-2B`, Tap-to-Cue (`Alt+Enter`) và chế độ **Karaoke / Teleprompter** trong `LyricEditor.tsx`.
- `f6ce53d` — Gắn trọn bộ **BeatDock + Waveform** xuống dưới cùng không gian **Collab**, tự động tải beat từ R2 `/api/beats/:key` cho đồng đội.
- `abc55aa` — Chuyển engine playhead & A–B loop sang **`requestAnimationFrame` 60fps** siêu khít; thêm kéo ngang waveform khi zoom + **Mini Overview Scrollbar** + nút `Theo phát`; sửa lỗi Auto-Loop không neo bar và Karaoke không sáng khi block chưa có `startSec`.
- `768f180` — Nâng độ phân giải Waveform lên **2.400 đỉnh trong RAM** (hết vỡ ô vuông khi zoom), thay dấu Kick/Snare hay nhiễu trên beat Piano Ballad bằng **Lưới Phách chuẩn `1–2–3–4` + nút `Đặt B1`**, mở rộng Auto-Loop **`4B / 8B`**, khóa thanh Transport trên đúng 1 hàng (`h-7`, `whitespace-nowrap`).
- `fb0328d` — Thêm **Bộ đếm phách trực quan 60fps (`B1 · [1][2][3][4]`)** đồng bộ trực tiếp theo `currentTime - firstBeatSec` & `BPM`.
- `dd944dc` — Tự đọc BPM từ tên file beat (`(119 BPM)`...), cho sửa BPM trực tiếp trên Waveform, thêm nút chuyển nhịp **`4/4 ↔ 3/4`** (hỗ trợ ballad/jazz kiểu Laufey) và khóa tiếng **`CLICK`** trực tiếp theo từng phách của file audio đang phát.

---

## 4. Lưu ý Kỹ thuật Quan trọng cho Session Mới

1. **Cloudflare Pages `wrangler.jsonc`:** Tuyệt đối **không thêm** trường `"observability"` vào `wrangler.jsonc` (Wrangler sẽ báo lỗi validate đối với Pages project).
2. **Windows PowerShell 5.1:** Khi chạy lệnh terminal, dùng `;` và kiểm tra `$LASTEXITCODE`, không dùng `&&` hay `||`.
3. **Lệnh Build & Deploy chuẩn:**
   ```powershell
   npx tsc -p tsconfig.functions.json --noEmit
   npm run build
   npx wrangler pages deploy dist --project-name=barlab --branch=main --commit-dirty=false
   ```
4. **Hạn chế vật lý đã xác nhận:**
   - Tách Kick/Snare chính xác trên beat Piano Ballad/Jazz đã mix sẵn đòi hỏi model AI tách stem (Demucs/GPU); do đó BarLab ưu tiên **Waveform 2.400 đỉnh + Lưới Phách `4/4 ↔ 3/4` + `Đặt B1` + Bộ đếm phách 60fps**.
   - Model miễn phí OpenRouter `:free` hay dính `429` giờ cao điểm — `functions/api/ai.ts` đã giới hạn tối đa 2 lần thử (`4.5s` timeout) rồi fallback sang Workers AI ngay để tránh chậm.
5. **Quy ước UX & Thẩm mỹ của chủ dự án:**
   - Giao diện tiếng Việt tự nhiên, tối giản, ấm áp kiểu phòng thu jazz/retro.
   - Không dùng icon ngôi sao / đũa phép AI; không dùng `<select>` native của trình duyệt.
   - Mọi ô nhập số (BPM, số giây tiến/lùi) phải xóa trống bằng Backspace để gõ số mới được mà không cần bôi đen.
