# Module: Beat Engine & BeatDock

## Phạm vi
Xử lý waveform HiDPI 2.400 đỉnh, lưới phách chuẩn `4/4 ↔ 3/4`, **Gõ nhịp tay (`Tap Grid`)** khóa cả BPM & Phách 1 (`B1`), tách câu chuẩn lưới **`1B/câu ↔ 2B/câu`** (giữ nguyên lời đã viết), bộ đếm phách trực quan 60fps, Loop theo số câu **`2c / 4c / 8c`** kèm **2 thanh kéo giới hạn trái/phải** trên waveform + nút mở rộng **`←1B / 1B→`**, Pre-roll `-1B/-2B`, speed `0.75×–1.1×`, tiếng `CLICK` đồng bộ `audio.currentTime`, và **Freestyle `REC` thời gian thực** kèm beat + phát lại đồng bộ + dải kí hiệu & tim (`♥`) trên waveform.

## File chính
- `src/components/beat/BeatDock.tsx` — Entrypoint container (export `BeatDock`, `BeatDockOverride`)
- `src/components/beat/beatConstants.ts` — `ALL_SECTION_TYPES`, `SECTION_COLORS`, `BeatDockOverride`, `LineCuePoint`, `ZoomWindow`
- `src/components/beat/useBeatPlayback.ts` — audio loading (IndexedDB + R2 fallback), rAF 60fps, A–B loop, audio-synced CLICK, auto-follow zoom, hotkeys
- `src/components/beat/useFreestyleRecorder.ts` — `REC` tức thì cùng beat (dùng chung Mic ĐT nếu đang kết nối), tự cập nhật mốc `beatStartSec` & `trimOffsetSec` khi tua beat lúc đang thu (bỏ qua vòng lặp A–B tự động), phát lại đồng bộ Beat+Voice (đợi `seeked` kèm fallback 350ms, ducking `0.6` / `Chỉ voice`)
- `src/components/beat/WaveformCanvas.tsx` — canvas 2.400 peaks, beat grid, section boundary drag, **kéo mép loop trái/phải**, **dải freestyle + tooltip `♥`**, cue pins, pan/wheel zoom (trên `ipadMode`: cao `112px`, Pointer Events `touch-none`, vùng chạm rộng + nút `Zoom − / + / Toàn bài`)
- `src/components/beat/OverviewScrollbar.tsx` — mini scrollbar khi zoom
- `src/components/beat/WaveformToolbar.tsx` — BPM input (**0.1 BPM**), `4/4 ↔ 3/4`, `÷2/×2`, **`Khóa lưới`**, `1B/câu ↔ 2B/câu`, `Tạo Block theo Beat`, `Lưới phách`, `Đặt B1`, **bộ đếm phách LED phóng to (`w-6`/`w-7`)** trên đầu waveform, `Theo phát` (đã bỏ `Gõ nhịp`, `Phân tích`, `+Phần`, `Zoom phần`, `-4B/+4B`)
- `src/components/beat/SectionEditorBar.tsx` — inline section editor & section pills row
- `src/components/beat/TransportBar.tsx` — thanh transport 1 hàng desktop (`2c/4c/8c`, `←1B/1B→`, `A/B`, nút **`↺` về đầu loop**, `Mic ĐT`, `REC` 1 chạm); trên iPad `BeatDock` dùng `src/components/ipad/IpadTransportBar.tsx` 1 hàng + menu `⋯` + nút ẩn/hiện toàn bộ thanh beat
- `src/lib/spectralBeatTracker.ts` — DAW-grade **Spectral Flux (256-pt Radix-2 FFT)** + **IOI/Autocorrelation** + **RANSAC/Weighted-OLS `0.01 BPM`** (chống trôi trên cả piano ngân dây lẫn beat trống, khóa B1 theo `bassChordFlux`)
- `src/lib/__tests__/spectralBeatTracker.test.ts` — unit test trên tín hiệu PCM piano giả lập `118.42 BPM`, `59.50 BPM`, `96.00 BPM 3/4`
- `src/lib/rhythmGrid.ts` — `computeEnvelopeOnsets`, `refineBpmAndDownbeat`, `autoAlignGridFromPeaks` (fallback), `computeTapGrid` (OLS), `buildGridBlocksFromSections` (neo sát đầu phần, giữ lời cũ)
- `src/lib/__tests__/rhythmGrid.test.ts` — unit test cho khóa lưới 118.4 / 59.5 BPM, OLS Tap Grid, chia câu 4/4, 3/4, 1B/2B & neo đầu section
- `src/lib/lineCadence.ts` — `detectBlockCadence`, `extrapolateBlockLines`, `predictNextLineCue` (tự nối mốc câu theo chu kỳ người dùng gõ)
- `src/lib/__tests__/lineCadence.test.ts` — unit test cho phát hiện chu kỳ, phóng chiếu bảo toàn lời & dự đoán mốc dòng mới
- `src/lib/audioEngine.ts` — Web Audio metronome & `VoiceRecorder`
- `src/lib/beatAnalyzer.ts` — phân tích envelope 10ms (100Hz), refined BPM + B1, sections, waveform peaks

## Bất biến quan trọng
- **60fps hot path**: loop bounds, CLICK sync và auto-follow zoom giữ trong `ref` + `requestAnimationFrame`.
- **Lưới phách > Kick/Snare DSP**: xem [ADR-001](../decisions/ADR-001-beatgrid-over-stem-dsp.md).
- `BeatDockOverride` cho phép `CollabWorkspace` gắn BeatDock mà không đè lên song đang mở ở Phòng Viết.
