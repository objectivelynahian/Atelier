import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { mutateDb } from "@/lib/db";
import { consumeRateLimit, getClientIp } from "@/lib/rateLimit";
import { validateBDPhone } from "@/lib/utils";
import type { RestockRequest } from "@/types/store";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const RESTOCK_RATE_LIMIT = 5;
const RESTOCK_RATE_WINDOW_MS = 10 * 60 * 1000; // 10 minutes

export async function POST(req: Request) {
  const ip = getClientIp(req);
  const limit = await consumeRateLimit({
    key: `restock:${ip}`,
    limit: RESTOCK_RATE_LIMIT,
    windowMs: RESTOCK_RATE_WINDOW_MS,
  });
  if (!limit.allowed) {
    return NextResponse.json(
      { error: "Too many restock requests. Please wait a few minutes and try again." },
      {
        status: 429,
        headers: { "Retry-After": String(limit.retryAfterSec) },
      }
    );
  }

  let body: {
    productId?: unknown;
    customerName?: unknown;
    phone?: unknown;
    email?: unknown;
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const productId =
    typeof body.productId === "string" ? body.productId.trim() : "";
  const customerName =
    typeof body.customerName === "string" ? body.customerName.trim() : "";
  const phone = typeof body.phone === "string" ? body.phone.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim() : "";

  if (!productId) {
    return NextResponse.json(
      { error: "Please choose a product." },
      { status: 400 }
    );
  }
  if (!customerName) {
    return NextResponse.json({ error: "Your name is required." }, { status: 400 });
  }
  if (customerName.length > 120) {
    return NextResponse.json(
      { error: "Name must be 120 characters or fewer." },
      { status: 400 }
    );
  }
  if (!phone) {
    return NextResponse.json(
      { error: "Your phone number is required." },
      { status: 400 }
    );
  }
  if (!validateBDPhone(phone)) {
    return NextResponse.json(
      { error: "Enter a valid Bangladeshi phone number." },
      { status: 400 }
    );
  }
  if (email && (!EMAIL_PATTERN.test(email) || email.length > 254)) {
    return NextResponse.json(
      { error: "Enter a valid email address or leave it blank." },
      { status: 400 }
    );
  }

  const created = await mutateDb((db) => {
    const product = db.products.find((p) => p.id === productId);
    if (!product) return null;

    const now = new Date().toISOString();
    const request: RestockRequest = {
      id: `rst-${crypto.randomUUID()}`,
      productId: product.id,
      productName: `${product.brand} ${product.name}`,
      customerName,
      phone,
      email: email || null,
      status: null,
      createdAt: now,
      updatedAt: now,
    };

    db.restockRequests.unshift(request);
    return request;
  });

  if (!created) {
    return NextResponse.json(
      { error: "That fragrance could not be found." },
      { status: 404 }
    );
  }

  return NextResponse.json({ request: created }, { status: 201 });
}
