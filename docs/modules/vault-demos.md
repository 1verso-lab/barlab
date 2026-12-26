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
- `src/lib/beatTagger.ts` — Auto-tagging beat theo BPM/tên file
- `src/lib/storage.ts` — IndexedDB blob store (`idb-keyval`)
