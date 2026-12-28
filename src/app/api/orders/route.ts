import { NextResponse } from "next/server";
import {
  createPublicOrder,
  OrderValidationError,
  type PublicOrderInput,
} from "@/lib/orderService";

export async function POST(req: Request) {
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
    const message =
      err instanceof Error ? err.message : "Failed to place order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
