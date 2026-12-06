-- NameRadar SQLite schema. Applied automatically on startup (idempotent).
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS admin_sessions (
  token_hash  TEXT PRIMARY KEY,           -- sha256 of the bearer token (token itself is never stored)
  created_at  TEXT NOT NULL,
  expires_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS accounts (
  id                  TEXT PRIMARY KEY,
  label               TEXT NOT NULL,
  username            TEXT,
  uuid                TEXT,
  status              TEXT NOT NULL DEFAULT 'pending',   -- pending | connected | expired | error
  ms_refresh_enc      TEXT,                              -- AES-GCM encrypted Microsoft refresh token
  mc_token_enc        TEXT,                              -- AES-GCM encrypted Minecraft access token
  mc_token_expires_at TEXT,
  name_change_allowed INTEGER,                           -- 1/0/NULL (unknown)
  name_changed_at     TEXT,
  last_error          TEXT,
  created_at          TEXT NOT NULL,
  updated_at          TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS oauth_states (
  state       TEXT PRIMARY KEY,
  account_id  TEXT NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
  verifier    TEXT NOT NULL,                             -- PKCE code verifier
  created_at  TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS targets (
  id              TEXT PRIMARY KEY,
  name            TEXT NOT NULL,
  account_id      TEXT REFERENCES accounts(id) ON DELETE SET NULL,
  release_at      TEXT,
  status          TEXT NOT NULL DEFAULT 'pending_approval', -- pending_approval | approved | paused | claimed | failed | removed
  approved_at     TEXT,
  availability    TEXT NOT NULL DEFAULT 'unknown',
  monitoring      TEXT NOT NULL DEFAULT 'idle',
  last_checked_at TEXT,
  latency_ms      INTEGER,
  claim_status    TEXT NOT NULL DEFAULT 'none',
  note            TEXT,
  created_at      TEXT NOT NULL,
  updated_at      TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS targets_name_live ON targets(lower(name)) WHERE status <> 'removed';

CREATE TABLE IF NOT EXISTS discovery (
  name         TEXT PRIMARY KEY COLLATE NOCASE,
  score        INTEGER NOT NULL,
  breakdown    TEXT NOT NULL,            -- JSON
  categories   TEXT NOT NULL,            -- JSON array
  availability TEXT NOT NULL DEFAULT 'unknown',
  release_at   TEXT,
  source       TEXT NOT NULL,
  searches     INTEGER,
  checked_at   TEXT,
  queued       INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS discovery_score ON discovery(score DESC);

CREATE TABLE IF NOT EXISTS claims (
  id            TEXT PRIMARY KEY,
  at            TEXT NOT NULL,
  account_id    TEXT,
  account_label TEXT NOT NULL,
  name          TEXT NOT NULL,
  ok            INTEGER NOT NULL,
  latency_ms    INTEGER,
  http_status   INTEGER,
  message       TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS claims_at ON claims(at DESC);

CREATE TABLE IF NOT EXISTS activity (
  id      TEXT PRIMARY KEY,
  at      TEXT NOT NULL,
  level   TEXT NOT NULL,
  kind    TEXT NOT NULL,
  message TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS activity_at ON activity(at DESC);

CREATE TABLE IF NOT EXISTS request_log (
  at         TEXT NOT NULL,
  endpoint   TEXT NOT NULL,
  status     INTEGER,
  latency_ms INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
