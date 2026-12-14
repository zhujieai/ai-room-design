// D1 helpers: the render allowance counters (usage_counters, contract table)
// and fixed-window rate-limit buckets (rate_limits) shared by the render and
// contact routes.

export async function incrementUsage(db, id, period) {
  await db
    .prepare(
      "INSERT INTO usage_counters (visitor_or_account_id, period, count) VALUES (?1, ?2, 1) " +
        "ON CONFLICT (visitor_or_account_id, period) DO UPDATE SET count = count + 1"
    )
    .bind(id, period)
    .run();
}

export async function usageCount(db, id, period) {
  const row = await db
    .prepare("SELECT count FROM usage_counters WHERE visitor_or_account_id = ?1 AND period = ?2")
    .bind(id, period)
    .first();
  return row ? row.count : 0;
}

/** Counts one hit in the current fixed window; {allowed:false, retryAfter} past `limit`. */
export async function rateHit(db, bucket, limit, windowSeconds) {
  const now = Math.floor(Date.now() / 1000);
  const window = Math.floor(now / windowSeconds) * windowSeconds;
  const row = await db
    .prepare("SELECT count FROM rate_limits WHERE bucket = ?1 AND window_start = ?2")
    .bind(bucket, window)
    .first();
  if (row && row.count >= limit) return { allowed: false, retryAfter: window + windowSeconds - now };
  await db
    .prepare(
      "INSERT INTO rate_limits (bucket, window_start, count) VALUES (?1, ?2, 1) " +
        "ON CONFLICT (bucket, window_start) DO UPDATE SET count = count + 1"
    )
    .bind(bucket, window)
    .run();
  return { allowed: true };
}
