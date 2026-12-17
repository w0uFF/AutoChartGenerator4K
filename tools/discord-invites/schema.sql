CREATE TABLE IF NOT EXISTS links (
  token_hash TEXT PRIMARY KEY NOT NULL,
  code_hash TEXT UNIQUE,
  discord_user TEXT UNIQUE,
  expires_at INTEGER NOT NULL,
  lobby_code TEXT,
  lobby_until INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS links_expiry ON links(expires_at);
