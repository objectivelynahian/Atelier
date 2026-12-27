import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import { slugify } from "@/lib/utils";
import { DECANT_SIZES, type Product, type ProductVariant } from "@/types/store";

function normalizeVariants(raw: Partial<ProductVariant>[]): ProductVariant[] {
  return DECANT_SIZES.map((size) => {
    const found = raw.find((v) => Number(v.size) === size);
    const price = Math.max(0, Math.round(Number(found?.price) || 0));
    const costRaw =
      found?.costPrice !== null &&
      found?.costPrice !== undefined &&
      String(found.costPrice) !== ""
        ? Math.round(Number(found.costPrice))
        : null;
    const costPrice =
      costRaw !== null && Number.isFinite(costRaw) && costRaw >= 0
        ? costRaw
        : null;

    return {
      size,
      price,
      costPrice,
    };
  });
}

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    brand?: string;
    description?: string;
    images?: string[];
    inStock?: boolean;
    isFeatured?: boolean;
    isBestSeller?: boolean;
    variants?: Partial<ProductVariant>[];
    collectionIds?: string[];
    gender?: Product["gender"];
    season?: Product["season"];
    concentration?: string | null;
    tagline?: string | null;
    notes?: Product["notes"];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  const brand = (body.brand ?? "").trim();
  if (!name || !brand) {
    return NextResponse.json(
      { error: "Perfume name and brand are required." },
      { status: 400 }
    );
  }

  const variants = normalizeVariants(body.variants ?? []);
  if (variants.some((v) => v.price <= 0)) {
    return NextResponse.json(
      { error: "Please enter a valid price (> 0) for all four sizes (5, 10, 15, 30 ml)." },
      { status: 400 }
    );
  }

  const product = await mutateDb((db) => {
    const now = new Date().toISOString();
    const baseSlug = slugify(`${brand}-${name}`) || `perfume-${Date.now()}`;
    let slug = baseSlug;
    let suffix = 2;
    while (db.products.some((p) => p.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const id = `prod-${crypto.randomBytes(5).toString("hex")}`;
    const images = (body.images ?? [])
      .map((u) => u.trim())
      .filter(Boolean);

    const nextProduct: Product = {
      id,
      slug,
      name,
      brand,
      description: (body.description ?? "").trim(),
      images:
        images.length > 0
          ? images
          : ["/images/products/creed-aventus-main.webp"],
      inStock: body.inStock ?? true,
      isFeatured: Boolean(body.isFeatured),
      isBestSeller: Boolean(body.isBestSeller),
      variants,
      notes: body.notes ?? null,
      gender: body.gender ?? null,
      season: body.season ?? null,
      concentration: body.concentration?.trim() || "Eau de Parfum",
      tagline: body.tagline?.trim() || null,
      createdAt: now,
      updatedAt: now,
    };

    db.products.unshift(nextProduct);

    const collectionIds = Array.isArray(body.collectionIds)
      ? body.collectionIds
      : [];
    for (const cid of collectionIds) {
      if (db.collections.some((c) => c.id === cid)) {
        db.productCollections.push({ productId: id, collectionId: cid });
      }
    }

    if (nextProduct.isFeatured && !db.homepage.featuredProductIds.includes(id)) {
      db.homepage.featuredProductIds.unshift(id);
    }
    if (
      nextProduct.isBestSeller &&
      !db.homepage.manualBestSellerIds.includes(id)
    ) {
      db.homepage.manualBestSellerIds.unshift(id);
    }

    return nextProduct;
  });

  return NextResponse.json({ product }, { status: 201 });
}

/**
 * Bulk product actions (PRD §4.3):
 * - bulk_stock: mark selected products in stock / out of stock
 * - bulk_collection: assign selected products to a collection
 * - bulk_delete: delete selected products
 * - bulk_import: CSV bulk import (brand, name, 5/10/15/30 ml prices + matched image)
 */
export async function PATCH(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    action?: "bulk_stock" | "bulk_collection" | "bulk_delete" | "bulk_import";
    productIds?: string[];
    inStock?: boolean;
    collectionId?: string;
    rows?: {
      brand: string;
      name: string;
      price5: number;
      price10: number;
      price15: number;
      price30: number;
      imageUrl?: string | null;
    }[];
  };

  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const ids = new Set(body.productIds ?? []);

  if (body.action === "bulk_stock") {
    const count = await mutateDb((db) => {
      let updated = 0;
      const now = new Date().toISOString();
      for (const p of db.products) {
        if (ids.has(p.id)) {
          p.inStock = Boolean(body.inStock);
          p.updatedAt = now;
          updated++;
        }
      }
      return updated;
    });
    return NextResponse.json({ ok: true, count });
  }

  if (body.action === "bulk_collection") {
    const cid = body.collectionId;
    if (!cid) {
      return NextResponse.json({ error: "Collection is required." }, { status: 400 });
    }
    const count = await mutateDb((db) => {
      if (!db.collections.some((c) => c.id === cid)) {
        return 0;
      }
      let added = 0;
      for (const pid of ids) {
        const exists = db.productCollections.some(
          (pc) => pc.productId === pid && pc.collectionId === cid
        );
        if (!exists && db.products.some((p) => p.id === pid)) {
          db.productCollections.push({ productId: pid, collectionId: cid });
          added++;
        }
      }
      return added;
    });
    return NextResponse.json({ ok: true, count });
  }

  if (body.action === "bulk_delete") {
    const count = await mutateDb((db) => {
      const before = db.products.length;
      db.products = db.products.filter((p) => !ids.has(p.id));
      db.productCollections = db.productCollections.filter(
        (pc) => !ids.has(pc.productId)
      );
      db.homepage.featuredProductIds = db.homepage.featuredProductIds.filter(
        (id) => !ids.has(id)
      );
      db.homepage.manualBestSellerIds = db.homepage.manualBestSellerIds.filter(
        (id) => !ids.has(id)
      );
      return before - db.products.length;
    });
    return NextResponse.json({ ok: true, count });
  }

  if (body.action === "bulk_import") {
    const rows = Array.isArray(body.rows) ? body.rows : [];
    if (rows.length === 0) {
      return NextResponse.json({ error: "No valid rows to import." }, { status: 400 });
    }

    const imported = await mutateDb((db) => {
      const created: Product[] = [];
      const now = new Date().toISOString();

      for (const row of rows) {
        const brand = (row.brand ?? "").trim();
        const name = (row.name ?? "").trim();
        if (!brand || !name) continue;

        const baseSlug = slugify(`${brand}-${name}`) || `perfume-${Date.now()}`;
        let slug = baseSlug;
        let suffix = 2;
        while (db.products.some((p) => p.slug === slug)) {
          slug = `${baseSlug}-${suffix++}`;
        }

        const id = `prod-${crypto.randomBytes(5).toString("hex")}`;
        const product: Product = {
          id,
          slug,
          name,
          brand,
          description: `${brand} ${name} authentic luxury perfume decant.`,
          images: [
            row.imageUrl?.trim() || "/images/products/creed-aventus-main.webp",
          ],
          inStock: true, // PRD §4.3: Imported products start as in stock
          isFeatured: false,
          isBestSeller: false,
          variants: [
            { size: 5, price: Math.round(Number(row.price5)), costPrice: null },
            { size: 10, price: Math.round(Number(row.price10)), costPrice: null },
            { size: 15, price: Math.round(Number(row.price15)), costPrice: null },
            { size: 30, price: Math.round(Number(row.price30)), costPrice: null },
          ],
          notes: null,
          gender: null,
          season: null,
          concentration: "Eau de Parfum",
          tagline: null,
          createdAt: now,
          updatedAt: now,
        };

        db.products.unshift(product);
        created.push(product);
      }

      return created;
    });

    return NextResponse.json({ ok: true, count: imported.length, products: imported }, { status: 201 });
  }

  return NextResponse.json({ error: "Unknown bulk action." }, { status: 400 });
}
