import { isIP } from "node:net";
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

function normalizeIp(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  // Remove brackets around IPv6 literals, e.g. `[2001:db8::1]`.
  const unwrapped =
    trimmed.startsWith("[") && trimmed.endsWith("]")
      ? trimmed.slice(1, -1)
      : trimmed;
  return isIP(unwrapped) ? unwrapped : null;
}

/**
 * Prefer the platform-set `x-real-ip`; otherwise take the first valid IP from
 * `x-forwarded-for`. Values are validated so attacker-controlled header text
 * cannot become an arbitrary rate-limit key. Falls back to a shared bucket.
 */
export function getClientIp(req: Request): string {
  const realIp = normalizeIp(req.headers.get("x-real-ip"));
  if (realIp) return realIp;

  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    for (const part of forwarded.split(",")) {
      const ip = normalizeIp(part);
      if (ip) return ip;
    }
  }
  return "unknown";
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
  if (Math.random() < 0.05) {
    await getPool()
      .query("DELETE FROM rate_limits WHERE reset_at <= now()")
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
