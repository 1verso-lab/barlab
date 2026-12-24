import type { BeatItem, CloudBindings, CloudUser, InviteEntry, Punchline, Song, VoiceMemoMeta } from '../types';

export interface HealthResponse {
  ok: boolean;
  bindings: CloudBindings;
}

export interface AuthMeResponse {
  authenticated: boolean;
  user: CloudUser | null;
  hasUsers?: boolean;
}

export interface SyncPullResponse {
  ok: boolean;
  songs: Song[];
  punchlines: Punchline[];
  beats?: BeatItem[];
  memos: Array<{
    key: string;
    songId: string;
    blockId?: string;
    label: string;
    contentType: string;
    durationMs: number;
    sizeBytes: number;
    createdAt: string;
  }>;
  syncedAt: string;
}

export async function fetchHealth(): Promise<HealthResponse | null> {
  try {
    const res = await fetch('/api/health', { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as HealthResponse;
  } catch {
    return null;
  }
}

export async function fetchMe(): Promise<AuthMeResponse | null> {
  try {
    const res = await fetch('/api/auth/me', { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return null;
    return (await res.json()) as AuthMeResponse;
  } catch {
    return null;
  }
}

export async function loginWithPasscode(params: {
  action: 'login' | 'register';
  handle: string;
  passcode: string;
  displayName?: string;
  inviteCode?: string;
}): Promise<{
  ok: boolean;
  user?: CloudUser;
  isNew?: boolean;
  error?: string;
}> {
  const res = await fetch('/api/auth/passcode', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    user?: CloudUser;
    isNew?: boolean;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không thể đăng nhập.' };
  }
  return { ok: true, user: data.user, isNew: data.isNew };
}

export async function listInvites(): Promise<{ ok: boolean; invites: InviteEntry[]; error?: string }> {
  const res = await fetch('/api/auth/invites', { credentials: 'same-origin', cache: 'no-store' });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    invites?: InviteEntry[];
    error?: string;
  };
  if (!res.ok || !data.ok) {
    return { ok: false, invites: [], error: data.error || 'Không tải được mã mời.' };
  }
  return { ok: true, invites: data.invites ?? [] };
}

export async function createInvite(params: {
  label?: string;
  maxUses?: number;
  daysValid?: number;
}): Promise<{ ok: boolean; invite?: InviteEntry; error?: string }> {
  const res = await fetch('/api/auth/invites', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    invite?: InviteEntry;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không tạo được mã mời.' };
  }
  return { ok: true, invite: data.invite };
}

export async function deleteInvite(code: string): Promise<boolean> {
  const res = await fetch(`/api/auth/invites?code=${encodeURIComponent(code)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return res.ok;
}

export async function requestMagicLink(email: string): Promise<{
  ok: boolean;
  sent?: boolean;
  previewUrl?: string;
  message?: string;
  error?: string;
}> {
  const res = await fetch('/api/auth/magic-link', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email }),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    sent?: boolean;
    previewUrl?: string;
    message?: string;
    error?: string;
  };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không gửi được Magic Link.' };
  }
  return {
    ok: true,
    sent: data.sent,
    previewUrl: data.previewUrl,
    message: data.message,
  };
}

export async function logoutCloud(): Promise<void> {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => undefined);
}

export async function pushSync(
  songs: Song[],
  punchlines: Punchline[],
  beats: BeatItem[] = [],
): Promise<{ ok: boolean; syncedAt?: string; error?: string }> {
  const res = await fetch('/api/sync', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ songs, punchlines, beats }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; syncedAt?: string; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Đồng bộ lên Cloudflare D1 thất bại.' };
  }
  return { ok: true, syncedAt: data.syncedAt };
}

export async function pullSync(): Promise<{ ok: boolean; data?: SyncPullResponse; error?: string }> {
  const res = await fetch('/api/sync', {
    method: 'GET',
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as SyncPullResponse & { error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không tải được dữ liệu từ Cloudflare D1.' };
  }
  return { ok: true, data };
}

export async function uploadMemoToR2(meta: VoiceMemoMeta, blob: Blob): Promise<{ ok: boolean; key?: string; error?: string }> {
  const qs = new URLSearchParams({
    songId: meta.songId,
    label: meta.label,
    durationMs: String(meta.durationMs),
  });
  if (meta.blockId) qs.set('blockId', meta.blockId);

  const res = await fetch(`/api/memos/${encodeURIComponent(meta.key)}?${qs.toString()}`, {
    method: 'PUT',
    headers: { 'Content-Type': meta.contentType || 'audio/webm' },
    credentials: 'same-origin',
    body: blob,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; key?: string; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không thể tải bản ghi lên Cloudflare R2.' };
  }
  return { ok: true, key: data.key };
}

export async function uploadBeatToR2(beat: BeatItem, blob: Blob): Promise<{ ok: boolean; key?: string; error?: string }> {
  const res = await fetch(`/api/beats/${encodeURIComponent(beat.blobKey)}`, {
    method: 'PUT',
    headers: { 'Content-Type': beat.mimeType || 'audio/mpeg' },
    credentials: 'same-origin',
    body: blob,
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; key?: string; error?: string };
  if (!res.ok || !data.ok) {
    return { ok: false, error: data.error || 'Không thể tải beat lên Cloudflare R2.' };
  }
  return { ok: true, key: data.key };
}

export async function deleteBeatFromR2(blobKey: string): Promise<void> {
  await fetch(`/api/beats/${encodeURIComponent(blobKey)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  }).catch(() => undefined);
}

export async function askAiAssist(
  prompt: string,
  mode: 'rhyme_pairs' | 'polish' | 'suggest_tags' | 'test',
  tone = 'đời thường, sắc gọn',
  options?: {
    openRouterKey?: string;
    model?: string;
    candidates?: string[];
    songContext?: string;
    syllableHints?: { s1: string[]; s2: string[]; tonePattern: string };
  },
): Promise<{ ok: boolean; text?: string; provider?: string; fallback?: boolean; message?: string }> {
  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    if (options?.openRouterKey?.trim()) {
      headers['X-OpenRouter-Key'] = options.openRouterKey.trim();
    }
    const res = await fetch('/api/ai', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        prompt,
        mode,
        tone,
        model: options?.model || 'auto',
        candidates: options?.candidates,
        songContext: options?.songContext,
        syllableHints: options?.syllableHints,
      }),
    });
    const data = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      text?: string;
      provider?: string;
      fallback?: boolean;
      message?: string;
    };
    return {
      ok: Boolean(data.ok),
      text: data.text,
      provider: data.provider,
      fallback: data.fallback ?? !res.ok,
      message: data.message,
    };
  } catch {
    return {
      ok: false,
      fallback: true,
      message: 'Đang offline — không gọi được AI.',
    };
  }
}

export function mergeByUpdatedAt<T extends { id: string; updatedAt: string; deletedAt?: string | null }>(
  localItems: T[],
  remoteItems: T[],
): T[] {
  const map = new Map<string, T>();
  for (const item of localItems) {
    map.set(item.id, item);
  }
  for (const item of remoteItems) {
    const existing = map.get(item.id);
    if (!existing || item.updatedAt >= existing.updatedAt) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values())
    .filter((i) => !i.deletedAt)
    .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
}
