import { ensureSchema, getPool } from "@/lib/db";

export interface RateLimitOptions {
  /** Stable key identifying the caller/action bucket. */
  key: string;
  /** Maximum number of requests allowed in the window. */
  limit: number;
  /** Window length in milliseconds. */
  windowMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  /** Requests left in the current window after this attempt. */
  remaining: number;
  /** Seconds until the window resets. */
  retryAfterSec: number;
}

/** Best-effort client IP from proxy headers; fall back to a shared bucket. */
export function getClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  return req.headers.get("x-real-ip")?.trim() || "unknown";
}

function toDate(value: unknown): Date {
  return value instanceof Date ? value : new Date(String(value));
}

/**
 * Atomically consume one request from a fixed-window rate limit stored in
 * Postgres so limits are shared across all serverless instances.
 */
export async function consumeRateLimit({
  key,
  limit,
  windowMs,
}: RateLimitOptions): Promise<RateLimitResult> {
  await ensureSchema();

  const safeLimit = Math.max(1, Math.floor(limit));
  const safeWindowMs = Math.max(1_000, Math.round(windowMs));

  const result = await getPool().query(
    `INSERT INTO rate_limits (key, count, reset_at)
     VALUES ($1, 1, now() + ($2::double precision * interval '1 millisecond'))
     ON CONFLICT (key) DO UPDATE SET
       count = CASE
         WHEN rate_limits.reset_at <= now() THEN 1
         ELSE rate_limits.count + 1
       END,
       reset_at = CASE
         WHEN rate_limits.reset_at <= now()
           THEN now() + ($2::double precision * interval '1 millisecond')
         ELSE rate_limits.reset_at
       END
     RETURNING count, reset_at`,
    [key, safeWindowMs]
  );

  // Opportunistically prune expired buckets so the table does not grow forever.
  if (Math.random() < 0.01) {
    await getPool()
      .query("DELETE FROM rate_limits WHERE reset_at < now() - interval '1 day'")
      .catch(() => {});
  }

  const row = result.rows[0] as { count: number; reset_at: unknown };
  const count = Number(row.count);
  const resetAt = toDate(row.reset_at);
  const retryAfterSec = Math.max(
    1,
    Math.ceil((resetAt.getTime() - Date.now()) / 1000)
  );

  return {
    allowed: count <= safeLimit,
    remaining: Math.max(0, safeLimit - count),
    retryAfterSec,
  };
}

/** Clear a rate-limit bucket, e.g. after a successful login. */
export async function resetRateLimit(key: string): Promise<void> {
  await ensureSchema();
  await getPool().query("DELETE FROM rate_limits WHERE key = $1", [key]);
}
