# BACKLOG.md — Ý tưởng & Nợ kỹ thuật

## Features (Sắp tới)
- *(tùy chọn)* Thêm lối tắt tab `Nháp` lên thanh điều hướng dưới cùng trên giao diện mobile.

## Tech Debt (Ghi lại khi phát hiện ngoài scope task hiện tại)
- Các file vượt ngưỡng 450 dòng cần tách trước khi thêm feature mới vào đúng miền đó:
  - `src/components/beat/BeatDock.tsx` (825 dòng)
  - `src/lib/rhymeEngine.ts` (715 dòng)
  - `src/components/beat/WaveformCanvas.tsx` (684 dòng)
  - `src/components/collab/CollabWorkspace.tsx` (552 dòng)
  - `src/components/auth/AuthModal.tsx` (532 dòng)
  - `src/lib/beatAnalyzer.ts` (493 dòng)
  - `src/components/vault/BeatLibraryView.tsx` (476 dòng)
  - `src/components/pocket/PocketMicView.tsx` (475 dòng)
  - `src/components/tools/RhymeFinder.tsx` (466 dòng)
  - `src/components/collab/CollabLyricArea.tsx` (457 dòng)
  - `src/lib/spectralBeatTracker.ts` (450 dòng)
