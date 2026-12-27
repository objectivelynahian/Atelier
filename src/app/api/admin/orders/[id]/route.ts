import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { OrderStatus, PaymentStatus } from "@/types/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
    seenByAdmin?: boolean;
    note?: string;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const order = await mutateDb((db) => {
    const found = db.orders.find((o) => o.id === id);
    if (!found) return null;

    const now = new Date().toISOString();
    if (body.status && body.status !== found.status) {
      found.status = body.status;
      found.statusHistory.push({ status: body.status, at: now });
      // Auto-mark COD paid when delivered if previously unpaid
      if (
        body.status === "delivered" &&
        found.paymentMethod === "cod" &&
        found.paymentStatus === "unpaid"
      ) {
        found.paymentStatus = "paid";
      }
    }
    if (body.paymentStatus) {
      found.paymentStatus = body.paymentStatus;
    }
    if (typeof body.seenByAdmin === "boolean") {
      found.seenByAdmin = body.seenByAdmin;
    }
    if (typeof body.note === "string") {
      found.note = body.note.trim();
    }
    found.updatedAt = now;
    return found;
  });

  if (!order) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  return NextResponse.json({ order });
}
