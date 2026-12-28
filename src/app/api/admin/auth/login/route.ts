import { NextResponse } from "next/server";
import {
  isAdminConfigured,
  setAdminSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { readDb } from "@/lib/db";
import { consumeRateLimit, resetRateLimit } from "@/lib/rateLimit";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 5 * 60 * 1000; // 5 minutes

export async function POST(req: Request) {
  let body: { identifier?: string; password?: string };
  try {
    body = (await req.json()) as { identifier?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const identifier = (body.identifier ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const clientIp =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  const rateKey = `login:${clientIp}:${identifier || "unknown"}`;

  const limit = await consumeRateLimit({
    key: rateKey,
    limit: LOGIN_MAX_ATTEMPTS,
    windowMs: LOGIN_WINDOW_MS,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Please wait ${Math.max(
          1,
          Math.ceil(limit.retryAfterSec / 60)
        )} minute(s) before trying again.`,
      },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  const db = await readDb();
  if (!isAdminConfigured(db.admin)) {
    return NextResponse.json(
      {
        error: "Admin account has not been set up yet. Complete first-run setup first.",
        setupRequired: true,
      },
      { status: 403 }
    );
  }

  const validIdentifiers = [
    db.admin.identifier.toLowerCase(),
    "admin",
    db.admin.identifier.split("@")[0].toLowerCase(),
  ];

  const idOk = validIdentifiers.includes(identifier);
  const passOk = verifyPassword(password, db.admin);

  if (!idOk || !passOk) {
    const locked = limit.remaining === 0;
    return NextResponse.json(
      {
        error: locked
          ? "Account temporarily locked for 5 minutes due to repeated failed attempts."
          : `Invalid credentials. ${limit.remaining} attempt(s) remaining.`,
      },
      {
        status: 401,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  await resetRateLimit(rateKey);
  const expiresAt = await setAdminSessionCookie(db.admin);

  return NextResponse.json({
    ok: true,
    admin: { identifier: db.admin.identifier },
    expiresAt,
  });
}
