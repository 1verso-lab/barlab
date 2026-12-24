import { json, logEvent, type Env } from './_shared';

type AiMode = 'rhyme_pairs' | 'polish' | 'suggest_tags' | 'test';

interface AiEnv extends Env {
  OPENROUTER_API_KEY?: string;
  OPENROUTER_MODEL?: string;
}

// Giới hạn tối đa 2 lần thử OpenRouter (mỗi lần timeout 4.5s) để KHÔNG BAO GIỜ bị chậm khi :free dính 429
const OPENROUTER_FAST_MODELS = [
  'openrouter/free',
  'google/gemma-4-31b-it:free',
];

const WORKERS_AI_MODELS = [
  '@cf/meta/llama-3.3-70b-instruct-fp8-fast',
  '@cf/meta/llama-3.1-8b-instruct-fast',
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
  let body: {
    prompt?: string;
    mode?: AiMode;
    tone?: string;
    model?: string;
    candidates?: string[];
    songContext?: string;
    syllableHints?: { s1?: string[]; s2?: string[]; tonePattern?: string };
  };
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
  const candidates = Array.isArray(body.candidates)
    ? body.candidates.map((c) => String(c).trim()).filter(Boolean).slice(0, 100)
    : [];
  const songContext = (body.songContext ?? '').trim().slice(0, 420);
  const s1 = Array.isArray(body.syllableHints?.s1)
    ? body.syllableHints!.s1.map((x) => String(x).trim()).filter(Boolean).slice(0, 40)
    : [];
  const s2 = Array.isArray(body.syllableHints?.s2)
    ? body.syllableHints!.s2.map((x) => String(x).trim()).filter(Boolean).slice(0, 40)
    : [];
  const tonePattern = (body.syllableHints?.tonePattern ?? '').trim().slice(0, 160);

  if (!prompt) {
    return json({ error: 'Hãy nhập từ/cụm hoặc câu nháp trước.' }, { status: 400 });
  }

  const systemPrompt =
    'Bạn là rapper & nhà ngôn ngữ học chuyên gieo vần đôi (vần đa âm) tiếng Việt cực chuẩn thanh điệu. ' +
    'Trả lời cực ngắn, đúng yêu cầu, không giải thích dài dòng.';

  const rhymePrompt =
    s1.length > 0 && s2.length > 0
      ? `Cụm gốc cần gieo vần đôi: "${prompt}".\n` +
        (tonePattern ? `Cấu trúc thanh điệu chuẩn: ${tonePattern}.\n` : '') +
        (songContext ? `Bối cảnh / vibe bài nhạc: ${songContext}\n` : `Tone: ${tone}\n`) +
        `Kho tiếng 1 khớp vần (chọn từ đây hoặc từ cùng vần/thanh): ${s1.join(', ')}.\n` +
        `Kho tiếng 2 khớp vần (chọn từ đây, ƯU TIÊN ĐÚNG DẤU THANH): ${s2.join(', ')}.\n` +
        'NHIỆM VỤ: Ghép thành 18 cụm 2 tiếng tiếng Việt CÓ NGHĨA TỰ NHIÊN, GIÀU HÌNH ẢNH, HỢP VIBE bài rap.\n' +
        'Ví dụ kiểu ghép vần đôi chuẩn cho "đêm dài": quên hoài, thiên tài, bên ngài, trên đài, lên bài, đền đài, bền dai, thêm vài.\n' +
        'QUY TẮC BẮT BUỘC:\n' +
        '- Ưu tiên cao nhất: Cả 2 tiếng đều khớp vần VÀ khớp dấu thanh (kiểu đêm dài -> quên hoài, thiên tài, bên ngài, trên đài).\n' +
        '- Tiếng 2 BẮT BUỘC cùng vần với tiếng cuối của từ gốc.\n' +
        '- Không lặp lại từ gốc, không ghép cụm vô nghĩa.\n' +
        '- Chỉ in mỗi dòng đúng 1 cụm 2 tiếng, không đánh số, không gạch đầu dòng, không giải thích.'
      : candidates.length > 0
        ? `Từ gốc cần gieo vần: "${prompt}".\n` +
          (songContext ? `Bối cảnh / vibe bài nhạc đang viết: ${songContext}\n` : `Tone: ${tone}\n`) +
          `Danh sách ứng viên ĐÃ KHỚP ĐỒNG ÂM & ĐỒNG DẤU: ${candidates.join(', ')}.\n` +
          'NHIỆM VỤ: CHỈ ĐƯỢC CHỌN 14 từ/cụm TỪ DANH SÁCH TRÊN sao cho HỢP VIBE, HỢP CHỦ ĐỀ bài nhạc nhất và dễ phối câu rap nhất. ' +
          'TUYỆT ĐỐI KHÔNG tự bịa từ ngoài danh sách. In mỗi dòng đúng 1 từ/cụm đã chọn, không đánh số, không giải thích.'
        : `Cho từ/cụm: "${prompt}". Liệt kê 12 cụm 2 tiếng tiếng Việt hợp vibe (${tone}) gieo vần đôi chuẩn âm và chuẩn dấu thanh.`;

  const userTaskMap: Record<AiMode, string> = {
    rhyme_pairs: rhymePrompt,
    polish:
      `Câu nháp gốc: "${prompt}".\n` +
      (songContext ? `Bối cảnh bài: ${songContext}\n` : '') +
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
        ? [requestedModel, 'openrouter/free'].filter((v, i, a) => a.indexOf(v) === i)
        : env.OPENROUTER_MODEL
          ? [env.OPENROUTER_MODEL, 'openrouter/free'].filter((v, i, a) => a.indexOf(v) === i)
          : OPENROUTER_FAST_MODELS;

    const attempts: string[] = [];
    let dataPolicyBlocked = false;

    for (const model of modelsToTry) {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 4500);
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            Authorization: `Bearer ${openRouterKey}`,
            'Content-Type': 'application/json',
            'HTTP-Referer': env.PUBLIC_APP_URL || 'https://barlab-1gn.pages.dev',
            'X-Title': 'BarLab',
          },
          body: JSON.stringify({
            model,
            messages,
            max_tokens: mode === 'suggest_tags' ? 240 : 900,
            temperature: mode === 'rhyme_pairs' ? 0.25 : mode === 'suggest_tags' ? 0.2 : 0.7,
          }),
        });
        clearTimeout(timeoutId);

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
        clearTimeout(timeoutId);
        attempts.push(`${model}: timeout/err`);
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
