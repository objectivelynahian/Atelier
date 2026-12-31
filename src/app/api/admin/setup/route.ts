import { NextResponse } from "next/server";
import { isAdminConfigured } from "@/lib/auth";
import { getAdminAccount } from "@/lib/db";

export async function GET() {
  const account = await getAdminAccount();
  return NextResponse.json({ configured: isAdminConfigured(account) });
}

export async function POST() {
  return NextResponse.json(
    {
      error:
        "Web-based admin setup is disabled. Run `bun run admin:create` from the CLI, or contact the site administrator.",
    },
    { status: 410 }
  );
}
