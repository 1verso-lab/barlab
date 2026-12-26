import { generateRandomHex, getSession, json, type Env } from '../_shared';
import {
  readPocketSession,
  writePocketSession,
  type PocketCommand,
  type PocketSession,
} from './_types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV) {
    return json({ error: 'Cloudflare KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  const token = generateRandomHex(12);
  const bpm = typeof body.bpm === 'number' && Number.isFinite(body.bpm) ? Math.max(40, Math.min(220, body.bpm)) : 92;
  const beatsPerBar: 3 | 4 = body.beatsPerBar === 3 ? 3 : 4;
  const beatStartSec =
    typeof body.beatStartSec === 'number' && Number.isFinite(body.beatStartSec)
      ? Math.max(0, body.beatStartSec)
      : 0;

  const session: PocketSession = {
    token,
    userId: active.session.userId,
    songId: String(body.songId || 'default').slice(0, 80),
    songTitle: String(body.songTitle || 'Bản nháp').slice(0, 120),
    bpm,
    beatsPerBar,
    beatStartSec,
    command: 'idle',
    commandNonce: 0,
    phoneConnectedAt: null,
    createdAt: new Date().toISOString(),
    takes: [],
  };

  await writePocketSession(env, session);
  return json({ ok: true, session });
};

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV) {
    return json({ error: 'Cloudflare KV chưa được kết nối.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  const role = url.searchParams.get('role') || 'pc';

  const session = await readPocketSession(env, token);
  if (!session) {
    return json({ error: 'Phiên Pocket Mic không tồn tại hoặc đã hết hạn.' }, { status: 404 });
  }

  if (role === 'phone') {
    const now = Date.now();
    if (!session.phoneConnectedAt || now - session.phoneConnectedAt > 15_000) {
      session.phoneConnectedAt = now;
      await writePocketSession(env, session);
    }
  }

  return json({
    ok: true,
    session: {
      token: session.token,
      songId: session.songId,
      songTitle: session.songTitle,
      bpm: session.bpm,
      beatsPerBar: session.beatsPerBar,
      beatStartSec: session.beatStartSec,
      command: session.command,
      commandNonce: session.commandNonce,
      phoneConnectedAt: session.phoneConnectedAt,
      createdAt: session.createdAt,
      takes: session.takes,
      webrtc: session.webrtc,
    },
  });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV) {
    return json({ error: 'Cloudflare KV chưa được kết nối.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  const session = await readPocketSession(env, token);
  if (!session) {
    return json({ error: 'Phiên Pocket Mic không tồn tại hoặc đã hết hạn.' }, { status: 404 });
  }

  let body: Record<string, unknown> = {};
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    body = {};
  }

  if (body.command === 'idle' || body.command === 'arm' || body.command === 'stop') {
    session.command = body.command as PocketCommand;
    session.commandNonce = typeof body.commandNonce === 'number' ? body.commandNonce : Date.now();
  }
  if (typeof body.beatStartSec === 'number' && Number.isFinite(body.beatStartSec)) {
    session.beatStartSec = Math.max(0, Math.round(body.beatStartSec * 100) / 100);
  }
  if (typeof body.bpm === 'number' && Number.isFinite(body.bpm)) {
    session.bpm = Math.max(40, Math.min(220, Math.round(body.bpm * 100) / 100));
  }
  if (body.beatsPerBar === 3 || body.beatsPerBar === 4) {
    session.beatsPerBar = body.beatsPerBar;
  }
  if (typeof body.songTitle === 'string') {
    session.songTitle = body.songTitle.slice(0, 120);
  }

  await writePocketSession(env, session);
  return json({ ok: true, session });
};
