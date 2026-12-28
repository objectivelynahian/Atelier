import { NextResponse } from "next/server";
import { getOrderWithSettings } from "@/lib/db";
import { toPublicOrder, verifyOrderAccessToken } from "@/lib/orderService";

export async function GET(
  req: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const decoded = decodeURIComponent(orderNumber).trim().toLowerCase();
  if (!decoded) {
    return NextResponse.json({ error: "Order number is required." }, { status: 400 });
  }

  const url = new URL(req.url);
  const token =
    url.searchParams.get("token") ?? req.headers.get("x-order-token");
  if (!token) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const result = await getOrderWithSettings({ orderNumber: decoded });
  if (
    !result ||
    !verifyOrderAccessToken(token, result.order.accessTokenHash)
  ) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  return NextResponse.json({ order: toPublicOrder(result.order) });
}
