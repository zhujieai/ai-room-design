-- Sign-in tables the site's own Worker serves (Google OAuth): the account row,
-- its sessions, and the short-lived OAuth state nonces. The metering tables
-- (usage_counters, renders) live in 0001.
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  google_sub TEXT UNIQUE,
  email TEXT,
  name TEXT,
  picture TEXT,
  tier TEXT NOT NULL DEFAULT 'free',
  created_at INTEGER
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  created_at INTEGER,
  expires_at INTEGER
);
CREATE TABLE IF NOT EXISTS oauth_states (
  state TEXT PRIMARY KEY,
  return_to TEXT,
  created_at INTEGER
);
