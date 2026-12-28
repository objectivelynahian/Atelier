import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { deleteAllRestockRequests } from "@/lib/db";

export async function DELETE() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await deleteAllRestockRequests();

  return NextResponse.json({ ok: true, count });
}
