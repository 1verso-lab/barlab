import { getSession, json, type Env } from '../_shared';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  let hasUsers = true;
  if (env.DB) {
    try {
      const row = await env.DB.prepare('SELECT COUNT(*) as cnt FROM users').first<{ cnt: number }>();
      hasUsers = (row?.cnt ?? 0) > 0;
    } catch {
      hasUsers = true;
    }
  }

  const active = await getSession(request, env);
  if (!active) {
    return json({ authenticated: false, user: null, hasUsers });
  }
  return json({
    authenticated: true,
    hasUsers,
    user: {
      id: active.session.userId,
      handle: active.session.handle,
      displayName: active.session.displayName || active.session.handle,
      role: active.session.role || 'member',
    },
  });
};
