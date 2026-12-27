import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { readDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ authenticated: false }, { status: 401 });
  }
  const db = await readDb();
  const unseenOrders = db.orders.filter((o) => !o.seenByAdmin).length;
  const unseenRestockRequests = db.restockRequests.filter(
    (request) => request.status === null
  ).length;
  return NextResponse.json({
    authenticated: true,
    identifier: session.sub,
    expiresAt: session.exp,
    unseenOrders,
    unseenRestockRequests,
  });
}
