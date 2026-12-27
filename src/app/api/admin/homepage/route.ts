import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { HomepageConfig } from "@/types/store";

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<HomepageConfig>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const homepage = await mutateDb((db) => {
    if (typeof body.logoSrc === "string") {
      db.homepage.logoSrc = body.logoSrc.trim() || "/images/atelier-logo.png";
    }
    if (body.hero) {
      db.homepage.hero = {
        ...db.homepage.hero,
        ...body.hero,
      };
    }
    if (body.sections) {
      db.homepage.sections = {
        ...db.homepage.sections,
        ...body.sections,
      };
    }
    if (body.sectionMeta && typeof body.sectionMeta === "object") {
      db.homepage.sectionMeta = {
        ...(db.homepage.sectionMeta ?? {}),
        ...body.sectionMeta,
      };
    }
    if (Array.isArray(body.featuredProductIds)) {
      db.homepage.featuredProductIds = body.featuredProductIds;
      const fSet = new Set(body.featuredProductIds);
      for (const p of db.products) {
        p.isFeatured = fSet.has(p.id);
      }
    }
    if (Array.isArray(body.manualBestSellerIds)) {
      db.homepage.manualBestSellerIds = body.manualBestSellerIds;
      const bSet = new Set(body.manualBestSellerIds);
      for (const p of db.products) {
        p.isBestSeller = bSet.has(p.id);
      }
    }
    return db.homepage;
  });

  return NextResponse.json({ homepage });
}
