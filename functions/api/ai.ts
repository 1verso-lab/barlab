import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { prompt?: string; mode?: AiMode; tone?: string };
  try {
    body = (await request.json()) as { prompt?: string; mode?: AiMode; tone?: string };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const prompt = (body.prompt ?? '').trim().slice(0, 600);
  const mode: AiMode = body.mode === 'polish' ? 'polish' : 'rhyme_pairs';
  const tone = (body.tone ?? 'đời thường, sắc gọn').slice(0, 80);

  if (!prompt) {
    return json({ error: 'Hãy nhập từ/cụm hoặc câu nháp trước.' }, { status: 400 });
  }

  if (!env.AI) {
    return json({
      ok: false,
      fallback: true,
      message: 'Workers AI chưa được bật.',
    });
  }

  const systemPrompt =
    'Bạn là biên tập viên lời rap tiếng Việt khó tính, am hiểu vần điệu tiếng Việt (vần đơn, vần đôi, vần ba, vần thông, thanh bằng/trắc) và văn phong đời thực. ' +
    'Tuyệt đối không viết sáo rỗng, không giải thích dài dòng, không dùng từ vô nghĩa.';

  const userTaskMap: Record<AiMode, string> = {
    rhyme_pairs:
      `Cho từ/cụm: "${prompt}".\n` +
      'Hãy liệt kê đúng 10 từ/cụm tiếng Việt CÓ NGHĨA (ưu tiên cụm 2–3 tiếng) gieo vần đẹp với cụm trên để viết rap (ghi ngắn gọn mỗi dòng 1 cụm, có thể kèm 1 dòng gợi ý chơi chữ đồng âm nếu thật sự đắt). Không mở đầu hay kết luận.',
    polish:
      `Câu nháp gốc: "${prompt}".\n` +
      `Tone mong muốn: ${tone}.\n` +
      'Hãy trau chuốt lại câu này thành 3 phương án gọn, giàu hình ảnh, giữ đúng ý gốc và giữ gần bằng số âm tiết để dễ vào nhịp. Chỉ in 3 dòng đánh số 1, 2, 3 — không bình luận thêm.',
  };

  try {
    const result = (await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userTaskMap[mode] },
      ],
      max_tokens: 280,
    })) as { response?: string };

    const text = (result?.response ?? '').trim();
    logEvent('info', 'ai.assist', { mode, length: text.length });
    return json({ ok: true, text, fallback: false });
  } catch (err) {
    logEvent('warn', 'ai.assist_error', { message: String(err) });
    return json({
      ok: false,
      fallback: true,
      message: 'Workers AI tạm thời chưa phản hồi.',
    });
  }
};
