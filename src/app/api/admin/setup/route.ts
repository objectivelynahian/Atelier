import { NextResponse } from "next/server";
import {
  hashPassword,
  isAdminConfigured,
  setAdminSessionCookie,
} from "@/lib/auth";
import { mutateDb, readDb } from "@/lib/db";

const MIN_ADMIN_PASSWORD_LENGTH = 10;

export async function GET() {
  const db = await readDb();
  return NextResponse.json({ configured: isAdminConfigured(db.admin) });
}

export async function POST(req: Request) {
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

  if (!identifier || identifier.length < 3) {
    return NextResponse.json(
      { error: "Please provide a valid admin email or username (at least 3 characters)." },
      { status: 400 }
    );
  }
  if (password.length < MIN_ADMIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_ADMIN_PASSWORD_LENGTH} characters.` },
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
