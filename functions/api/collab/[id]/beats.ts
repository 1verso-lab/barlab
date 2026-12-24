import { getSession, json, type Env } from '../../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const me = await env.DB.prepare('SELECT role FROM collab_members WHERE project_id = ? AND user_id = ?')
    .bind(projectId, active.session.userId)
    .first<{ role: string }>();
  if (!me) return json({ error: 'Không có quyền.' }, { status: 403 });

  let body: { title?: string; meta?: Record<string, unknown> };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const title = (body.title ?? '').trim().slice(0, 120) || 'Beat';
  const id = `cbt_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();

  await env.DB.prepare(
    `INSERT INTO collab_beats (id, project_id, uploader_handle, title, meta_json, created_at)
     VALUES (?, ?, ?, ?, ?, ?)`,
  )
    .bind(id, projectId, active.session.handle, title, JSON.stringify(body.meta ?? {}), now)
    .run();

  return json({
    ok: true,
    sharedBeat: {
      id,
      uploaderHandle: active.session.handle,
      title,
      meta: body.meta ?? {},
      createdAt: now,
    },
  });
};
