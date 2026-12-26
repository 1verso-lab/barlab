# Module: Beat Engine & BeatDock

## Phạm vi
Xử lý waveform HiDPI 2.400 đỉnh, lưới phách chuẩn `4/4 ↔ 3/4`, `Đặt B1`, bộ đếm phách trực quan 60fps, sửa BPM trực tiếp, tự đọc BPM từ tên file, Auto-Loop `4B / 8B`, Pre-roll `-1B/-2B`, speed `0.75×–1.1×` giữ tông, tiếng `CLICK` đồng bộ `audio.currentTime`, zoom/drag-pan/overview scrollbar, cue pins và chỉnh sửa section.

## File chính
- `src/components/beat/BeatDock.tsx` — Entrypoint (export `BeatDock`, `BeatDockOverride`)
- `src/components/beat/beatConstants.ts` — màu section, loại section, format thời gian (sau Phase 1b)
- `src/components/beat/useBeatPlayback.ts` — audio loading (IndexedDB/R2), rAF 60fps, A–B loop, CLICK (sau Phase 1b)
- `src/components/beat/WaveformCanvas.tsx` — canvas 2.400 peaks, beat grid, section drag, cue pins (sau Phase 1b)
- `src/components/beat/OverviewScrollbar.tsx` — mini scrollbar khi zoom (sau Phase 1b)
- `src/components/beat/TransportBar.tsx` — thanh transport 1 hàng (`h-7`, `whitespace-nowrap`) (sau Phase 1b)
- `src/lib/audioEngine.ts` — Web Audio metronome & sound helpers
- `src/lib/beatAnalyzer.ts` — phân tích BPM, first beat, sections, waveform peaks

## Bất biến quan trọng
- **60fps hot path**: Không đưa playhead/loop/LED frame ticks vào React state tổng; ưu tiên ref + DOM update hoặc callback tách biệt để tránh re-render toàn panel.
- **Lưới phách > Kick/Snare DSP**: xem [ADR-001](../decisions/ADR-001-beatgrid-over-stem-dsp.md).
- `BeatDockOverride` cho phép `CollabWorkspace` gắn BeatDock mà không đè lên song đang mở ở Phòng Viết.
