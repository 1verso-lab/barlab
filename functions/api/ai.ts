import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish' | 'suggest_tags' | 'test';

interface AiEnv extends Env {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

// Danh sách các model free tier trên OpenRouter mạnh nhất về tiếng Việt, câu chữ & sáng tạo
const OPENROUTER_FREE_LITERARY_MODELS = [
  'deepseek/deepseek-chat-v3-0324:free',
  'qwen/qwen3-235b-a22b:free',
  'google/gemma-3-27b-it:free',
  'meta-llama/llama-3.3-70b-instruct:free',
  'mistralai/mistral-small-3.1-24b-instruct:free',
];

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct-awq',
];

export const onRequestPost: PagesFunction<AiEnv> = async ({ request, env }) => {
  let body: { prompt?: string; mode?: AiMode; tone?: string; model?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const mode: AiMode =
    body.mode === 'polish'
      ? 'polish'
      : body.mode === 'suggest_tags'
        ? 'suggest_tags'
        : body.mode === 'test'
          ? 'test'
          : 'rhyme_pairs';

  const prompt =
    mode === 'test'
      ? 'đêm đèn vàng'
      : (body.prompt ?? '').trim().slice(0, 800);
  const tone = (body.tone ?? 'đời thường, sắc gọn').slice(0, 100);
  const requestedModel = (body.model ?? 'auto').trim().slice(0, 120);

  if (!prompt) {
    return json({ error: 'Hãy nhập từ/cụm hoặc câu nháp trước.' }, { status: 400 });
  }

  const systemPrompt =
    'Bạn là biên tập viên lời rap & ngôn ngữ tiếng Việt đẳng cấp, tinh tế về hình ảnh, nhạc tính, thanh điệu (bằng/trắc), đa vần (vần đôi, vần ba, vần thông) và chơi chữ đời thực. ' +
    'Tuyệt đối không viết sáo rỗng, không giải thích dài dòng, không dùng từ vô nghĩa, không lặp lại chữ cuối đơn điệu.';

  const userTaskMap: Record<AiMode, string> = {
    rhyme_pairs:
      `Cho từ/cụm: "${prompt}".\n` +
      'Liệt kê đúng 10 từ/cụm tiếng Việt CÓ NGHĨA (ưu tiên cụm 2–3 tiếng) gieo vần đẹp với cụm trên để viết rap (khác từ cuối, không lặp lại từ gốc, mỗi dòng 1 cụm). Không mở đầu hay kết luận.',
    polish:
      `Câu nháp gốc: "${prompt}".\n` +
      `Tone mong muốn: ${tone}.\n` +
      'Hãy trau chuốt thành 3 phương án giàu hình ảnh, sắc bén, có nhạc tính, giữ đúng ý gốc và giữ xấp xỉ số âm tiết để vào nhịp mượt. Chỉ in 3 dòng đánh số 1, 2, 3.',
    suggest_tags:
      `Tên/mô tả beat: "${prompt}".\n` +
      'Đề xuất 3 đến 5 tag tiếng Anh ngắn gọn viết thường (cách nhau bằng dấu phẩy, không dấu #, vd: boombap, freestyle, jazz, r&b, chill, dark, melodic, trap, drill, lofi, piano, guitar, soul, oldschool). Chỉ in danh sách tag.',
    test:
      'Viết đúng 1 câu rap tiếng Việt 8 tiếng lấy cảm hứng từ "đêm đèn vàng", giàu hình ảnh. Không thêm lời giải thích.',
  };

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userTaskMap[mode] },
  ];

  // Key ưu tiên từ header người dùng cấu hình trong app, sau đó đến env trên Cloudflare
  const userKey = (request.headers.get('X-OpenRouter-Key') || '').trim();
  const openRouterKey = userKey || env.OPENROUTER_API_KEY || '';

  if (openRouterKey) {
    const modelsToTry =
      requestedModel && requestedModel !== 'auto'
        ? [requestedModel, ...OPENROUTER_FREE_LITERARY_MODELS.filter((m) => m !== requestedModel)]
        : env.OPENROUTER_MODEL
          ? [env.OPENROUTER_MODEL, ...OPENROUTER_FREE_LITERARY_MODELS.filter((m) => m !== env.OPENROUTER_MODEL)]
          : OPENROUTER_FREE_LITERARY_MODELS;

    let lastOrErr = '';
    for (const model of modelsToTry) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': env.PUBLIC_APP_URL || 'https://barlab-1gn.pages.dev',
            'X-Title': 'BarLab',
          },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: mode === 'suggest_tags' ? 80 : 320,
            temperature: mode === 'suggest_tags' ? 0.2 : 0.72,
          }),
        });
        if (res.ok) {
          const data = (await res.json()) as {
            choices?: Array<{ message?: { content?: string } }>;
          };
          const text = (data.choices?.[0]?.message?.content ?? '').trim();
          if (text) {
            logEvent('info', 'ai.openrouter', { mode, model, length: text.length });
            return json({ ok: true, text, provider: model, fallback: false });
          }
        } else {
          const errText = await res.text().catch(() => '');
          lastOrErr = `HTTP ${res.status} (${model}): ${errText.slice(0, 120)}`;
          logEvent('warn', 'ai.openrouter_retry', { model, status: res.status });
          if (res.status === 401) {
            return json({
              ok: false,
              fallback: true,
              message: 'OpenRouter API Key không hợp lệ (HTTP 401). Kiểm tra lại key của bạn.',
            });
          }
        }
      } catch (err) {
        lastOrErr = String(err);
        logEvent('warn', 'ai.openrouter_error', { model, message: lastOrErr });
      }
    }

    // Nếu người dùng test riêng key OpenRouter mà tất cả model đều lỗi thì báo rõ
    if (mode === 'test' && userKey) {
      return json({
        ok: false,
        fallback: true,
        message: `OpenRouter chưa phản hồi: ${lastOrErr || 'rate limit / hết quota tạm thời'}.`,
      });
    }
  }

  // Fallback sang Cloudflare Workers AI
  if (!env.AI) {
    return json({
      ok: false,
      fallback: true,
      message: 'Chưa có OpenRouter API Key hoặc Workers AI binding.',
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
    message: `AI tạm thời chưa phản hồi (${lastErr.slice(0, 100)}).`,
  });
};
