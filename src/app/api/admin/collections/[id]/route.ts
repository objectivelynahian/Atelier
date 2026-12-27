import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import { slugify } from "@/lib/utils";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: {
    name?: string;
    tagline?: string;
    description?: string;
    image?: string | null;
    productIds?: string[];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const collection = await mutateDb((db) => {
    const col = db.collections.find((c) => c.id === id);
    if (!col) return null;

    if (typeof body.name === "string" && body.name.trim()) {
      const newName = body.name.trim();
      col.name = newName;
      const baseSlug = slugify(newName);
      if (
        baseSlug &&
        !db.collections.some((c) => c.id !== id && c.slug === baseSlug)
      ) {
        col.slug = baseSlug;
      }
    }
    if (typeof body.tagline === "string") col.tagline = body.tagline.trim();
    if (typeof body.description === "string")
      col.description = body.description.trim();
    if (body.image !== undefined) col.image = body.image?.trim() || null;

    if (Array.isArray(body.productIds)) {
      db.productCollections = db.productCollections.filter(
        (pc) => pc.collectionId !== id
      );
      for (const pid of body.productIds) {
        if (db.products.some((p) => p.id === pid)) {
          db.productCollections.push({ productId: pid, collectionId: id });
        }
      }
    }

    return col;
  });

  if (!collection) {
    return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  }

  return NextResponse.json({ collection });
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
  const deleted = await mutateDb((db) => {
    const before = db.collections.length;
    db.collections = db.collections.filter((c) => c.id !== id);
    db.productCollections = db.productCollections.filter(
      (pc) => pc.collectionId !== id
    );
    return db.collections.length < before;
  });

  if (!deleted) {
    return NextResponse.json({ error: "Collection not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
