import type { Env } from '../_shared';

export const POCKET_TTL_SECONDS = 7200; // 2 hours
export const MAX_POCKET_BYTES = 15 * 1024 * 1024; // 15MB

export interface PocketTake {
  id: string;
  key: string;
  label: string;
  beatStartSec: number;
  durationMs: number;
  contentType: string;
  starred: boolean;
  createdAt: string;
}

export type PocketCommand = 'idle' | 'arm' | 'stop';

export interface PocketRtcDesc {
  type: 'offer' | 'answer';
  sdp: string;
}

export interface PocketRtcCandidate {
  candidate: string;
  sdpMid?: string | null;
  sdpMLineIndex?: number | null;
}

export interface PocketWebRtcSignal {
  offer?: PocketRtcDesc;
  answer?: PocketRtcDesc;
  phoneCandidates: PocketRtcCandidate[];
  pcCandidates: PocketRtcCandidate[];
  offerId?: number;
  updatedAt: number;
}

export interface PocketSession {
  token: string;
  userId: string;
  songId: string;
  songTitle: string;
  bpm: number;
  beatsPerBar: 3 | 4;
  beatStartSec: number;
  command: PocketCommand;
  commandNonce: number;
  phoneConnectedAt: number | null;
  createdAt: string;
  takes: PocketTake[];
  webrtc?: PocketWebRtcSignal;
}

export function pocketKvKey(token: string): string {
  return `pocket:${token}`;
}

export async function readPocketSession(env: Env, token: string): Promise<PocketSession | null> {
  if (!env.BARLAB_KV || !token || token.length < 8) return null;
  const raw = await env.BARLAB_KV.get(pocketKvKey(token));
  if (!raw) return null;
  try {
    return JSON.parse(raw) as PocketSession;
  } catch {
    return null;
  }
}

export async function writePocketSession(env: Env, session: PocketSession): Promise<void> {
  if (!env.BARLAB_KV) return;
  await env.BARLAB_KV.put(pocketKvKey(session.token), JSON.stringify(session), {
    expirationTtl: POCKET_TTL_SECONDS,
  });
}
