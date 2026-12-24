import { getSession, json, type Env } from '../_shared';

async function isMember(env: Env, projectId: string, userId: string): Promise<{ role: string } | null> {
  if (!env.DB) return null;
  return env.DB.prepare('SELECT role FROM collab_members WHERE project_id = ? AND user_id = ?')
    .bind(projectId, userId)
    .first<{ role: string }>();
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const member = await isMember(env, projectId, active.session.userId);
  if (!member) return json({ error: 'Bạn không có quyền truy cập project này.' }, { status: 403 });

  const project = await env.DB.prepare(
    'SELECT id, owner_id, title, bpm, mood, beat_json, blocks_json, updated_at FROM collab_projects WHERE id = ? AND deleted_at IS NULL',
  )
    .bind(projectId)
    .first<{
      id: string;
      owner_id: string;
      title: string;
      bpm: number;
      mood: string;
      beat_json: string;
      blocks_json: string;
      updated_at: string;
    }>();

  if (!project) return json({ error: 'Không tìm thấy project.' }, { status: 404 });

  const [membersRes, commentsRes, beatsRes] = await Promise.all([
    env.DB.prepare(
      'SELECT user_id, handle, display_name, role, joined_at FROM collab_members WHERE project_id = ? ORDER BY joined_at ASC',
    )
      .bind(projectId)
      .all<{ user_id: string; handle: string; display_name: string; role: string; joined_at: string }>(),
    env.DB.prepare(
      'SELECT id, user_id, handle, display_name, block_id, block_label, quote_text, body, created_at FROM collab_comments WHERE project_id = ? ORDER BY created_at ASC LIMIT 300',
    )
      .bind(projectId)
      .all<{
        id: string;
        user_id: string;
        handle: string;
        display_name: string;
        block_id: string | null;
        block_label: string | null;
        quote_text: string | null;
        body: string;
        created_at: string;
      }>(),
    env.DB.prepare(
      'SELECT id, uploader_handle, title, meta_json, created_at FROM collab_beats WHERE project_id = ? ORDER BY created_at DESC LIMIT 50',
    )
      .bind(projectId)
      .all<{ id: string; uploader_handle: string; title: string; meta_json: string; created_at: string }>(),
  ]);

  return json({
    ok: true,
    myRole: member.role,
    project: {
      id: project.id,
      ownerId: project.owner_id,
      title: project.title,
      bpm: project.bpm,
      mood: project.mood,
      beat: JSON.parse(project.beat_json || '{}'),
      blocks: JSON.parse(project.blocks_json || '[]'),
      updatedAt: project.updated_at,
    },
    members: (membersRes.results ?? []).map((m) => ({
      userId: m.user_id,
      handle: m.handle,
      displayName: m.display_name,
      role: m.role,
      joinedAt: m.joined_at,
    })),
    comments: (commentsRes.results ?? []).map((c) => ({
      id: c.id,
      userId: c.user_id,
      handle: c.handle,
      displayName: c.display_name,
      blockId: c.block_id ?? undefined,
      blockLabel: c.block_label ?? undefined,
      quoteText: c.quote_text ?? undefined,
      body: c.body,
      createdAt: c.created_at,
    })),
    sharedBeats: (beatsRes.results ?? []).map((b) => ({
      id: b.id,
      uploaderHandle: b.uploader_handle,
      title: b.title,
      meta: JSON.parse(b.meta_json || '{}'),
      createdAt: b.created_at,
    })),
  });
};

export const onRequestPatch: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const member = await isMember(env, projectId, active.session.userId);
  if (!member) return json({ error: 'Không có quyền sửa project này.' }, { status: 403 });

  let body: { title?: string; bpm?: number; mood?: string; beat?: unknown; blocks?: unknown[] };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const cur = await env.DB.prepare(
    'SELECT title, bpm, mood, beat_json, blocks_json FROM collab_projects WHERE id = ? AND deleted_at IS NULL',
  )
    .bind(projectId)
    .first<{ title: string; bpm: number; mood: string; beat_json: string; blocks_json: string }>();
  if (!cur) return json({ error: 'Không tìm thấy project.' }, { status: 404 });

  const now = new Date().toISOString();
  await env.DB.prepare(
    'UPDATE collab_projects SET title = ?, bpm = ?, mood = ?, beat_json = ?, blocks_json = ?, updated_at = ? WHERE id = ?',
  )
    .bind(
      body.title !== undefined ? String(body.title).trim().slice(0, 120) || cur.title : cur.title,
      body.bpm !== undefined && Number.isFinite(body.bpm) ? Math.max(50, Math.min(200, Math.round(body.bpm))) : cur.bpm,
      body.mood !== undefined ? String(body.mood).slice(0, 120) : cur.mood,
      body.beat !== undefined ? JSON.stringify(body.beat) : cur.beat_json,
      body.blocks !== undefined ? JSON.stringify(body.blocks) : cur.blocks_json,
      now,
      projectId,
    )
    .run();

  return json({ ok: true, updatedAt: now });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const member = await isMember(env, projectId, active.session.userId);
  if (!member || member.role !== 'owner') {
    return json({ error: 'Chỉ chủ project mới được xóa.' }, { status: 403 });
  }

  await env.DB.prepare('UPDATE collab_projects SET deleted_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), projectId)
    .run();
  return json({ ok: true });
};
