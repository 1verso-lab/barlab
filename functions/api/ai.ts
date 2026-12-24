import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish' | 'suggest_tags' | 'test';

interface AiEnv extends Env {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

// Ưu tiên openrouter/free (router chính thức chỉ định tuyến tới provider đang sống),
// sau đó tới các model :free mạnh về ngôn ngữ & tiếng Việt.
const OPENROUTER_FREE_MODELS = [
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'google/gemma-4-26b-a4b-it:free',
  'z-ai/glm-5.3:free',
];

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct-awq',
];

function extractOpenRouterText(data: unknown): string {
  const obj = data as {
    choices?: Array<{
      message?: {
        content?: string | Array<{ type?: string; text?: string }> | null;
        reasoning?: string | null;
      };
    }>;
  };
  const msg = obj?.choices?.[0]?.message;
  if (!msg) return '';
  if (typeof msg.content === 'string' && msg.content.trim()) {
    return msg.content.trim();
  }
  if (Array.isArray(msg.content)) {
    const joined = msg.content
      .map((p) => (typeof p?.text === 'string' ? p.text : ''))
      .join('')
      .trim();
    if (joined) return joined;
  }
  return '';
}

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

  const userKey = (request.headers.get('X-OpenRouter-Key') || '').trim();
  const openRouterKey = userKey || env.OPENROUTER_API_KEY || '';

  if (openRouterKey) {
    const modelsToTry =
      requestedModel && requestedModel !== 'auto'
        ? [requestedModel, ...OPENROUTER_FREE_MODELS.filter((m) => m !== requestedModel)]
        : env.OPENROUTER_MODEL
          ? [env.OPENROUTER_MODEL, ...OPENROUTER_FREE_MODELS.filter((m) => m !== env.OPENROUTER_MODEL)]
          : OPENROUTER_FREE_MODELS;

    const attempts: string[] = [];
    let dataPolicyBlocked = false;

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
            max_tokens: mode === 'suggest_tags' ? 120 : 600,
            temperature: mode === 'suggest_tags' ? 0.2 : 0.72,
            reasoning: { exclude: true },
          }),
        });

        const rawText = await res.text();
        if (res.ok) {
          let parsed: { model?: string } | null = null;
          try {
            parsed = JSON.parse(rawText) as { model?: string };
          } catch {
            parsed = null;
          }
          const text = parsed ? extractOpenRouterText(parsed) : '';
          if (text) {
            const actualModel = parsed?.model || model;
            logEvent('info', 'ai.openrouter', { mode, model: actualModel, length: text.length });
            return json({ ok: true, text, provider: actualModel, fallback: false });
          }
          attempts.push(`${model}: HTTP 200 (trả nội dung rỗng)`);
        } else {
          if (res.status === 401) {
            return json({
              ok: false,
              fallback: true,
              message: 'OpenRouter API Key không hợp lệ (HTTP 401). Hãy kiểm tra lại key của bạn.',
            });
          }
          if (/data policy|Free model publication/i.test(rawText)) {
            dataPolicyBlocked = true;
          }
          let shortErr = rawText.slice(0, 90);
          try {
            const errObj = JSON.parse(rawText) as { error?: { message?: string } };
            if (errObj?.error?.message) shortErr = errObj.error.message;
          } catch {
            // keep slice
          }
          attempts.push(`${model}: ${res.status} (${shortErr})`);
          logEvent('warn', 'ai.openrouter_retry', { model, status: res.status });
        }
      } catch (err) {
        attempts.push(`${model}: lỗi mạng (${String(err).slice(0, 60)})`);
      }
    }

    if (dataPolicyBlocked) {
      return json({
        ok: false,
        fallback: true,
        message:
          'OpenRouter đang chặn model :free do cài đặt quyền riêng tư. Hãy vào https://openrouter.ai/settings/privacy và bật mục "Enable free endpoints that may publish prompts" rồi bấm Kiểm tra lại.',
      });
    }

    if (mode === 'test' && userKey) {
      return json({
        ok: false,
        fallback: true,
        message: `OpenRouter chưa phản hồi (${attempts.join(' | ')}).`,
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
        max_tokens: mode === 'suggest_tags' ? 120 : 360,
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
