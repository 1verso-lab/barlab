import { json, logEvent, type Env } from '../_shared';
import {
  MAX_POCKET_BYTES,
  readPocketSession,
  writePocketSession,
  type PocketTake,
} from './_types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV || !env.BARLAB_R2) {
    return json({ error: 'Cloudflare KV / R2 chưa được kết nối.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  const session = await readPocketSession(env, token);
  if (!session) {
    return json({ error: 'Phiên Pocket Mic không tồn tại hoặc đã hết hạn.' }, { status: 404 });
  }

  const contentLength = Number(request.headers.get('Content-Length') || '0');
  if (contentLength > MAX_POCKET_BYTES) {
    return json({ error: 'File thu vượt quá giới hạn 15MB.' }, { status: 413 });
  }

  const contentType = request.headers.get('Content-Type') || 'audio/webm';
  const ext = contentType.includes('mp4') ? 'm4a' : contentType.includes('ogg') ? 'ogg' : 'webm';
  const takeId = `pk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const key = `pocket/${session.userId}/${takeId}.${ext}`;

  const buffer = await request.arrayBuffer();
  if (buffer.byteLength === 0) {
    return json({ error: 'File thu trống.' }, { status: 400 });
  }
  if (buffer.byteLength > MAX_POCKET_BYTES) {
    return json({ error: 'File thu vượt quá giới hạn 15MB.' }, { status: 413 });
  }

  await env.BARLAB_R2.put(key, buffer, {
    httpMetadata: { contentType },
  });

  const beatStartSec = Math.max(0, Number(url.searchParams.get('beatStartSec') || session.beatStartSec || 0));
  const durationMs = Math.max(0, Math.round(Number(url.searchParams.get('durationMs') || '0')));
  const starred = url.searchParams.get('starred') === '1';
  const label = (url.searchParams.get('label') || `Mic ĐT #${session.takes.length + 1}`).slice(0, 100);

  const take: PocketTake = {
    id: takeId,
    key,
    label,
    beatStartSec: Math.round(beatStartSec * 100) / 100,
    durationMs,
    contentType,
    starred,
    createdAt: new Date().toISOString(),
  };

  session.takes = [...session.takes.slice(-24), take];
  session.command = 'idle';
  session.phoneConnectedAt = Date.now();
  await writePocketSession(env, session);

  logEvent('info', 'pocket.upload', { userId: session.userId, takeId, bytes: buffer.byteLength });
  return json({ ok: true, take });
};
