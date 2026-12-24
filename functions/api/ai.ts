import { json, logEvent, type Env } from './_shared';

type AiMode = 'next_line' | 'wordplay' | 'rewrite' | 'rhyme_pairs';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  let body: { prompt?: string; mode?: AiMode; tone?: string };
  try {
    body = (await request.json()) as { prompt?: string; mode?: AiMode; tone?: string };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const prompt = (body.prompt ?? '').trim().slice(0, 600);
  const mode: AiMode = body.mode ?? 'next_line';
  const tone = (body.tone ?? 'đời thường, sâu lắng').slice(0, 80);

  if (!prompt) {
    return json({ error: 'Hãy nhập câu hoặc ý tưởng trước khi gọi gợi ý.' }, { status: 400 });
  }

  if (!env.AI) {
    return json({
      ok: false,
      fallback: true,
      message: 'Workers AI chưa được bật — chuyển sang chế độ gợi ý local.',
    });
  }

  const systemPrompt =
    'Bạn là trợ lý viết lời rap tiếng Việt (có thể chêm tiếng Anh tự nhiên khi hợp flow). ' +
    'Trả lời ngắn gọn, đúng chất nhạc, ưu tiên đa vần và hình ảnh đời thực. Không giải thích dài dòng.';

  const userTaskMap: Record<AiMode, string> = {
    next_line: `Gợi ý 4 câu nối tiếp hợp vần và nhịp cho đoạn sau (tone: ${tone}):\n"${prompt}"`,
    wordplay: `Gợi ý 4 ý chơi chữ (wordplay / ẩn dụ / punchline) xoay quanh cụm từ/ý sau (tone: ${tone}):\n"${prompt}"`,
    rewrite: `Viết lại câu sau theo 4 cách khác nhau (tone: ${tone}), giữ ý chính nhưng bắt nhịp hơn:\n"${prompt}"`,
    rhyme_pairs: `Đề xuất 8 cặp đa vần tiếng Việt (2–3 tiếng) hợp vibe cho ý sau:\n"${prompt}"`,
  };

  try {
    const result = (await env.AI.run('@cf/meta/llama-3.1-8b-instruct', {
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userTaskMap[mode] },
      ],
      max_tokens: 320,
    })) as { response?: string };

    const text = (result?.response ?? '').trim();
    logEvent('info', 'ai.assist', { mode, length: text.length });
    return json({ ok: true, text, fallback: false });
  } catch (err) {
    logEvent('warn', 'ai.assist_error', { message: String(err) });
    return json({
      ok: false,
      fallback: true,
      message: 'Workers AI tạm thời chưa phản hồi — dùng gợi ý local.',
    });
  }
};
