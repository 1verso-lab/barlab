import { getSession, json, type Env } from '../_shared';

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  let raw = '';
  for (let i = 0; i < bytes.length; i++) {
    raw += alphabet[bytes[i] % alphabet.length];
  }
  return `BAR-${raw}`;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const isOwner = active.session.role === 'owner';
  const stmt = isOwner
    ? env.DB.prepare(
        'SELECT code, created_by, label, max_uses, uses_count, expires_at, created_at FROM invites ORDER BY created_at DESC LIMIT 100',
      )
    : env.DB.prepare(
        'SELECT code, created_by, label, max_uses, uses_count, expires_at, created_at FROM invites WHERE created_by = ? ORDER BY created_at DESC LIMIT 50',
      ).bind(active.session.handle);

  const res = await stmt.all<{
    code: string;
    created_by: string;
    label: string | null;
    max_uses: number;
    uses_count: number;
    expires_at: number;
    created_at: string;
  }>();

  return json({
    ok: true,
    invites: (res.results ?? []).map((r) => ({
      code: r.code,
      createdBy: r.created_by,
      label: r.label ?? '',
      maxUses: r.max_uses,
      usesCount: r.uses_count,
      expiresAt: r.expires_at,
      createdAt: r.created_at,
    })),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  let body: { label?: string; maxUses?: number; daysValid?: number };
  try {
    body = (await request.json()) as { label?: string; maxUses?: number; daysValid?: number };
  } catch {
    body = {};
  }

  const isOwner = active.session.role === 'owner';
  const maxUsesLimit = isOwner ? 50 : 2;
  const maxUses = Math.max(1, Math.min(maxUsesLimit, Math.round(body.maxUses ?? (isOwner ? 5 : 1))));
  const daysValid = Math.max(1, Math.min(90, Math.round(body.daysValid ?? 14)));
  const label = (body.label ?? '').trim().slice(0, 60);

  const code = generateInviteCode();
  const createdAt = new Date().toISOString();
  const expiresAt = Date.now() + daysValid * 24 * 60 * 60 * 1000;

  await env.DB.prepare(
    `INSERT INTO invites (code, created_by, label, max_uses, uses_count, expires_at, created_at)
     VALUES (?, ?, ?, ?, 0, ?, ?)`,
  )
    .bind(code, active.session.handle, label || null, maxUses, expiresAt, createdAt)
    .run();

  return json({
    ok: true,
    invite: {
      code,
      createdBy: active.session.handle,
      label,
      maxUses,
      usesCount: 0,
      expiresAt,
      createdAt,
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const code = (new URL(request.url).searchParams.get('code') ?? '').trim().toUpperCase();
  if (!code) return json({ error: 'Thiếu mã mời.' }, { status: 400 });

  if (active.session.role === 'owner') {
    await env.DB.prepare('DELETE FROM invites WHERE code = ?').bind(code).run();
  } else {
    await env.DB.prepare('DELETE FROM invites WHERE code = ? AND created_by = ?')
      .bind(code, active.session.handle)
      .run();
  }
  return json({ ok: true });
};
