import { NextResponse } from "next/server";
import {
  checkLoginLockout,
  isAdminConfigured,
  recordFailedLogin,
  resetLoginAttempts,
  setAdminSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { readDb } from "@/lib/db";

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
  const rateKey = `${clientIp}:${identifier || "unknown"}`;

  const lock = checkLoginLockout(rateKey);
  if (lock.locked) {
    return NextResponse.json(
      {
        error: `Too many failed attempts. Please wait ${Math.ceil(
          lock.retryAfterSec / 60
        )} minute(s) before trying again.`,
      },
      { status: 429 }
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
    const res = recordFailedLogin(rateKey);
    return NextResponse.json(
      {
        error: res.locked
          ? "Account temporarily locked for 5 minutes due to repeated failed attempts."
          : `Invalid credentials. ${res.remainingAttempts} attempt(s) remaining.`,
      },
      { status: 401 }
    );
  }

  resetLoginAttempts(rateKey);
  const expiresAt = await setAdminSessionCookie(db.admin);

  return NextResponse.json({
    ok: true,
    admin: { identifier: db.admin.identifier },
    expiresAt,
  });
}
