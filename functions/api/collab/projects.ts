import { getSession, json, type Env } from '../_shared';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  const res = await env.DB.prepare(
    `SELECT p.id, p.owner_id, p.title, p.bpm, p.mood, p.updated_at, m.role as my_role,
            (SELECT COUNT(*) FROM collab_members cm WHERE cm.project_id = p.id) as member_count,
            (SELECT COUNT(*) FROM collab_comments cc WHERE cc.project_id = p.id) as comment_count
     FROM collab_projects p
     INNER JOIN collab_members m ON m.project_id = p.id AND m.user_id = ?
     WHERE p.deleted_at IS NULL
     ORDER BY p.updated_at DESC
     LIMIT 100`,
  )
    .bind(active.session.userId)
    .all<{
      id: string;
      owner_id: string;
      title: string;
      bpm: number;
      mood: string;
      updated_at: string;
      my_role: string;
      member_count: number;
      comment_count: number;
    }>();

  return json({
    ok: true,
    projects: (res.results ?? []).map((r) => ({
      id: r.id,
      ownerId: r.owner_id,
      title: r.title,
      bpm: r.bpm,
      mood: r.mood,
      updatedAt: r.updated_at,
      myRole: r.my_role,
      memberCount: r.member_count,
      commentCount: r.comment_count,
    })),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) return json({ error: 'Chưa đăng nhập.' }, { status: 401 });

  let body: {
    title?: string;
    bpm?: number;
    mood?: string;
    beat?: unknown;
    blocks?: unknown[];
  };
  try {
    body = (await request.json()) as typeof body;
  } catch {
    body = {};
  }

  const id = `col_${crypto.randomUUID().slice(0, 10)}`;
  const now = new Date().toISOString();
  const title = (body.title ?? '').trim().slice(0, 120) || 'Collab Project mới';
  const bpm = Number.isFinite(body.bpm) ? Math.max(50, Math.min(200, Math.round(body.bpm!))) : 92;
  const mood = (body.mood ?? '').trim().slice(0, 120);
  const beatJson = JSON.stringify(body.beat ?? { kind: 'metronome' });
  const defaultBlocks = [
    {
      id: `blk_${crypto.randomUUID().slice(0, 8)}`,
      type: 'verse',
      label: 'Verse 1',
      assignee: active.session.handle,
      lines: [{ id: `ln_${crypto.randomUUID().slice(0, 8)}`, takes: [{ id: 'tk_1', text: '', createdAt: now }], activeTakeIndex: 0 }],
    },
  ];
  const blocksJson = JSON.stringify(Array.isArray(body.blocks) && body.blocks.length > 0 ? body.blocks : defaultBlocks);

  await env.DB.batch([
    env.DB.prepare(
      `INSERT INTO collab_projects (id, owner_id, title, bpm, mood, beat_json, blocks_json, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(id, active.session.userId, title, bpm, mood, beatJson, blocksJson, now),
    env.DB.prepare(
      `INSERT INTO collab_members (project_id, user_id, handle, display_name, role, joined_at)
       VALUES (?, ?, ?, ?, 'owner', ?)`,
    ).bind(id, active.session.userId, active.session.handle, active.session.displayName || active.session.handle, now),
  ]);

  return json({
    ok: true,
    projectId: id,
  });
};
