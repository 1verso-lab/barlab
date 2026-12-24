import {
  buildSessionCookie,
  createSession,
  ensureUserByHandle,
  generateRandomHex,
  isValidHandle,
  json,
  logEvent,
  MAGIC_TOKEN_TTL_SECONDS,
  normalizeHandle,
  type Env,
} from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json(
      { error: 'Cloudflare D1 / KV chưa được kết nối. Bạn vẫn có thể dùng đầy đủ ở chế độ Offline Local.' },
      { status: 503 },
    );
  }

  let body: { email?: string };
  try {
    body = (await request.json()) as { email?: string };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const email = normalizeHandle(body.email ?? '');
  if (!email.includes('@') || !isValidHandle(email)) {
    return json({ error: 'Vui lòng nhập email hợp lệ để nhận Magic Link.' }, { status: 400 });
  }

  const token = generateRandomHex(24);
  await env.BARLAB_KV.put(
    `magic:${token}`,
    JSON.stringify({ email, createdAt: new Date().toISOString() }),
    { expirationTtl: MAGIC_TOKEN_TTL_SECONDS },
  );

  const origin = env.PUBLIC_APP_URL?.replace(/\/$/, '') || new URL(request.url).origin;
  const verifyUrl = `${origin}/api/auth/magic-link?token=${encodeURIComponent(token)}`;

  if (env.RESEND_API_KEY) {
    try {
      const from = env.MAGIC_LINK_FROM || 'BarLab <noreply@barlab.pages.dev>';
      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.RESEND_API_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from,
          to: [email],
          subject: 'Link đăng nhập nhanh BarLab',
          text: `Bấm vào link sau để đăng nhập vào BarLab (hết hạn sau 15 phút):\n\n${verifyUrl}\n`,
        }),
      });
      if (!res.ok) {
        logEvent('warn', 'auth.magic.email_failed', { status: res.status });
        return json({ error: 'Không gửi được email qua Resend. Kiểm tra RESEND_API_KEY.' }, { status: 502 });
      }
      logEvent('info', 'auth.magic.sent', { email });
      return json({ ok: true, sent: true, message: 'Đã gửi Magic Link tới email của bạn (hết hạn sau 15 phút).' });
    } catch (err) {
      logEvent('error', 'auth.magic.email_error', { message: String(err) });
      return json({ error: 'Lỗi khi gửi email Magic Link.' }, { status: 502 });
    }
  }

  // Chế độ không cần SMTP: trả về preview link để người dùng tự mở hoặc thử nhanh
  logEvent('info', 'auth.magic.preview', { email });
  return json({
    ok: true,
    sent: false,
    previewUrl: verifyUrl,
    message: 'Chưa cấu hình RESEND_API_KEY — bạn có thể bấm trực tiếp vào link bên dưới để đăng nhập ngay.',
  });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return new Response('Cloudflare D1 / KV chưa được kết nối.', { status: 503 });
  }

  const url = new URL(request.url);
  const token = url.searchParams.get('token') ?? '';
  if (!token) {
    return Response.redirect(`${url.origin}/?auth=missing_token`, 302);
  }

  const raw = await env.BARLAB_KV.get(`magic:${token}`);
  if (!raw) {
    return Response.redirect(`${url.origin}/?auth=invalid_token`, 302);
  }

  // One-time token: xóa ngay sau khi đọc
  await env.BARLAB_KV.delete(`magic:${token}`);

  try {
    const parsed = JSON.parse(raw) as { email?: string };
    const email = normalizeHandle(parsed.email ?? '');
    if (!email) {
      return Response.redirect(`${url.origin}/?auth=invalid_token`, 302);
    }

    const user = await ensureUserByHandle(env, email);
    const sessionToken = await createSession(env, user.id, user.handle);
    logEvent('info', 'auth.magic.verified', { email });

    return new Response(null, {
      status: 302,
      headers: {
        Location: `${url.origin}/?auth=ok`,
        'Set-Cookie': buildSessionCookie(sessionToken, request.url),
      },
    });
  } catch (err) {
    logEvent('error', 'auth.magic.verify_error', { message: String(err) });
    return Response.redirect(`${url.origin}/?auth=error`, 302);
  }
};
