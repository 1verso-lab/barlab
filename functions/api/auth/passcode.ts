import {
  buildSessionCookie,
  createSession,
  derivePasscodeHash,
  generateRandomHex,
  isValidHandle,
  json,
  logEvent,
  normalizeHandle,
  timingSafeEqualHex,
  type Env,
} from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json(
      { error: 'Cloudflare D1 / KV chưa được kết nối. Bạn vẫn có thể dùng đầy đủ ở chế độ Offline Local.' },
      { status: 503 },
    );
  }

  let body: { handle?: string; passcode?: string };
  try {
    body = (await request.json()) as { handle?: string; passcode?: string };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const handle = normalizeHandle(body.handle ?? '');
  const passcode = (body.passcode ?? '').trim();

  if (!isValidHandle(handle)) {
    return json(
      { error: 'Tên tài khoản / email không hợp lệ (2–120 ký tự, chỉ chữ thường, số, ., _, @, +, -).' },
      { status: 400 },
    );
  }
  if (passcode.length < 4 || passcode.length > 64) {
    return json({ error: 'Passcode cần từ 4 đến 64 ký tự.' }, { status: 400 });
  }

  try {
    const existing = await env.DB.prepare(
      'SELECT id, handle, passcode_hash, passcode_salt FROM users WHERE handle = ?',
    )
      .bind(handle)
      .first<{
        id: string;
        handle: string;
        passcode_hash: string | null;
        passcode_salt: string | null;
      }>();

    let userId: string;
    let isNew = false;

    if (!existing) {
      userId = crypto.randomUUID();
      const salt = generateRandomHex(16);
      const hash = await derivePasscodeHash(passcode, salt);
      const now = new Date().toISOString();
      await env.DB.prepare(
        'INSERT INTO users (id, handle, passcode_hash, passcode_salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      )
        .bind(userId, handle, hash, salt, now, now)
        .run();
      isNew = true;
    } else if (!existing.passcode_hash || !existing.passcode_salt) {
      // Tài khoản từng tạo bằng magic link, cho phép gắn passcode mới
      userId = existing.id;
      const salt = generateRandomHex(16);
      const hash = await derivePasscodeHash(passcode, salt);
      await env.DB.prepare(
        'UPDATE users SET passcode_hash = ?, passcode_salt = ?, updated_at = ? WHERE id = ?',
      )
        .bind(hash, salt, new Date().toISOString(), userId)
        .run();
    } else {
      const candidateHash = await derivePasscodeHash(passcode, existing.passcode_salt);
      if (!timingSafeEqualHex(candidateHash, existing.passcode_hash)) {
        logEvent('warn', 'auth.passcode.failed', { handle });
        return json({ error: 'Passcode không đúng.' }, { status: 401 });
      }
      userId = existing.id;
    }

    const token = await createSession(env, userId, handle);
    logEvent('info', 'auth.passcode.success', { handle, isNew });

    return json(
      {
        ok: true,
        isNew,
        user: { id: userId, handle },
      },
      {
        headers: {
          'Set-Cookie': buildSessionCookie(token, request.url),
        },
      },
    );
  } catch (err) {
    logEvent('error', 'auth.passcode.error', { message: String(err) });
    return json({ error: 'Lỗi máy chủ khi xác thực passcode.' }, { status: 500 });
  }
};
