import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import { VARIANT_SIZES, type Product, type ProductVariant } from "@/types/store";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  let body: Partial<Product> & { collectionIds?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const updated = await mutateDb((db) => {
    const prod = db.products.find((p) => p.id === id);
    if (!prod) return null;

    if (typeof body.name === "string" && body.name.trim()) {
      prod.name = body.name.trim();
    }
    if (typeof body.brand === "string" && body.brand.trim()) {
      prod.brand = body.brand.trim();
    }
    if (typeof body.description === "string") {
      prod.description = body.description.trim();
    }
    if (typeof body.inStock === "boolean") {
      prod.inStock = body.inStock;
    }
    if (typeof body.isFeatured === "boolean") {
      prod.isFeatured = body.isFeatured;
      if (body.isFeatured && !db.homepage.featuredProductIds.includes(id)) {
        db.homepage.featuredProductIds.push(id);
      } else if (!body.isFeatured) {
        db.homepage.featuredProductIds = db.homepage.featuredProductIds.filter(
          (fid) => fid !== id
        );
      }
    }
    if (typeof body.isBestSeller === "boolean") {
      prod.isBestSeller = body.isBestSeller;
      if (
        body.isBestSeller &&
        !db.homepage.manualBestSellerIds.includes(id)
      ) {
        db.homepage.manualBestSellerIds.push(id);
      } else if (!body.isBestSeller) {
        db.homepage.manualBestSellerIds =
          db.homepage.manualBestSellerIds.filter((bid) => bid !== id);
      }
    }
    if (Array.isArray(body.images)) {
      const cleaned = body.images.map((u) => u.trim()).filter(Boolean);
      if (cleaned.length > 0) prod.images = cleaned;
    }
    if (body.category !== undefined) prod.category = body.category;
    if (body.edition !== undefined) prod.edition = body.edition;
    if (body.material !== undefined) prod.material = body.material;
    if (body.tagline !== undefined) prod.tagline = body.tagline;
    if (body.attributes !== undefined) prod.attributes = body.attributes;

    if (Array.isArray(body.variants)) {
      prod.variants = VARIANT_SIZES.map((size) => {
        const incoming = body.variants!.find((v) => Number(v.size) === size);
        const existing = prod.variants.find((v) => v.size === size);
        const price = Math.max(
          1,
          Math.round(Number(incoming?.price ?? existing?.price ?? 0))
        );
        const rawCost = incoming?.costPrice;
        const costPrice =
          rawCost !== null && rawCost !== undefined && Number(rawCost) >= 0
            ? Math.round(Number(rawCost))
            : null;

        const out: ProductVariant = {
          size,
          price,
          costPrice,
        };
        return out;
      });
    }

    if (Array.isArray(body.collectionIds)) {
      db.productCollections = db.productCollections.filter(
        (pc) => pc.productId !== id
      );
      for (const cid of body.collectionIds) {
        if (db.collections.some((c) => c.id === cid)) {
          db.productCollections.push({ productId: id, collectionId: cid });
        }
      }
    }

    prod.updatedAt = new Date().toISOString();
    return prod;
  });

  if (!updated) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ product: updated });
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
    const before = db.products.length;
    db.products = db.products.filter((p) => p.id !== id);
    db.productCollections = db.productCollections.filter(
      (pc) => pc.productId !== id
    );
    db.homepage.featuredProductIds = db.homepage.featuredProductIds.filter(
      (fid) => fid !== id
    );
    db.homepage.manualBestSellerIds = db.homepage.manualBestSellerIds.filter(
      (bid) => bid !== id
    );
    return db.products.length < before;
  });

  if (!deleted) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 });
  }

  return NextResponse.json({ ok: true });
}
