import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import {
  nextOfferSortOrder,
  normalizeOfferOrder,
  validateOfferInput,
} from "@/lib/offerValidation";
import type { Offer } from "@/types/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const result = await mutateDb(
    (db): { error: string } | { offer: Offer } => {
      const existing = db.offers.find((offer) => offer.id === id);
      if (!existing) return { error: "Offer not found." };

      const validated = validateOfferInput(body, db);
      if ("error" in validated) return validated;

      const previousScope = existing.scope;
      const scopeChanged = previousScope !== validated.input.scope;

      existing.scope = validated.input.scope;
      existing.targetId = validated.input.targetId;
      existing.discountType = validated.input.discountType;
      existing.percentage = validated.input.percentage;
      existing.prices = validated.input.prices;
      existing.updatedAt = new Date().toISOString();

      if (scopeChanged) {
        existing.sortOrder = nextOfferSortOrder(db, existing.scope);
        normalizeOfferOrder(db, previousScope);
      }

      return { offer: existing };
    }
  );

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: 400 });
  }

  return NextResponse.json({ offer: result.offer });
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;

  const removed = await mutateDb((db) => {
    const offer = db.offers.find((item) => item.id === id);
    if (!offer) return null;

    db.offers = db.offers.filter((item) => item.id !== id);
    normalizeOfferOrder(db, offer.scope);
    return offer;
  });

  if (!removed) {
    return NextResponse.json({ error: "Offer not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true, offer: removed });
}
