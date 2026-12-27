import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { BannerMessage } from "@/types/store";

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: {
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

  const result = await mutateDb((db) => {
    if (typeof body.ribbonEnabled === "boolean") {
      db.settings.ribbonEnabled = body.ribbonEnabled;
    }
    if (typeof body.ribbonBackground === "string" && body.ribbonBackground.trim()) {
      db.settings.ribbonBackground = body.ribbonBackground.trim();
    }
    if (typeof body.ribbonTextColor === "string" && body.ribbonTextColor.trim()) {
      db.settings.ribbonTextColor = body.ribbonTextColor.trim();
    }
    if (Array.isArray(body.banners)) {
      db.banners = body.banners.map((b, idx) => ({
        id: b.id || `bn-${Date.now()}-${idx + 1}`,
        text: (b.text ?? "").trim(),
        link: b.link?.trim() || null,
        active: Boolean(b.active),
        sortOrder: idx + 1,
      })).filter((b) => b.text.length > 0);
    }

    return {
      settings: db.settings,
      banners: db.banners,
    };
  });

  return NextResponse.json(result);
}
