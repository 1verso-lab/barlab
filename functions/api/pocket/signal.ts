import { json, type Env } from '../_shared';
import {
  readPocketSession,
  writePocketSession,
  type PocketRtcCandidate,
  type PocketRtcDesc,
} from './_types';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.BARLAB_KV) {
    return json({ error: 'Cloudflare KV chưa được kết nối.' }, { status: 503 });
  }
  const url = new URL(request.url);
  const token = (url.searchParams.get('token') || '').trim();
  const session = await readPocketSession(env, token);
  if (!session) {
    return json({ error: 'Phiên Pocket Mic không tồn tại hoặc đã hết hạn.' }, { status: 404 });
  }

  let body: {
    role?: 'phone' | 'pc';
    reset?: boolean;
    offer?: PocketRtcDesc;
    answer?: PocketRtcDesc;
    candidates?: PocketRtcCandidate[];
    offerId?: number;
  } = {};
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'Payload tín hiệu WebRTC không hợp lệ.' }, { status: 400 });
  }

  const now = Date.now();
  const current =
    body.reset || !session.webrtc
      ? { phoneCandidates: [] as PocketRtcCandidate[], pcCandidates: [] as PocketRtcCandidate[], updatedAt: now }
      : { ...session.webrtc, updatedAt: now };

  if (body.role === 'phone') {
    session.phoneConnectedAt = now;
    if (body.offer?.sdp) {
      current.offer = body.offer;
      current.offerId = body.offerId ?? now;
      current.answer = undefined;
      current.pcCandidates = [];
    }
    if (Array.isArray(body.candidates) && body.candidates.length > 0) {
      current.phoneCandidates = [...current.phoneCandidates, ...body.candidates].slice(-30);
    }
  } else if (body.role === 'pc') {
    if (body.answer?.sdp) {
      current.answer = body.answer;
    }
    if (Array.isArray(body.candidates) && body.candidates.length > 0) {
      current.pcCandidates = [...current.pcCandidates, ...body.candidates].slice(-30);
    }
  }

  session.webrtc = current;
  await writePocketSession(env, session);
  return json({ ok: true, webrtc: session.webrtc });
};
