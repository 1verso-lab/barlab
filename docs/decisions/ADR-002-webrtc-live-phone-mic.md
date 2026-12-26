# ADR-002: Dùng WebRTC P2P Live Phone Mic + OLED Blackout Lock thay vì thu offline + bíp đồng bộ

- **Trạng thái:** Đã chốt (2026-12-26)
- **Bối cảnh:**
  1. Phương án đầu (thu offline trên điện thoại → phát tiếng bíp `2600Hz` để căn khớp → upload lên R2 → tải về PC) tạo độ trễ quy trình và phức tạp khi ghép lại với beat chạy trên loa PC.
  2. Trên điện thoại Samsung (One UI / Android 13+), bấm nút nguồn khóa cứng màn hình làm trình duyệt bị ngắt micro dù đã chọn pin *Không hạn chế*.
- **Quyết định:**
  1. Chuyển sang **WebRTC P2P Live Mic 100%** qua KV signaling (`functions/api/pocket/{_types,session,signal}.ts`) và bus dùng chung `src/lib/livePhoneMic.ts` (audio thô, nối qua `AudioContext.createMediaStreamDestination()` để `MediaRecorder` của PC ghi ổn định vào nút `REC`).
  2. Dùng **Fullscreen `#000000` OLED Blackout Mode** (yêu cầu chạm nhanh **5 lần trong 1.8s** để mở khóa) kết hợp `Wake Lock` + silent WAV keep-alive + `mediaSession` để giữ Chrome chạy nền và tắt điểm ảnh tránh bấm nhầm.
- **Dọn dẹp kèm theo:**
  - Xóa code chết của hướng cũ: `src/lib/acousticSync.ts`, `src/lib/__tests__/acousticSync.test.ts`, `functions/api/pocket/upload.ts`, `functions/api/pocket/audio.ts`.
