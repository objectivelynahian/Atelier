import { NextResponse } from "next/server";
import { getHomepageLogoSrc, getOrderWithSettings } from "@/lib/db";
import { toPublicOrder, verifyOrderAccessToken } from "@/lib/orderService";
import { consumeRateLimit, getClientIp } from "@/lib/rateLimit";
import { createReceiptPdf, receiptFileName } from "@/lib/receipt";

export const runtime = "nodejs";

const RECEIPT_RATE_LIMIT = 30;
const RECEIPT_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function GET(
  req: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const ip = getClientIp(req);
  const limit = await consumeRateLimit({
    key: `receipt:${ip}`,
    limit: RECEIPT_RATE_LIMIT,
    windowMs: RECEIPT_RATE_WINDOW_MS,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many receipt requests. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  const { orderNumber } = await context.params;
  const decoded = decodeURIComponent(orderNumber).trim().toLowerCase();
  if (!decoded) {
    return NextResponse.json(
      { error: "Order number is required." },
      { status: 400 }
    );
  }

  const token = req.headers.get("x-order-token");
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

  const logoSrc = await getHomepageLogoSrc();
  const pdf = await createReceiptPdf({
    order: toPublicOrder(result.order),
    settings: result.settings,
    logoSrc: logoSrc ?? undefined,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptFileName(result.order.orderNumber, result.settings.storeName)}"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
