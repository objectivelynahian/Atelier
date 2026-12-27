import { NextResponse } from "next/server";
import { getOrderWithSettings, readDb } from "@/lib/db";
import { toPublicOrder } from "@/lib/orderService";
import { createReceiptPdf, receiptFileName } from "@/lib/receipt";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  context: { params: Promise<{ orderNumber: string }> }
) {
  const { orderNumber } = await context.params;
  const decoded = decodeURIComponent(orderNumber).trim().toLowerCase();
  if (!decoded) {
    return NextResponse.json(
      { error: "Order number is required." },
      { status: 400 }
    );
  }

  const result = await getOrderWithSettings({ orderNumber: decoded });
  if (!result) {
    return NextResponse.json({ error: "Order not found." }, { status: 404 });
  }

  const db = await readDb();
  const pdf = await createReceiptPdf({
    order: toPublicOrder(result.order),
    settings: result.settings,
    baseUrl: new URL(req.url).origin,
    logoSrc: db.homepage.logoSrc,
  });

  return new NextResponse(Buffer.from(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `inline; filename="${receiptFileName(result.order.orderNumber)}"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
