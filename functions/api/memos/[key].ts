import { getSession, json, logEvent, type Env } from '../_shared';

const MAX_MEMO_BYTES = 15 * 1024 * 1024; // 15MB

function buildScopedKey(userId: string, rawKey: string): string {
  const safe = rawKey.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 120);
  return `${userId}/${safe}`;
}

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.BARLAB_R2 || !env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare R2 / D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const rawKey = String(params.key || '');
  if (!rawKey) return json({ error: 'Thiếu memo key.' }, { status: 400 });

  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (contentLength > MAX_MEMO_BYTES) {
    return json({ error: 'File ghi âm vượt quá giới hạn 15MB.' }, { status: 413 });
  }

  const contentType = request.headers.get('Content-Type') || 'audio/webm';
  const url = new URL(request.url);
  const songId = url.searchParams.get('songId') || 'default';
  const blockId = url.searchParams.get('blockId') || null;
  const label = (url.searchParams.get('label') || 'Take nháp').slice(0, 100);
  const durationMs = Number(url.searchParams.get('durationMs') || '0');

  const scopedKey = buildScopedKey(active.session.userId, rawKey);
  const arrayBuffer = await request.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_MEMO_BYTES) {
    return json({ error: 'File ghi âm vượt quá giới hạn 15MB.' }, { status: 413 });
  }

  await env.BARLAB_R2.put(scopedKey, arrayBuffer, {
    httpMetadata: { contentType },
  });

  await env.DB.prepare(
    `INSERT INTO voice_memos (key, user_id, song_id, block_id, label, content_type, duration_ms, size_bytes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET label = excluded.label, duration_ms = excluded.duration_ms, size_bytes = excluded.size_bytes`,
  )
    .bind(
      scopedKey,
      active.session.userId,
      songId,
      blockId,
      label,
      contentType,
      Number.isFinite(durationMs) ? Math.round(durationMs) : 0,
      arrayBuffer.byteLength,
      new Date().toISOString(),
    )
    .run();

  logEvent('info', 'memo.upload', { userId: active.session.userId, key: scopedKey, bytes: arrayBuffer.byteLength });
  return json({ ok: true, key: scopedKey, sizeBytes: arrayBuffer.byteLength });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.BARLAB_R2 || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare R2 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const rawKey = String(params.key || '');
  const scopedKey = buildScopedKey(active.session.userId, rawKey);
  const object = await env.BARLAB_R2.get(scopedKey);
  if (!object) {
    return json({ error: 'Không tìm thấy bản ghi âm.' }, { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'audio/webm');
  }
  headers.set('Cache-Control', 'private, max-age=3600');
  return new Response(object.body, { headers });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.BARLAB_R2 || !env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare R2 / D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const rawKey = String(params.key || '');
  const scopedKey = buildScopedKey(active.session.userId, rawKey);
  await env.BARLAB_R2.delete(scopedKey);
  await env.DB.prepare('DELETE FROM voice_memos WHERE key = ? AND user_id = ?')
    .bind(scopedKey, active.session.userId)
    .run();

  return json({ ok: true });
};
