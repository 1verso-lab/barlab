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

interface AuthBody {
  action?: 'login' | 'register';
  handle?: string;
  displayName?: string;
  passcode?: string;
  inviteCode?: string;
}

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json(
      { error: 'Cloudflare D1 / KV chưa được kết nối.' },
      { status: 503 },
    );
  }

  let body: AuthBody;
  try {
    body = (await request.json()) as AuthBody;
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const action = body.action === 'register' ? 'register' : 'login';
  const handle = normalizeHandle(body.handle ?? '');
  const passcode = (body.passcode ?? '').trim();
  const displayName = (body.displayName ?? '').trim().slice(0, 60) || handle;
  const inviteCode = (body.inviteCode ?? '').trim().toUpperCase();

  if (!isValidHandle(handle)) {
    return json(
      { error: 'Tên tài khoản không hợp lệ (2–120 ký tự: chữ thường, số, ., _, @, +, -).' },
      { status: 400 },
    );
  }
  if (passcode.length < 4 || passcode.length > 64) {
    return json({ error: 'Mật khẩu / PIN cần từ 4 đến 64 ký tự.' }, { status: 400 });
  }

  try {
    const existing = await env.DB.prepare(
      'SELECT id, handle, display_name, role, passcode_hash, passcode_salt FROM users WHERE handle = ?',
    )
      .bind(handle)
      .first<{
        id: string;
        handle: string;
        display_name: string | null;
        role: string | null;
        passcode_hash: string | null;
        passcode_salt: string | null;
      }>();

    if (action === 'login') {
      if (!existing || !existing.passcode_hash || !existing.passcode_salt) {
        return json({ error: 'Sai tài khoản hoặc mật khẩu.' }, { status: 401 });
      }
      const candidateHash = await derivePasscodeHash(passcode, existing.passcode_salt);
      if (!timingSafeEqualHex(candidateHash, existing.passcode_hash)) {
        logEvent('warn', 'auth.login.failed', { handle });
        return json({ error: 'Sai tài khoản hoặc mật khẩu.' }, { status: 401 });
      }
      const role: 'owner' | 'member' = existing.role === 'owner' ? 'owner' : 'member';
      const token = await createSession(
        env,
        existing.id,
        existing.handle,
        role,
        existing.display_name || existing.handle,
      );
      logEvent('info', 'auth.login.success', { handle });
      return json(
        {
          ok: true,
          user: {
            id: existing.id,
            handle: existing.handle,
            displayName: existing.display_name || existing.handle,
            role,
          },
        },
        { headers: { 'Set-Cookie': buildSessionCookie(token, request.url) } },
      );
    }

    // action === 'register'
    if (existing) {
      return json({ error: 'Tên tài khoản này đã tồn tại.' }, { status: 409 });
    }

    const countRow = await env.DB.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
    const isFirstUser = (countRow?.cnt ?? 0) === 0;
    const role: 'owner' | 'member' = isFirstUser ? 'owner' : 'member';

    if (!isFirstUser) {
      if (!inviteCode) {
        return json({ error: 'Cần có mã mời hợp lệ để tạo tài khoản.' }, { status: 403 });
      }
      const invite = await env.DB.prepare(
        'SELECT code, max_uses, uses_count, expires_at FROM invites WHERE code = ?',
      )
        .bind(inviteCode)
        .first<{ code: string; max_uses: number; uses_count: number; expires_at: number }>();

      const nowMs = Date.now();
      if (!invite) {
        return json({ error: 'Mã mời không tồn tại.' }, { status: 403 });
      }
      if (invite.expires_at < nowMs) {
        return json({ error: 'Mã mời đã hết hạn.' }, { status: 403 });
      }
      if (invite.uses_count >= invite.max_uses) {
        return json({ error: 'Mã mời đã hết lượt sử dụng.' }, { status: 403 });
      }

      await env.DB.prepare('UPDATE invites SET uses_count = uses_count + 1 WHERE code = ?')
        .bind(inviteCode)
        .run();
    }

    const userId = crypto.randomUUID();
    const salt = generateRandomHex(16);
    const hash = await derivePasscodeHash(passcode, salt);
    const now = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO users (id, handle, display_name, role, invite_code_used, passcode_hash, passcode_salt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(userId, handle, displayName, role, isFirstUser ? null : inviteCode, hash, salt, now, now)
      .run();

    const token = await createSession(env, userId, handle, role, displayName);
    logEvent('info', 'auth.register.success', { handle, role, usedInvite: isFirstUser ? null : inviteCode });

    return json(
      {
        ok: true,
        isNew: true,
        user: { id: userId, handle, displayName, role },
      },
      { headers: { 'Set-Cookie': buildSessionCookie(token, request.url) } },
    );
  } catch (err) {
    logEvent('error', 'auth.passcode.error', { message: String(err) });
    return json({ error: 'Lỗi máy chủ khi xác thực.' }, { status: 500 });
  }
};
