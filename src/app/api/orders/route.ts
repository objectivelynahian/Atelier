import { NextResponse } from "next/server";
import {
  createPublicOrder,
  OrderValidationError,
  type PublicOrderInput,
} from "@/lib/orderService";
import { consumeRateLimit, getClientIp } from "@/lib/rateLimit";

const ORDER_RATE_LIMIT = 5;
const ORDER_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = await consumeRateLimit({
    key: `orders:${ip}`,
    limit: ORDER_RATE_LIMIT,
    windowMs: ORDER_RATE_WINDOW_MS,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many order attempts. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  let body: PublicOrderInput;
  try {
    body = (await req.json()) as PublicOrderInput;
  } catch {
    return NextResponse.json({ error: "Invalid request body" }, { status: 400 });
  }

  try {
    const headerKey = req.headers.get("Idempotency-Key");
    const { order, accessToken, deduplicated } = await createPublicOrder(
      body,
      headerKey
    );
    return NextResponse.json(
      { order, accessToken, deduplicated },
      { status: deduplicated ? 200 : 201 }
    );
  } catch (err) {
    if (err instanceof OrderValidationError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    console.error("Order creation failed", err);
    return NextResponse.json(
      { error: "Failed to place order. Please try again." },
      { status: 500 }
    );
  }
}
