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

  let body: { body?: string; blockId?: string; blockLabel?: string; quoteText?: string };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    return json({ error: 'JSON không hợp lệ.' }, { status: 400 });
  }

  const text = (body.body ?? '').trim().slice(0, 1000);
  if (!text) return json({ error: 'Nội dung nhận xét trống.' }, { status: 400 });

  const id = `cmt_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    `INSERT INTO collab_comments (id, project_id, user_id, handle, display_name, block_id, block_label, quote_text, body, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      projectId,
      active.session.userId,
      active.session.handle,
      active.session.displayName || active.session.handle,
      body.blockId || null,
      body.blockLabel ? body.blockLabel.slice(0, 60) : null,
      body.quoteText ? body.quoteText.slice(0, 240) : null,
      text,
      now,
    )
    .run();

  return json({
    ok: true,
    comment: {
      id,
      userId: active.session.userId,
      handle: active.session.handle,
      displayName: active.session.displayName || active.session.handle,
      blockId: body.blockId,
      blockLabel: body.blockLabel,
      quoteText: body.quoteText,
      body: text,
      createdAt: now,
    },
  });
};

export const onRequestDelete: PagesFunction<Env> = async ({ request, env, params }) => {
  if (!env.DB || !env.BARLAB_KV) return json({ error: 'D1/KV chưa sẵn sàng.' }, { status: 503 });
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const projectId = String(params.id || '');
  const commentId = new URL(request.url).searchParams.get('commentId') || '';
  if (!commentId) return json({ error: 'Thiếu commentId.' }, { status: 400 });

  await env.DB.prepare('DELETE FROM collab_comments WHERE id = ? AND project_id = ? AND user_id = ?')
    .bind(commentId, projectId, active.session.userId)
    .run();
  return json({ ok: true });
};
