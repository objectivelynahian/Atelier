import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getHomepageLogoSrc, getOrderWithSettings } from "@/lib/db";
import { toPublicOrder } from "@/lib/orderService";
import { consumeRateLimit, getClientIp } from "@/lib/rateLimit";
import { createReceiptPdf, receiptFileName } from "@/lib/receipt";

export const runtime = "nodejs";

const ADMIN_RECEIPT_RATE_LIMIT = 60;
const ADMIN_RECEIPT_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const ip = getClientIp(req);
  const limit = await consumeRateLimit({
    key: `admin-receipt:${ip}`,
    limit: ADMIN_RECEIPT_RATE_LIMIT,
    windowMs: ADMIN_RECEIPT_RATE_WINDOW_MS,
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

  const { id } = await context.params;
  const result = await getOrderWithSettings({ id });
  if (!result) {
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
