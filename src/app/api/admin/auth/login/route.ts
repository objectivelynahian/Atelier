import { NextResponse } from "next/server";
import {
  isAdminConfigured,
  setAdminSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { getAdminAccount } from "@/lib/db";
import {
  consumeRateLimit,
  getClientIp,
  resetRateLimit,
} from "@/lib/rateLimit";

const LOGIN_MAX_ATTEMPTS = 5;
const LOGIN_WINDOW_MS = 5 * 60 * 1000; // 5 minutes
const MAX_LOGIN_IDENTIFIER_LENGTH = 254;
const MAX_LOGIN_PASSWORD_LENGTH = 1024;

export async function POST(req: Request) {
  let body: { identifier?: string; password?: string };
  try {
    body = (await req.json()) as { identifier?: string; password?: string };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const identifier = (body.identifier ?? "").trim().toLowerCase();
  const password = body.password ?? "";
  const clientIp = getClientIp(req);
  const rateKey = `login:${clientIp}`;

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

  if (
    identifier.length > MAX_LOGIN_IDENTIFIER_LENGTH ||
    password.length > MAX_LOGIN_PASSWORD_LENGTH
  ) {
    return NextResponse.json(
      { error: "Invalid credentials." },
      { status: 401 }
    );
  }

  const account = await getAdminAccount();
  if (!account || !isAdminConfigured(account)) {
    return NextResponse.json(
      {
        error:
          "Admin account is not configured. Run `bun run admin:create` from the CLI, or contact the site administrator.",
        setupRequired: true,
      },
      { status: 403 }
    );
  }

  const validIdentifiers = [
    account.identifier.toLowerCase(),
    "admin",
    account.identifier.split("@")[0].toLowerCase(),
  ];

  const idOk = validIdentifiers.includes(identifier);
  const passOk = verifyPassword(password, account);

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
  const expiresAt = await setAdminSessionCookie(account);

  return NextResponse.json({
    ok: true,
    admin: { identifier: account.identifier },
    expiresAt,
  });
}
