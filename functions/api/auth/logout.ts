import { buildClearSessionCookie, getSession, json, type Env } from '../_shared';

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  const active = await getSession(request, env);
  if (active && env.BARLAB_KV) {
    await env.BARLAB_KV.delete(`session:${active.token}`);
  }
  return json(
    { ok: true },
    {
      headers: {
        'Set-Cookie': buildClearSessionCookie(request.url),
      },
    },
  );
};
