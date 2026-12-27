import { NextResponse } from "next/server";
import { getOrderWithSettings } from "@/lib/db";
import { toPublicOrder } from "@/lib/orderService";

export async function GET(
  _req: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const decoded = decodeURIComponent(orderNumber).trim().toLowerCase();
  if (!decoded) {
    return NextResponse.json({ error: "Order number is required." }, { status: 400 });
  }

  const result = await getOrderWithSettings({ orderNumber: decoded });
  if (!result) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  return NextResponse.json({ order: toPublicOrder(result.order) });
}
