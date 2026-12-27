import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { AboutConfig, AboutPillar } from "@/types/store";

const TEXT_LIMITS: Record<
  Exclude<keyof AboutConfig, "pillars">,
  number
> = {
  heroEyebrow: 160,
  heroHeadline: 240,
  heroIntro: 1_200,
  storyHeadline: 240,
  storyBody: 2_500,
  imageSrc: 600,
  ctaText: 80,
  ctaLink: 300,
};

function isPillar(value: unknown): value is AboutPillar {
  if (!value || typeof value !== "object") return false;
  const pillar = value as Partial<AboutPillar>;
  return (
    typeof pillar.title === "string" &&
    typeof pillar.description === "string" &&
    pillar.title.length <= 120 &&
    pillar.description.length <= 400
  );
}

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<AboutConfig>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  for (const [key, limit] of Object.entries(TEXT_LIMITS)) {
    const value = body[key as keyof typeof TEXT_LIMITS];
    if (value === undefined) continue;
    if (typeof value !== "string") {
      return NextResponse.json(
        { error: `${key} must be a string.` },
        { status: 400 }
      );
    }
    if (value.length > limit) {
      return NextResponse.json(
        { error: `${key} is too long (max ${limit} characters).` },
        { status: 400 }
      );
    }
  }

  if (body.pillars !== undefined) {
    if (!Array.isArray(body.pillars) || body.pillars.length > 6) {
      return NextResponse.json(
        { error: "pillars must be an array of up to 6 items." },
        { status: 400 }
      );
    }
    if (!body.pillars.every(isPillar)) {
      return NextResponse.json(
        { error: "Each pillar needs a title and description." },
        { status: 400 }
      );
    }
  }

  const about = await mutateDb((db) => {
    if (body.heroEyebrow !== undefined) db.about.heroEyebrow = body.heroEyebrow;
    if (body.heroHeadline !== undefined) {
      db.about.heroHeadline = body.heroHeadline;
    }
    if (body.heroIntro !== undefined) db.about.heroIntro = body.heroIntro;
    if (body.storyHeadline !== undefined) {
      db.about.storyHeadline = body.storyHeadline;
    }
    if (body.storyBody !== undefined) db.about.storyBody = body.storyBody;
    if (body.imageSrc !== undefined) db.about.imageSrc = body.imageSrc;
    if (body.ctaText !== undefined) db.about.ctaText = body.ctaText;
    if (body.ctaLink !== undefined) db.about.ctaLink = body.ctaLink;
    if (body.pillars !== undefined) {
      db.about.pillars = body.pillars.map((pillar) => ({
        title: pillar.title.trim(),
        description: pillar.description.trim(),
      }));
    }
    return db.about;
  });

  return NextResponse.json({ about });
}
