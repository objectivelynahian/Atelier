import { NextResponse } from "next/server";
import {
  getAdminSession,
  hashPassword,
  setAdminSessionCookie,
  verifyPassword,
} from "@/lib/auth";
import { mutateDb } from "@/lib/db";

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { currentPassword?: string; newPassword?: string };
  try {
    body = (await req.json()) as {
      currentPassword?: string;
      newPassword?: string;
    };
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const currentPassword = body.currentPassword ?? "";
  const newPassword = body.newPassword ?? "";

  if (newPassword.length < 8) {
    return NextResponse.json(
      { error: "New password must be at least 8 characters." },
      { status: 400 }
    );
  }

  try {
    const updatedAccount = await mutateDb((db) => {
      if (!verifyPassword(currentPassword, db.admin)) {
        throw new Error("Current password is incorrect.");
      }
      const { hash, salt } = hashPassword(newPassword);
      db.admin.passwordHash = hash;
      db.admin.salt = salt;
      return { ...db.admin };
    });
    // All previously issued tokens embed the old credential version and are
    // now rejected. Issue a fresh cookie so the current session stays signed in.
    await setAdminSessionCookie(updatedAccount);
    return NextResponse.json({ ok: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to update password.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
