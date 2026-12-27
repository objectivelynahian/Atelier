import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import {
  nextOfferSortOrder,
  validateOfferInput,
} from "@/lib/offerValidation";
import type { Offer } from "@/types/store";

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const result = await mutateDb((db): { error: string } | { offer: Offer } => {
    const validated = validateOfferInput(body, db);
    if ("error" in validated) return validated;

    const now = new Date().toISOString();
    const offer: Offer = {
      id: `offer-${crypto.randomUUID()}`,
      ...validated.input,
      sortOrder: nextOfferSortOrder(db, validated.input.scope),
      createdAt: now,
      updatedAt: now,
    };

    db.offers.push(offer);
    return { offer };
  });

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ offer: result.offer }, { status: 201 });
}
