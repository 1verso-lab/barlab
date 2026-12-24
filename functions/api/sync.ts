import { getSession, json, logEvent, type Env } from './_shared';

interface SyncSongPayload {
  id: string;
  title: string;
  bpm: number;
  mood?: string;
  updatedAt: string;
  deletedAt?: string | null;
  [key: string]: unknown;
}

interface SyncPunchlinePayload {
  id: string;
  text: string;
  note?: string;
  tags: string[];
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

interface SyncBeatPayload {
  id: string;
  title: string;
  createdAt?: string;
  updatedAt?: string;
  deletedAt?: string | null;
  [key: string]: unknown;
}

export const onRequestGet: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  const userId = active.session.userId;
  const songsRes = await env.DB.prepare(
    'SELECT payload_json, updated_at, deleted_at FROM songs WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200',
  )
    .bind(userId)
    .all<{ payload_json: string; updated_at: string; deleted_at: string | null }>();

  const punchRes = await env.DB.prepare(
    'SELECT id, text, note, tags_json, created_at, updated_at, deleted_at FROM punchlines WHERE user_id = ? ORDER BY updated_at DESC LIMIT 500',
  )
    .bind(userId)
    .all<{
      id: string;
      text: string;
      note: string | null;
      tags_json: string;
      created_at: string;
      updated_at: string;
      deleted_at: string | null;
    }>();

  const beatsRes = await env.DB.prepare(
    'SELECT payload_json, updated_at, deleted_at FROM beats WHERE user_id = ? ORDER BY updated_at DESC LIMIT 200',
  )
    .bind(userId)
    .all<{ payload_json: string; updated_at: string; deleted_at: string | null }>();

  const memosRes = await env.DB.prepare(
    'SELECT key, song_id, block_id, label, content_type, duration_ms, size_bytes, created_at FROM voice_memos WHERE user_id = ? ORDER BY created_at DESC LIMIT 200',
  )
    .bind(userId)
    .all<{
      key: string;
      song_id: string;
      block_id: string | null;
      label: string;
      content_type: string;
      duration_ms: number;
      size_bytes: number;
      created_at: string;
    }>();

  const songs = (songsRes.results ?? [])
    .filter((r) => !r.deleted_at)
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as SyncSongPayload;
      } catch {
        return null;
      }
    })
    .filter((x): x is SyncSongPayload => x !== null);

  const punchlines = (punchRes.results ?? [])
    .filter((r) => !r.deleted_at)
    .map((r) => ({
      id: r.id,
      text: r.text,
      note: r.note ?? '',
      tags: JSON.parse(r.tags_json || '[]') as string[],
      createdAt: r.created_at,
      updatedAt: r.updated_at,
    }));

  const beats = (beatsRes.results ?? [])
    .filter((r) => !r.deleted_at)
    .map((r) => {
      try {
        return JSON.parse(r.payload_json) as SyncBeatPayload;
      } catch {
        return null;
      }
    })
    .filter((x): x is SyncBeatPayload => x !== null);

  const memos = (memosRes.results ?? []).map((m) => ({
    key: m.key,
    songId: m.song_id,
    blockId: m.block_id ?? undefined,
    label: m.label,
    contentType: m.content_type,
    durationMs: m.duration_ms,
    sizeBytes: m.size_bytes,
    createdAt: m.created_at,
  }));

  return json({
    ok: true,
    songs,
    punchlines,
    beats,
    memos,
    syncedAt: new Date().toISOString(),
  });
};

export const onRequestPost: PagesFunction<Env> = async ({ request, env }) => {
  if (!env.DB || !env.BARLAB_KV) {
    return json({ error: 'Cloudflare D1 / KV chưa được kết nối.' }, { status: 503 });
  }
  const active = await getSession(request, env);
  if (!active) {
    return json({ error: 'Chưa đăng nhập.' }, { status: 401 });
  }

  let body: {
    songs?: SyncSongPayload[];
    punchlines?: SyncPunchlinePayload[];
    beats?: SyncBeatPayload[];
  };
  try {
    body = (await request.json()) as {
      songs?: SyncSongPayload[];
      punchlines?: SyncPunchlinePayload[];
      beats?: SyncBeatPayload[];
    };
  } catch {
    return json({ error: 'Dữ liệu JSON không hợp lệ.' }, { status: 400 });
  }

  const userId = active.session.userId;
  const statements: D1PreparedStatement[] = [];

  for (const song of (body.songs ?? []).slice(0, 100)) {
    if (!song.id || !song.updatedAt) continue;
    statements.push(
      env.DB.prepare(
        `INSERT INTO songs (id, user_id, title, bpm, mood, payload_json, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           bpm = excluded.bpm,
           mood = excluded.mood,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE songs.user_id = excluded.user_id AND excluded.updated_at >= songs.updated_at`,
      ).bind(
        String(song.id),
        userId,
        String(song.title || 'Chưa đặt tên'),
        Number.isFinite(song.bpm) ? Math.round(song.bpm) : 92,
        song.mood ? String(song.mood) : null,
        JSON.stringify(song),
        String(song.updatedAt),
        song.deletedAt ? String(song.deletedAt) : null,
      ),
    );
  }

  for (const p of (body.punchlines ?? []).slice(0, 300)) {
    if (!p.id || !p.updatedAt) continue;
    statements.push(
      env.DB.prepare(
        `INSERT INTO punchlines (id, user_id, text, note, tags_json, created_at, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           text = excluded.text,
           note = excluded.note,
           tags_json = excluded.tags_json,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE punchlines.user_id = excluded.user_id AND excluded.updated_at >= punchlines.updated_at`,
      ).bind(
        String(p.id),
        userId,
        String(p.text || ''),
        p.note ? String(p.note) : null,
        JSON.stringify(Array.isArray(p.tags) ? p.tags : []),
        String(p.createdAt || p.updatedAt),
        String(p.updatedAt),
        p.deletedAt ? String(p.deletedAt) : null,
      ),
    );
  }

  for (const b of (body.beats ?? []).slice(0, 150)) {
    if (!b.id) continue;
    const updatedAt = String(b.updatedAt || b.createdAt || new Date().toISOString());
    statements.push(
      env.DB.prepare(
        `INSERT INTO beats (id, user_id, title, payload_json, updated_at, deleted_at)
         VALUES (?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           title = excluded.title,
           payload_json = excluded.payload_json,
           updated_at = excluded.updated_at,
           deleted_at = excluded.deleted_at
         WHERE beats.user_id = excluded.user_id AND excluded.updated_at >= beats.updated_at`,
      ).bind(
        String(b.id),
        userId,
        String(b.title || 'Beat'),
        JSON.stringify({ ...b, updatedAt }),
        updatedAt,
        b.deletedAt ? String(b.deletedAt) : null,
      ),
    );
  }

  try {
    if (statements.length > 0) {
      await env.DB.batch(statements);
    }
    logEvent('info', 'sync.push', {
      userId,
      songs: body.songs?.length ?? 0,
      punchlines: body.punchlines?.length ?? 0,
      beats: body.beats?.length ?? 0,
    });
    return json({
      ok: true,
      syncedAt: new Date().toISOString(),
      counts: {
        songs: body.songs?.length ?? 0,
        punchlines: body.punchlines?.length ?? 0,
        beats: body.beats?.length ?? 0,
      },
    });
  } catch (err) {
    logEvent('error', 'sync.push_error', { message: String(err) });
    return json({ error: 'Không thể đồng bộ lên D1.' }, { status: 500 });
  }
};
