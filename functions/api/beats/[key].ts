import { getSession, json, logEvent, type Env } from '../_shared';

const MAX_BEAT_BYTES = 50 * 1024 * 1024; // 50MB

function buildScopedKey(userId: string, rawKey: string): string {
  const safe = rawKey.replace(/[^a-zA-Z0-9._-]/g, '').slice(0, 140);
  return `${userId}/beats/${safe}`;
}

export const onRequestPut: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.BARLAB_R2 || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare R2 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const rawKey = String(params.key || '');
  if (!rawKey) return json({ error: 'Thiếu beat key.' }, { status: 400 });

  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (contentLength > MAX_BEAT_BYTES) {
    return json({ error: 'File beat vượt quá giới hạn 50MB.' }, { status: 413 });
  }

  const contentType = request.headers.get('Content-Type') || 'audio/mpeg';
  const scopedKey = buildScopedKey(active.session.userId, rawKey);
  const arrayBuffer = await request.arrayBuffer();
  if (arrayBuffer.byteLength > MAX_BEAT_BYTES) {
    return json({ error: 'File beat vượt quá giới hạn 50MB.' }, { status: 413 });
  }

  await env.BARLAB_R2.put(scopedKey, arrayBuffer, {
    httpMetadata: { contentType },
  });

  logEvent('info', 'beat.upload', {
    userId: active.session.userId,
    key: scopedKey,
    bytes: arrayBuffer.byteLength,
  });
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
    return json({ error: 'Không tìm thấy beat trên R2.' }, { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'audio/mpeg');
  }
  headers.set('Cache-Control', 'private, max-age=86400');
  return new Response(object.body, { headers });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.BARLAB_R2 || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare R2 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const rawKey = String(params.key || '');
  const scopedKey = buildScopedKey(active.session.userId, rawKey);
  await env.BARLAB_R2.delete(scopedKey);
  return json({ ok: true });
};
