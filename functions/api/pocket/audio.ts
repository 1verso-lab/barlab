import { json, type Env } from '../_shared';
import { readPocketSession } from './_types';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV || !env.BARLAB_R2) {
    return json({ error: 'Cloudflare KV / R2 chưa được kết nối.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  const key = (url.searchParams.get('key') || '').trim();

  const session = await readPocketSession(env, token);
  if (!session) {
    return json({ error: 'Phiên Pocket Mic không tồn tại hoặc đã hết hạn.' }, { status: 404 });
  }
  if (!key || !session.takes.some((t) => t.key === key)) {
    return json({ error: 'Không tìm thấy bản thu trong phiên này.' }, { status: 404 });
  }

  const object = await env.BARLAB_R2.get(key);
  if (!object) {
    return json({ error: 'Không tìm thấy audio trên R2.' }, { status: 404 });
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  if (!headers.has('Content-Type')) headers.set('Content-Type', 'audio/webm');
  headers.set('Cache-Control', 'private, max-age=3600');
  return new Response(object.body, { headers });
};
