import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish' | 'suggest_tags';

interface AiEnv extends Env {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct-awq',
];

export const onRequestPost: PagesFunction<AiEnv> = async ({ request, env }) => {
  let body: { prompt?: string; mode?: AiMode; tone?: string };
  try {
    body = (await request.json()) as { prompt?: string; mode?: AiMode; tone?: string };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const prompt = (body.prompt ?? '').trim().slice(0, 600);
  const mode: AiMode =
    body.mode === 'polish'
      ? 'polish'
      : body.mode === 'suggest_tags'
        ? 'suggest_tags'
        : 'rhyme_pairs';
  const tone = (body.tone ?? 'đời thường, sắc gọn').slice(0, 80);

  if (!prompt) {
    return json({ error: 'Hãy nhập từ/cụm hoặc câu nháp trước.' }, { status: 400 });
  }

  const systemPrompt =
    'Bạn là biên tập viên lời rap & beat tiếng Việt khó tính, am hiểu vần điệu tiếng Việt (vần đơn, vần đôi, vần ba, vần thông) và các dòng beat (boombap, freestyle, trap, drill, lofi, jazz, r&b, soul, melodic). ' +
    'Trả lời cực ngắn, đúng trọng tâm, không giải thích dài dòng, không dùng từ vô nghĩa.';

  const userTaskMap: Record<AiMode, string> = {
    rhyme_pairs:
      `Cho từ/cụm: "${prompt}".\n` +
      'Liệt kê đúng 10 từ/cụm tiếng Việt CÓ NGHĨA (ưu tiên cụm 2–3 tiếng) gieo vần đẹp với cụm trên để viết rap (mỗi dòng 1 cụm). Không mở đầu hay kết luận.',
    polish:
      `Câu nháp gốc: "${prompt}".\n` +
      `Tone: ${tone}.\n` +
      'Trau chuốt lại thành 3 phương án gọn, giàu hình ảnh, giữ đúng ý gốc và gần bằng số âm tiết để dễ vào nhịp. Chỉ in 3 dòng đánh số 1, 2, 3.',
    suggest_tags:
      `Tên/mô tả beat: "${prompt}".\n` +
      'Đề xuất 3 đến 5 tag tiếng Anh ngắn gọn viết thường (cách nhau bằng dấu phẩy, không dấu #, ví dụ: boombap, freestyle, jazz, r&b, chill, dark, melodic, trap, drill, lofi, piano, guitar, soul, oldschool). Chỉ in danh sách tag, không giải thích.',
  };

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userTaskMap[mode] },
  ];

  // 1. Ưu tiên OpenRouter nếu đã cấu hình OPENROUTER_API_KEY (hỗ trợ cả free tier model tiếng Việt tốt hơn)
  if (env.OPENROUTER_API_KEY) {
    try {
      const model = env.OPENROUTER_MODEL || 'meta-llama/llama-3.3-70b-instruct:free';
      const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.OPENROUTER_API_KEY}`,
          'Content-Type': 'application/json',
          'HTTP-Referer': env.PUBLIC_APP_URL || 'https://barlab-1gn.pages.dev',
          'X-Title': 'BarLab',
        },
        body: JSON.stringify({
          model,
          messages,
          max_tokens: mode === 'suggest_tags' ? 80 : 280,
          temperature: mode === 'suggest_tags' ? 0.2 : 0.7,
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const text = (data.choices?.[0]?.message?.content ?? '').trim();
        if (text) {
          logEvent('info', 'ai.openrouter', { mode, model, length: text.length });
          return json({ ok: true, text, provider: 'openrouter', fallback: false });
        }
      } else {
        logEvent('warn', 'ai.openrouter_status', { status: res.status });
      }
    } catch (err) {
      logEvent('warn', 'ai.openrouter_error', { message: String(err) });
    }
  }

  // 2. Fallback sang Cloudflare Workers AI (thử lần lượt các model ID mới nhất)
  if (!env.AI) {
    return json({
      ok: false,
      fallback: true,
      message: 'Chưa gắn Workers AI hoặc OPENROUTER_API_KEY.',
    });
  }

  let lastErr = '';
  for (const model of WORKERS_AI_MODELS) {
    try {
      const result = (await env.AI.run(model as keyof AiModels, {
        messages,
        max_tokens: mode === 'suggest_tags' ? 80 : 280,
      })) as { response?: string };
      const text = (result?.response ?? '').trim();
      if (text) {
        logEvent('info', 'ai.workers_ai', { mode, model, length: text.length });
        return json({ ok: true, text, provider: model, fallback: false });
      }
    } catch (err) {
      lastErr = String(err);
      logEvent('warn', 'ai.workers_ai_retry', { model, message: lastErr });
    }
  }

  return json({
    ok: false,
    fallback: true,
    message: `Workers AI lỗi: ${lastErr.slice(0, 120) || 'không phản hồi'}. Có thể thêm OPENROUTER_API_KEY để ổn định hơn.`,
  });
};
