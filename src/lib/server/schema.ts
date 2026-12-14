/**
 * Single authoritative D1 / SQLite DDL matching migrations/0001_init.sql.
 * Used for safe idempotent runtime bootstrap on fresh Cloudflare D1 bindings.
 */
export const SCHEMA_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS songs (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT '中文' CHECK (language IN ('中文', '英语', '日语', '其他')),
    status TEXT NOT NULL DEFAULT 'ready' CHECK (status IN ('ready', 'learning', 'resting')),
    tags TEXT NOT NULL DEFAULT '[]',
    note TEXT NOT NULL DEFAULT '',
    is_public INTEGER NOT NULL DEFAULT 1 CHECK (is_public IN (0, 1)),
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_songs_public_created ON songs (is_public, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS requests (
    id TEXT PRIMARY KEY,
    song_title TEXT NOT NULL,
    artist TEXT NOT NULL DEFAULT '',
    language TEXT NOT NULL DEFAULT '其他' CHECK (language IN ('中文', '英语', '日语', '其他')),
    message TEXT NOT NULL DEFAULT '',
    requester_name TEXT NOT NULL DEFAULT '',
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'refused')),
    matched_song_id TEXT REFERENCES songs (id) ON DELETE SET NULL,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE INDEX IF NOT EXISTS idx_requests_status_created ON requests (status, created_at DESC)`,
  `CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS site_assets (
    key TEXT PRIMARY KEY CHECK (key IN ('avatar', 'banner')),
    mime_type TEXT NOT NULL,
    data_base64 TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    client_key TEXT PRIMARY KEY,
    request_count INTEGER NOT NULL DEFAULT 1,
    reset_at INTEGER NOT NULL
  )`
] as const;
