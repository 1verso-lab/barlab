import { getSession, json, normalizeHandle, type Env } from '../../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const me = await env.DB.prepare('SELECT role FROM collab_members WHERE project_id = ? AND user_id = ?')
    .bind(projectId, active.session.userId)
    .first<{ role: string }>();
  if (!me) return json({ error: 'Không có quyền.' }, { status: 403 });

  let body: { handle?: string; role?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const handle = normalizeHandle(body.handle ?? '').replace(/^@/, '');
  const role = ['artist', 'producer', 'mixer'].includes(body.role ?? '') ? body.role! : 'artist';

  const targetUser = await env.DB.prepare('SELECT id, handle, display_name FROM users WHERE handle = ?')
    .bind(handle)
    .first<{ id: string; handle: string; display_name: string | null }>();
  if (!targetUser) {
    return json({ error: `Không tìm thấy tài khoản @${handle} trong BarLab.` }, { status: 404 });
  }

  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO collab_members (project_id, user_id, handle, display_name, role, joined_at)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(project_id, user_id) DO UPDATE SET role = excluded.role`,
  )
    .bind(projectId, targetUser.id, targetUser.handle, targetUser.display_name || targetUser.handle, role, now)
    .run();

  return json({
    ok: true,
    member: {
      userId: targetUser.id,
      handle: targetUser.handle,
      displayName: targetUser.display_name || targetUser.handle,
      role,
      joinedAt: now,
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const targetUserId = new URL(request.url).searchParams.get('userId') || '';
  if (!targetUserId) return json({ error: 'Thiếu userId.' }, { status: 400 });

  const me = await env.DB.prepare('SELECT role FROM collab_members WHERE project_id = ? AND user_id = ?')
    .bind(projectId, active.session.userId)
    .first<{ role: string }>();
  if (!me || (me.role !== 'owner' && targetUserId !== active.session.userId)) {
    return json({ error: 'Không có quyền gỡ thành viên.' }, { status: 403 });
  }

  await env.DB.prepare('DELETE FROM collab_members WHERE project_id = ? AND user_id = ? AND role != ?')
    .bind(projectId, targetUserId, 'owner')
    .run();
  return json({ ok: true });
};
