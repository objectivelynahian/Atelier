import { NextResponse } from "next/server";
import {
  hashPassword,
  isAdminConfigured,
  setAdminSessionCookie,
} from "@/lib/auth";
import { getAdminAccount, mutateDb } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rateLimit";

const MIN_ADMIN_PASSWORD_LENGTH = 10;
const MAX_ADMIN_IDENTIFIER_LENGTH = 254;
const MAX_ADMIN_PASSWORD_LENGTH = 1024;
const SETUP_RATE_LIMIT = 10;
const SETUP_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function GET() {
  const account = await getAdminAccount();
  return NextResponse.json({ configured: isAdminConfigured(account) });
}

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const rateKey = `setup:${ip}`;
  const limit = await consumeRateLimit({
    key: rateKey,
    limit: SETUP_RATE_LIMIT,
    windowMs: SETUP_RATE_WINDOW_MS,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many setup attempts. Please wait and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  const existing = await getAdminAccount();
  if (isAdminConfigured(existing)) {
    return NextResponse.json(
      { error: "Admin account is already configured." },
      { status: 409 }
    );
  }

  let body: { identifier?: string; password?: string; confirmPassword?: string };
  try {
    body = (await req.json()) as {
      identifier?: string;
      password?: string;
      confirmPassword?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  const identifier = (body.identifier ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const confirmPassword = body.confirmPassword;

  if (
    !identifier ||
    identifier.length < 3 ||
    identifier.length > MAX_ADMIN_IDENTIFIER_LENGTH
  ) {
    return NextResponse.json(
      {
        error: `Please provide a valid admin email or username (3-${MAX_ADMIN_IDENTIFIER_LENGTH} characters).`,
      },
      { status: 400 }
    );
  }
  if (
    password.length < MIN_ADMIN_PASSWORD_LENGTH ||
    password.length > MAX_ADMIN_PASSWORD_LENGTH
  ) {
    return NextResponse.json(
      {
        error: `Password must be between ${MIN_ADMIN_PASSWORD_LENGTH} and ${MAX_ADMIN_PASSWORD_LENGTH} characters.`,
      },
      { status: 400 }
    );
  }
  if (confirmPassword !== undefined && password !== confirmPassword) {
    return NextResponse.json(
      { error: "Passwords do not match." },
      { status: 400 }
    );
  }

  const result = await mutateDb((db) => {
    if (isAdminConfigured(db.admin)) {
      return { alreadyConfigured: true as const };
    }
    const { hash, salt } = hashPassword(password);
    db.admin = {
      identifier,
      passwordHash: hash,
      salt,
    };
    return { alreadyConfigured: false as const, account: { ...db.admin } };
  });

  if (result.alreadyConfigured) {
    return NextResponse.json(
      { error: "Admin account is already configured." },
      { status: 409 }
    );
  }

  await resetRateLimit(rateKey);
  const expiresAt = await setAdminSessionCookie(result.account);
  return NextResponse.json(
    {
      ok: true,
      admin: { identifier: result.account.identifier },
      expiresAt,
    },
    { status: 201 }
  );
}
