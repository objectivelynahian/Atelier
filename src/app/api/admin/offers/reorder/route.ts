import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { OfferScope } from "@/types/store";

const SCOPES: OfferScope[] = ["product", "collection", "store"];

export async function PATCH(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { scope?: unknown; ids?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const scope = body.scope as OfferScope;
  if (!SCOPES.includes(scope)) {
    return NextResponse.json({ error: "Invalid offer scope." }, { status: 400 });
  }
  if (
    !Array.isArray(body.ids) ||
    body.ids.some((id) => typeof id !== "string")
  ) {
    return NextResponse.json({ error: "Invalid offer order." }, { status: 400 });
  }

  const ids = body.ids as string[];

  const result = await mutateDb((db) => {
    const scoped = db.offers.filter((offer) => offer.scope === scope);
    const existingIds = new Set(scoped.map((offer) => offer.id));
    if (
      ids.length !== existingIds.size ||
      ids.some((id) => !existingIds.has(id))
    ) {
      return null;
    }

    const now = new Date().toISOString();
    ids.forEach((id, index) => {
      const offer = db.offers.find((item) => item.id === id);
      if (offer) {
        offer.sortOrder = index;
        offer.updatedAt = now;
      }
    });

    return db.offers
      .filter((offer) => offer.scope === scope)
      .sort((a, b) => a.sortOrder - b.sortOrder);
  });

  if (!result) {
    return NextResponse.json(
      { error: "The offer list changed. Refresh and try again." },
      { status: 409 }
    );
  }

  return NextResponse.json({ offers: result });
}
