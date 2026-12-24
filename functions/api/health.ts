import { json, type Env } from './_shared';

export const onRequestGet: PagesFunction<Env> = async ({ env }) => {
  return json({
    ok: true,
    service: 'barlab',
    bindings: {
      d1: Boolean(env.DB),
      kv: Boolean(env.BARLAB_KV),
      r2: Boolean(env.BARLAB_R2),
      ai: Boolean(env.AI),
      magicEmail: Boolean(env.RESEND_API_KEY),
    },
    time: new Date().toISOString(),
  });
};
