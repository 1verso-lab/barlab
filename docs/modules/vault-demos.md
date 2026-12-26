# Module: Beat Vault & Voice Demos

## Phạm vi
Kho beat cá nhân (kéo thả nhiều file, auto-analyze BPM/sections, auto-tag `#boombap/#freestyle/#jazz/#lofi`, đồng bộ R2), BeatPrep Studio (chỉnh ranh giới section & preset trước khi viết), Kho Demo cá nhân (`Take A/B/C/Rough/Final`) lưu IndexedDB + sync R2.

## File chính
- `src/components/vault/BeatLibraryView.tsx` — Danh sách, upload, lọc tag, sync R2
- `src/components/vault/BeatPrepModal.tsx` — Modal shell, preview audio, transport/calibration bar, save/create song
- `src/components/vault/BeatPrepWaveform.tsx` — Canvas waveform, kéo ranh giới section, cắt tại playhead, dò lại
- `src/components/vault/BeatPrepSectionList.tsx` — `BeatPrepMetadata` (tên, producer, key, tag AI/presets) + `BeatPrepSectionList` (bảng section + ghi chú)
- `src/components/vault/BeatPickerModal.tsx` — Chọn beat gắn vào bài đang viết
- `src/components/vault/BeatVaultPanel.tsx` — Panel kho beat phụ
- `src/components/vault/QuickCaptureModal.tsx` — `Ctrl+K` lưu nhanh punchline / nhảy bài
- `src/components/tools/VoiceMemoPanel.tsx` — Ghi âm & quản lý Demo/Freestyle (`@ MM:SS`, phát kèm beat qua `requestPlayMemo`, nút tim `♥`, bộ lọc `Tất cả / Nền tảng`)
- `src/components/pocket/PocketMicView.tsx` — Điện thoại phát **WebRTC P2P Live Mic 100%** (raw audio, Wake Lock, silent audio keep-alive + `mediaSession`, **Tối màn hình OLED**)
- `src/components/pocket/PocketMicModal.tsx` — Modal QR ghép đôi Live ĐT trên PC (VU meter live + slider bù trễ Wi-Fi `0–250ms`)
- `src/components/pocket/usePocketMicSync.ts` — PC WebRTC receiver (hidden muted `<audio>` pull + `AnalyserNode` VU meter + cấp `remoteStream` cho `REC`)
- `src/lib/acousticSync.ts` — Phát tiếng bíp 2600Hz 40ms + dò Goertzel SNR (`detectSyncBeepOffsetSec`)
- `functions/api/pocket/{_types,session,signal,upload,audio}.ts` — KV signaling WebRTC + R2 backup endpoints
- `src/lib/beatTagger.ts` — Auto-tagging beat theo BPM/tên file
- `src/lib/storage.ts` — IndexedDB blob store (`idb-keyval`)
