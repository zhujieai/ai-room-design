-- Render metering + metadata (backend-contract.md migrations 0001/0002,
-- plus an error column so GET /api/render/:id can return the contract's
-- "error" field without a second table).
CREATE TABLE IF NOT EXISTS usage_counters (
  visitor_or_account_id TEXT NOT NULL,
  period TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (visitor_or_account_id, period)
);
CREATE TABLE IF NOT EXISTS renders (
  render_id TEXT PRIMARY KEY,
  style TEXT NOT NULL,
  status TEXT NOT NULL,
  result_key TEXT,
  original_key TEXT,
  owner_id TEXT,
  created_at INTEGER NOT NULL,
  error TEXT
);
CREATE INDEX IF NOT EXISTS idx_renders_owner ON renders(owner_id, created_at);
