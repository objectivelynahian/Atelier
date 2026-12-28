import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { BannerMessage, HomepageConfig } from "@/types/store";

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<HomepageConfig> & {
    ribbonEnabled?: boolean;
    ribbonBackground?: string;
    ribbonTextColor?: string;
    banners?: BannerMessage[];
  };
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
    if (typeof body.ribbonEnabled === "boolean") {
      db.settings.ribbonEnabled = body.ribbonEnabled;
    }
    if (
      typeof body.ribbonBackground === "string" &&
      body.ribbonBackground.trim()
    ) {
      db.settings.ribbonBackground = body.ribbonBackground.trim();
    }
    if (typeof body.ribbonTextColor === "string" && body.ribbonTextColor.trim()) {
      db.settings.ribbonTextColor = body.ribbonTextColor.trim();
    }
    if (Array.isArray(body.banners)) {
      db.banners = body.banners
        .map((b, idx) => ({
          id: b.id || `bn-${Date.now()}-${idx + 1}`,
          text: (b.text ?? "").trim(),
          link: b.link?.trim() || null,
          active: Boolean(b.active),
          sortOrder: idx + 1,
        }))
        .filter((b) => b.text.length > 0);
    }
    return db.homepage;
  });

  return NextResponse.json({ homepage });
}
