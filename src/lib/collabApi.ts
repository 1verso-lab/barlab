import type {
  BeatConfig,
  CollabComment,
  CollabMember,
  CollabProjectDetail,
  CollabProjectSummary,
  CollabSharedBeat,
  LyricBlock,
} from '../types';

export async function listCollabProjects(): Promise<{ ok: boolean; projects: CollabProjectSummary[]; error?: string }> {
  const res = await fetch('/api/collab/projects', { credentials: 'same-origin', cache: 'no-store' });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    projects?: CollabProjectSummary[];
    error?: string;
  };
  if (!res.ok || !data.ok) return { ok: false, projects: [], error: data.error || 'Không tải được danh sách collab.' };
  return { ok: true, projects: data.projects ?? [] };
}

export async function createCollabProject(params: {
  title: string;
  bpm: number;
  mood: string;
  beat?: BeatConfig;
  blocks?: LyricBlock[];
}): Promise<{ ok: boolean; projectId?: string; error?: string }> {
  const res = await fetch('/api/collab/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(params),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; projectId?: string; error?: string };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không tạo được project collab.' };
  return { ok: true, projectId: data.projectId };
}

export async function fetchCollabDetail(projectId: string): Promise<{
  ok: boolean;
  myRole?: string;
  project?: CollabProjectDetail;
  members?: CollabMember[];
  comments?: CollabComment[];
  sharedBeats?: CollabSharedBeat[];
  error?: string;
}> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}`, {
    credentials: 'same-origin',
    cache: 'no-store',
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    myRole?: string;
    project?: CollabProjectDetail;
    members?: CollabMember[];
    comments?: CollabComment[];
    sharedBeats?: CollabSharedBeat[];
    error?: string;
  };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không tải được project.' };
  return { ok: true, ...data };
}

export async function saveCollabProject(
  projectId: string,
  patch: Partial<Pick<CollabProjectDetail, 'title' | 'bpm' | 'mood' | 'beat' | 'blocks'>>,
): Promise<{ ok: boolean; updatedAt?: string; error?: string }> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(patch),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; updatedAt?: string; error?: string };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không lưu được project collab.' };
  return { ok: true, updatedAt: data.updatedAt };
}

export async function addCollabMember(
  projectId: string,
  handle: string,
  role: 'artist' | 'producer' | 'mixer',
): Promise<{ ok: boolean; member?: CollabMember; error?: string }> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}/members`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ handle, role }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; member?: CollabMember; error?: string };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không thêm được thành viên.' };
  return { ok: true, member: data.member };
}

export async function removeCollabMember(projectId: string, userId: string): Promise<boolean> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}/members?userId=${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    credentials: 'same-origin',
  });
  return res.ok;
}

export async function postCollabComment(
  projectId: string,
  payload: { body: string; blockId?: string; blockLabel?: string; quoteText?: string },
): Promise<{ ok: boolean; comment?: CollabComment; error?: string }> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}/comments`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify(payload),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; comment?: CollabComment; error?: string };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không gửi được nhận xét.' };
  return { ok: true, comment: data.comment };
}

export async function shareBeatToCollab(
  projectId: string,
  title: string,
  meta: Record<string, unknown>,
): Promise<{ ok: boolean; sharedBeat?: CollabSharedBeat; error?: string }> {
  const res = await fetch(`/api/collab/${encodeURIComponent(projectId)}/beats`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    credentials: 'same-origin',
    body: JSON.stringify({ title, meta }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; sharedBeat?: CollabSharedBeat; error?: string };
  if (!res.ok || !data.ok) return { ok: false, error: data.error || 'Không chia sẻ được beat.' };
  return { ok: true, sharedBeat: data.sharedBeat };
}
