import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getOrderWithSettings, readDb } from "@/lib/db";
import { toPublicOrder } from "@/lib/orderService";
import { createReceiptPdf, receiptFileName } from "@/lib/receipt";

export const runtime = "nodejs";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const result = await getOrderWithSettings({ id });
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
      "Content-Disposition": `inline; filename="${receiptFileName(result.order.orderNumber, result.settings.storeName)}"`,
      "Cache-Control": "private, no-store, max-age=0",
    },
  });
}
