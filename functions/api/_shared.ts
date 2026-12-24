export interface Env {
  DB?: D1Database;
  BARLAB_KV?: KVNamespace;
  BARLAB_R2?: R2Bucket;
  AI?: Ai;
  RESEND_API_KEY?: string;
  MAGIC_LINK_FROM?: string;
  PUBLIC_APP_URL?: string;
}

export interface SessionData {
  userId: string;
  handle: string;
  displayName?: string;
  role: 'owner' | 'member';
  createdAt: string;
}

export const SESSION_COOKIE_NAME = 'barlab_session';
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 ngày
export const MAGIC_TOKEN_TTL_SECONDS = 60 * 15; // 15 phút

export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json; charset=utf-8');
  }
  headers.set('Cache-Control', 'no-store');
  return new Response(JSON.stringify(data), {
    ...init,
    headers,
  });
}

export function logEvent(level: 'info' | 'warn' | 'error', event: string, meta?: Record<string, unknown>) {
  const payload = {
    ts: new Date().toISOString(),
    level,
    event,
    ...(meta ?? {}),
  };
  if (level === 'error') {
    console.error(JSON.stringify(payload));
  } else if (level === 'warn') {
    console.warn(JSON.stringify(payload));
  } else {
    console.log(JSON.stringify(payload));
  }
}

export function normalizeHandle(raw: string): string {
  return raw.trim().toLowerCase().slice(0, 120);
}

export function isValidHandle(handle: string): boolean {
  if (handle.length < 2 || handle.length > 120) return false;
  return /^[a-z0-9._@+-]+$/.test(handle);
}

function bytesToHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

function hexToBytes(hex: string): Uint8Array<ArrayBuffer> {
  const buffer = new ArrayBuffer(hex.length / 2);
  const out = new Uint8Array(buffer);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function generateRandomHex(byteLength = 32): string {
  const buf = new Uint8Array(byteLength);
  crypto.getRandomValues(buf);
  return bytesToHex(buf);
}

export async function derivePasscodeHash(passcode: string, saltHex: string): Promise<string> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(passcode),
    { name: 'PBKDF2' },
    false,
    ['deriveBits'],
  );
  const derived = await crypto.subtle.deriveBits(
    {
      name: 'PBKDF2',
      salt: hexToBytes(saltHex),
      iterations: 100000,
      hash: 'SHA-256',
    },
    keyMaterial,
    256,
  );
  return bytesToHex(new Uint8Array(derived));
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

export function getCookie(request: Request, name: string): string | null {
  const header = request.headers.get('Cookie');
  if (!header) return null;
  const parts = header.split(';');
  for (const part of parts) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    if (key === name) {
      return decodeURIComponent(part.slice(idx + 1).trim());
    }
  }
  return null;
}

export function buildSessionCookie(token: string, requestUrl: string): string {
  const isHttps = requestUrl.startsWith('https://');
  const attrs = [
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}`,
    'Path=/',
    `Max-Age=${SESSION_TTL_SECONDS}`,
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export function buildClearSessionCookie(requestUrl: string): string {
  const isHttps = requestUrl.startsWith('https://');
  const attrs = [
    `${SESSION_COOKIE_NAME}=`,
    'Path=/',
    'Max-Age=0',
    'HttpOnly',
    'SameSite=Lax',
  ];
  if (isHttps) attrs.push('Secure');
  return attrs.join('; ');
}

export async function createSession(
  env: Env,
  userId: string,
  handle: string,
  role: 'owner' | 'member' = 'member',
  displayName?: string,
): Promise<string> {
  if (!env.BARLAB_KV) {
    throw new Error('BARLAB_KV binding is not configured');
  }
  const token = generateRandomHex(32);
  const data: SessionData = {
    userId,
    handle,
    displayName: displayName || handle,
    role,
    createdAt: new Date().toISOString(),
  };
  await env.BARLAB_KV.put(`session:${token}`, JSON.stringify(data), {
    expirationTtl: SESSION_TTL_SECONDS,
  });
  return token;
}

export async function getSession(request: Request, env: Env): Promise<{ token: string; session: SessionData } | null> {
  if (!env.BARLAB_KV) return null;
  const authHeader = request.headers.get('Authorization');
  const bearer = authHeader?.startsWith('Bearer ') ? authHeader.slice(7).trim() : null;
  const token = bearer || getCookie(request, SESSION_COOKIE_NAME);
  if (!token) return null;

  const raw = await env.BARLAB_KV.get(`session:${token}`);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as SessionData;
    if (!parsed.userId || !parsed.handle) return null;
    return { token, session: parsed };
  } catch {
    return null;
  }
}

export async function ensureUserByHandle(env: Env, handle: string): Promise<{ id: string; handle: string }> {
  if (!env.DB) throw new Error('DB binding is not configured');
  const existing = await env.DB.prepare('SELECT id, handle FROM users WHERE handle = ?')
    .bind(handle)
    .first<{ id: string; handle: string }>();
  if (existing) return existing;

  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(
    'INSERT INTO users (id, handle, created_at, updated_at) VALUES (?, ?, ?, ?)',
  )
    .bind(id, handle, now, now)
    .run();
  return { id, handle };
}
