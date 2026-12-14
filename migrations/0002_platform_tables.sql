-- Platform tables the site's own Worker serves: the contact form inbox the
-- owner's Studio reads, the page-event log, and the per-visitor rate-limit
-- buckets. Schemas per .shipsite/plan/owner-accounts.md.
CREATE TABLE IF NOT EXISTS shipsite_contact_messages (
  id TEXT PRIMARY KEY,
  path TEXT,
  payload TEXT,
  created_at TEXT
);
CREATE TABLE IF NOT EXISTS shipsite_events (
  id TEXT PRIMARY KEY,
  name TEXT,
  path TEXT,
  props TEXT,
  occurred_at TEXT,
  sid TEXT
);
CREATE TABLE IF NOT EXISTS rate_limits (
  bucket TEXT NOT NULL,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (bucket, window_start)
);
