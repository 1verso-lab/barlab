-- BarLab Migration 0003: Collab Projects, Members, Block Comments & Shared Beat Vault

CREATE TABLE IF NOT EXISTS collab_projects (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL,
  title TEXT NOT NULL,
  bpm INTEGER NOT NULL DEFAULT 92,
  mood TEXT NOT NULL DEFAULT '',
  beat_json TEXT NOT NULL DEFAULT '{}',
  blocks_json TEXT NOT NULL DEFAULT '[]',
  updated_at TEXT NOT NULL,
  deleted_at TEXT,
  FOREIGN KEY (owner_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS collab_members (
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'artist',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (project_id, user_id),
  FOREIGN KEY (project_id) REFERENCES collab_projects(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_collab_members_user ON collab_members(user_id);

CREATE TABLE IF NOT EXISTS collab_comments (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  handle TEXT NOT NULL,
  display_name TEXT NOT NULL,
  block_id TEXT,
  block_label TEXT,
  quote_text TEXT,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES collab_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_collab_comments_project ON collab_comments(project_id, created_at ASC);

CREATE TABLE IF NOT EXISTS collab_beats (
  id TEXT PRIMARY KEY,
  project_id TEXT NOT NULL,
  uploader_handle TEXT NOT NULL,
  title TEXT NOT NULL,
  meta_json TEXT NOT NULL,
  created_at TEXT NOT NULL,
  FOREIGN KEY (project_id) REFERENCES collab_projects(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_collab_beats_project ON collab_beats(project_id, created_at DESC);
