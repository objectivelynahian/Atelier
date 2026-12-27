import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";

export async function DELETE() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const count = await mutateDb((db) => {
    const removed = db.restockRequests.length;
    db.restockRequests = [];
    return removed;
  });

  return NextResponse.json({ ok: true, count });
}
