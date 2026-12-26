# ADR-001: Dùng Lưới Phách 4/4 & 3/4 + Đặt B1 thay vì tách Kick/Snare DSP trên trình duyệt

- **Trạng thái:** Đã chốt (2026-12-25)
- **Bối cảnh:** Beat rap/piano ballad/jazz đã mix sẵn (ví dụ 3/4 kiểu Laufey) khiến thuật toán onset/bandpass Kick/Snare thuần client dễ bắt nhiễu hoặc lệch nhịp.
- **Quyết định:**
  1. Ưu tiên **Waveform HiDPI 2.400 đỉnh + Lưới phách chuẩn `4/4 ↔ 3/4` + nút `Đặt B1` + Bộ đếm phách 60fps** + tiếng `CLICK` khóa trực tiếp theo `audio.currentTime`.
  2. Không tiếp tục cố tách stem/Kick/Snare thuần DSP trên browser (muốn chính xác cần GPU AI như Demucs).
- **Quyết định kèm theo — AI Router:**
  - Model OpenRouter `:free` thường gặp `429` giờ cao điểm; `functions/api/ai.ts` giới hạn tối đa **2 lần thử nhanh (`4.5s` timeout)** rồi fallback sang Cloudflare Workers AI ngay để giữ trải nghiệm ~1–2s.
