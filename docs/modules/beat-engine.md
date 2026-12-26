# Module: Beat Engine & BeatDock

## Phạm vi
Xử lý waveform HiDPI 2.400 đỉnh, lưới phách chuẩn `4/4 ↔ 3/4`, `Đặt B1`, bộ đếm phách trực quan 60fps, sửa BPM trực tiếp, tự đọc BPM từ tên file, Auto-Loop `4B / 8B`, Pre-roll `-1B/-2B`, speed `0.75×–1.1×` giữ tông, tiếng `CLICK` đồng bộ `audio.currentTime`, zoom/drag-pan/overview scrollbar, cue pins và chỉnh sửa section.

## File chính
- `src/components/beat/BeatDock.tsx` — Entrypoint container (export `BeatDock`, `BeatDockOverride`)
- `src/components/beat/beatConstants.ts` — `ALL_SECTION_TYPES`, `SECTION_COLORS`, `BeatDockOverride`, `LineCuePoint`, `ZoomWindow`
- `src/components/beat/useBeatPlayback.ts` — audio loading (IndexedDB + R2 fallback), rAF 60fps, A–B loop, audio-synced CLICK, auto-follow zoom, hotkeys
- `src/components/beat/WaveformCanvas.tsx` — canvas 2.400 peaks (max-peak pooling), beat grid `4/4–3/4`, section boundary drag, cue pins + tooltip, pan/wheel zoom
- `src/components/beat/OverviewScrollbar.tsx` — mini scrollbar khi zoom
- `src/components/beat/WaveformToolbar.tsx` — BPM input, `4/4 ↔ 3/4`, `÷2/×2`, `Đặt B1`, bộ đếm phách 60fps, `Zoom phần`, `Theo phát`, bar jump
- `src/components/beat/SectionEditorBar.tsx` — inline section editor & section pills row
- `src/components/beat/TransportBar.tsx` — thanh transport 1 hàng (`h-7`, `whitespace-nowrap`)
- `src/lib/audioEngine.ts` — Web Audio metronome & sound helpers
- `src/lib/beatAnalyzer.ts` — phân tích BPM, first beat, sections, waveform peaks

## Bất biến quan trọng
- **60fps hot path**: loop bounds, CLICK sync và auto-follow zoom giữ trong `ref` + `requestAnimationFrame`.
- **Lưới phách > Kick/Snare DSP**: xem [ADR-001](../decisions/ADR-001-beatgrid-over-stem-dsp.md).
- `BeatDockOverride` cho phép `CollabWorkspace` gắn BeatDock mà không đè lên song đang mở ở Phòng Viết.
