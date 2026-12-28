import crypto from "node:crypto";
import { cookies } from "next/headers";
import type { AdminAccount } from "@/types/store";

export const SESSION_COOKIE_NAME = "atelier_admin_session";
const SESSION_TTL_MS = 12 * 60 * 60 * 1000; // 12 hours
const MIN_SESSION_SECRET_LENGTH = 32;

function resolveSessionSecret(): string {
  const configured = process.env.SESSION_SECRET?.trim();
  if (configured && configured.length >= MIN_SESSION_SECRET_LENGTH) {
    return configured;
  }
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      `SESSION_SECRET must be set to a random string of at least ${MIN_SESSION_SECRET_LENGTH} characters in production.`
    );
  }
  return configured || "atelier-local-dev-secret-change-in-production";
}

const SESSION_SECRET = resolveSessionSecret();

/* ------------------------------------------------------------------ */
/* Password hashing (Node crypto.scryptSync)                           */
/* ------------------------------------------------------------------ */

export function hashPassword(password: string, salt?: string): {
  hash: string;
  salt: string;
} {
  const useSalt = salt || crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, useSalt, 64).toString("hex");
  return { hash: derived, salt: useSalt };
}

export function verifyPassword(
  password: string,
  account: AdminAccount
): boolean {
  const derived = crypto
    .scryptSync(password, account.salt, 64)
    .toString("hex");
  const a = Buffer.from(derived, "hex");
  const b = Buffer.from(account.passwordHash, "hex");
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

/* ------------------------------------------------------------------ */
/* Signed HttpOnly session cookie                                      */
/* ------------------------------------------------------------------ */

export interface AdminSessionPayload {
  sub: string;
  iat: number;
  exp: number;
}

function sign(data: string): string {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(data)
    .digest("base64url");
}

export function createSessionToken(identifier: string): {
  token: string;
  expiresAt: number;
} {
  const now = Date.now();
  const payload: AdminSessionPayload = {
    sub: identifier,
    iat: now,
    exp: now + SESSION_TTL_MS,
  };
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString(
    "base64url"
  );
  const sig = sign(encoded);
  return { token: `${encoded}.${sig}`, expiresAt: payload.exp };
}

export function verifySessionToken(
  token: string | undefined | null
): AdminSessionPayload | null {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expected = sign(encoded);
  const a = Buffer.from(sig);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const payload = JSON.parse(
      Buffer.from(encoded, "base64url").toString("utf8")
    ) as AdminSessionPayload;
    if (!payload.sub || typeof payload.exp !== "number") return null;
    if (Date.now() > payload.exp) return null;
    return payload;
  } catch {
    return null;
  }
}

export async function getAdminSession(): Promise<AdminSessionPayload | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function setAdminSessionCookie(identifier: string): Promise<number> {
  const { token, expiresAt } = createSessionToken(identifier);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production" && process.env.ALLOW_HTTP_ADMIN !== "1" ? false : false,
    path: "/",
    expires: new Date(expiresAt),
  });
  return expiresAt;
}

export async function clearAdminSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/* ------------------------------------------------------------------ */
/* Brute-force protection (in-memory rate limit / lockout per key)     */
/* ------------------------------------------------------------------ */

const MAX_ATTEMPTS = 5;
const LOCKOUT_MS = 5 * 60 * 1000; // 5 minutes

interface AttemptRecord {
  count: number;
  lockedUntil: number | null;
}

const attempts = new Map<string, AttemptRecord>();

export function checkLoginLockout(key: string): {
  locked: boolean;
  retryAfterSec: number;
} {
  const rec = attempts.get(key);
  if (!rec || !rec.lockedUntil) return { locked: false, retryAfterSec: 0 };
  const remaining = rec.lockedUntil - Date.now();
  if (remaining <= 0) {
    attempts.delete(key);
    return { locked: false, retryAfterSec: 0 };
  }
  return { locked: true, retryAfterSec: Math.ceil(remaining / 1000) };
}

export function recordFailedLogin(key: string): {
  remainingAttempts: number;
  locked: boolean;
} {
  const rec = attempts.get(key) ?? { count: 0, lockedUntil: null };
  rec.count += 1;
  if (rec.count >= MAX_ATTEMPTS) {
    rec.lockedUntil = Date.now() + LOCKOUT_MS;
    attempts.set(key, rec);
    return { remainingAttempts: 0, locked: true };
  }
  attempts.set(key, rec);
  return { remainingAttempts: MAX_ATTEMPTS - rec.count, locked: false };
}

export function resetLoginAttempts(key: string): void {
  attempts.delete(key);
}
