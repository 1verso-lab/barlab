import { getSession, json, type Env } from '../_shared';

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  const active = await getSession(request, env);
  if (!active) {
    return json({ authenticated: false, user: null });
  }
  return json({
    authenticated: true,
    user: {
      id: active.session.userId,
      handle: active.session.handle,
    },
  });
};
