import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import { slugify } from "@/lib/utils";
import type { Collection } from "@/types/store";

const COLLECTION_IMAGE_PATTERN =
  /^(?:\/api\/images\/media\/collections\/[A-Za-z0-9._-]+|\/images\/[A-Za-z0-9._/-]+)$/;

function isAllowedCollectionImage(value: string): boolean {
  return COLLECTION_IMAGE_PATTERN.test(value) && !value.includes("..");
}

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
    name?: string;
    tagline?: string;
    description?: string;
    image?: string | null;
  };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const name = (body.name ?? "").trim();
  if (!name) {
    return NextResponse.json(
      { error: "Collection name is required." },
      { status: 400 }
    );
  }
  const image = typeof body.image === "string" ? body.image.trim() : "";
  if (image && !isAllowedCollectionImage(image)) {
    return NextResponse.json(
      { error: "Invalid collection image URL." },
      { status: 400 }
    );
  }

  const collection = await mutateDb((db) => {
    const baseSlug = slugify(name) || `collection-${Date.now()}`;
    let slug = baseSlug;
    let suffix = 2;
    while (db.collections.some((c) => c.slug === slug)) {
      slug = `${baseSlug}-${suffix++}`;
    }

    const maxOrder = db.collections.reduce(
      (m, c) => Math.max(m, c.sortOrder),
      0
    );

    const created: Collection = {
      id: `col-${crypto.randomBytes(4).toString("hex")}`,
      name,
      slug,
      sortOrder: maxOrder + 1,
      tagline: (body.tagline ?? "Curated Products").trim(),
      description: (
        body.description ?? `Curated ${name} collection.`
      ).trim(),
      image: image || "/images/product-placeholder.svg",
    };

    db.collections.push(created);
    return created;
  });

  return NextResponse.json({ collection }, { status: 201 });
}

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { orderedIds?: string[] };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const orderedIds = Array.isArray(body.orderedIds) ? body.orderedIds : [];
  const collections = await mutateDb((db) => {
    orderedIds.forEach((id, idx) => {
      const col = db.collections.find((c) => c.id === id);
      if (col) col.sortOrder = idx + 1;
    });
    return [...db.collections].sort((a, b) => a.sortOrder - b.sortOrder);
  });

  return NextResponse.json({ collections });
}
