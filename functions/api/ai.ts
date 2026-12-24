import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish' | 'suggest_tags' | 'test';

interface AiEnv extends Env {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

// Ưu tiên openrouter/free (router chính thức chỉ định tuyến tới provider đang sống),
// theo sau là các model :free đang hoạt động trên OpenRouter.
const OPENROUTER_FREE_MODELS = [
  'openrouter/free',
  'google/gemma-4-31b-it:free',
  'z-ai/glm-5.3:free',
  'google/gemma-4-26b-a4b-it:free',
  'nvidia/nemotron-3.5-lightning:free',
  'recursive/flint-v1.1:free',
  'prime-intellect/intellect-4:free',
  'liquid/lfm-3-1.7b:free',
];

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
  '@cf/meta/llama-3.1-8b-instruct-awq',
];

function cleanModelOutput(raw: string): string {
  // Loại bỏ thẻ <think>...</think> nếu model reasoning in kèm vào content
  return raw.replace(/<think>[\s\S]*?<\/think>/gi, '').trim();
}

function extractOpenRouterText(data: unknown): string {
  const obj = data as {
    choices?: Array<{
      text?: string;
      message?: {
        content?: string | Array<{ type?: string; text?: string }> | null;
        reasoning?: string | null;
      };
    }>;
  };
  const choice = obj?.choices?.[0];
  if (!choice) return '';

  const msg = choice.message;
  if (msg) {
    if (typeof msg.content === 'string' && msg.content.trim()) {
      const cleaned = cleanModelOutput(msg.content);
      if (cleaned) return cleaned;
    }
    if (Array.isArray(msg.content)) {
      const joined = msg.content
        .map((p) => (typeof p?.text === 'string' ? p.text : ''))
        .join('')
        .trim();
      const cleaned = cleanModelOutput(joined);
      if (cleaned) return cleaned;
    }
  }
  if (typeof choice.text === 'string' && choice.text.trim()) {
    return cleanModelOutput(choice.text);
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
    'Trả lời trực tiếp, ngắn gọn, không giải thích dài dòng, không dùng từ vô nghĩa.';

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
      'Viết đúng 1 câu rap tiếng Việt 8 tiếng lấy cảm hứng từ "đêm đèn vàng", giàu hình ảnh. Chỉ trả về đúng 1 câu.',
  };

  const messages = [
    { role: 'system', content: systemPrompt },
    { role: 'user', content: userTaskMap[mode] },
  ];

  const userKey = (request.headers.get('X-OpenRouter-Key') || '').trim();
  const openRouterKey = userKey || env.OPENROUTER_API_KEY || '';
  let openRouterNote = '';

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
            // Đủ ngân sách token kể cả khi openrouter/free định tuyến vào model reasoning
            max_tokens: mode === 'suggest_tags' ? 400 : 1800,
            temperature: mode === 'suggest_tags' ? 0.2 : 0.72,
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
          attempts.push(`${parsed?.model || model}: rỗng`);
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
          attempts.push(`${model}: ${res.status}`);
          logEvent('warn', 'ai.openrouter_retry', { model, status: res.status });
        }
      } catch (err) {
        attempts.push(`${model}: err`);
        logEvent('warn', 'ai.openrouter_error', { model, message: String(err) });
      }
    }

    if (dataPolicyBlocked) {
      return json({
        ok: false,
        fallback: true,
        message:
          'OpenRouter đang chặn model :free do cài đặt quyền riêng tư. Vào https://openrouter.ai/settings/privacy bật "Enable free endpoints that may publish prompts" rồi thử lại.',
      });
    }

    openRouterNote = `OpenRouter :free tạm bận (${attempts.slice(0, 4).join(', ')}) → tự chuyển dự phòng sang Workers AI`;
  }

  // Fallback mượt sang Cloudflare Workers AI (luôn sẵn sàng kể cả khi OpenRouter :free bị 429 giờ cao điểm)
  if (!env.AI) {
    return json({
      ok: false,
      fallback: true,
      message: openRouterNote || 'Chưa có OpenRouter API Key hoặc Workers AI binding.',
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
        return json({
          ok: true,
          text,
          provider: openRouterNote ? `${model} (dự phòng)` : model,
          fallback: Boolean(openRouterNote),
        });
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
