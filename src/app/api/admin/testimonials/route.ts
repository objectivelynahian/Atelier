import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateHomepage } from "@/lib/db";
import type { Testimonial } from "@/types/store";

const MAX_TESTIMONIALS = 12;
const MAX_NAME_LENGTH = 80;
const MAX_COMMENT_LENGTH = 700;
const MAX_PHOTO_LENGTH = 600;

type IncomingTestimonial = Partial<Testimonial>;

function cleanTestimonials(value: unknown): Testimonial[] | { error: string } {
  if (!Array.isArray(value)) {
    return { error: "testimonials must be an array." };
  }
  if (value.length > MAX_TESTIMONIALS) {
    return {
      error: `You can keep up to ${MAX_TESTIMONIALS} testimonials.`,
    };
  }

  const cleaned: Testimonial[] = [];

  for (const raw of value) {
    if (!raw || typeof raw !== "object") {
      return { error: "Each testimonial must be an object." };
    }

    const item = raw as IncomingTestimonial;
    const name = typeof item.name === "string" ? item.name.trim() : "";
    const comment =
      typeof item.comment === "string" ? item.comment.trim() : "";
    const photo =
      typeof item.photo === "string" && item.photo.trim()
        ? item.photo.trim()
        : null;

    if (!name || !comment) {
      // Empty draft cards are dropped rather than rejected so the admin can
      // add a card now and fill it in later without blocking other edits.
      continue;
    }
    if (name.length > MAX_NAME_LENGTH) {
      return {
        error: `Testimonial names must be ${MAX_NAME_LENGTH} characters or fewer.`,
      };
    }
    if (comment.length > MAX_COMMENT_LENGTH) {
      return {
        error: `Testimonial comments must be ${MAX_COMMENT_LENGTH} characters or fewer.`,
      };
    }
    if (photo && photo.length > MAX_PHOTO_LENGTH) {
      return { error: "Testimonial photo URLs are too long." };
    }
    if (
      photo &&
      !/^\/api\/images\/media\/testimonials\/[A-Za-z0-9._-]+$/.test(photo) &&
      !/^\/images\/[A-Za-z0-9._/-]+$/.test(photo)
    ) {
      return {
        error: "Testimonial photos must be uploaded to managed media storage.",
      };
    }

    const id =
      typeof item.id === "string" && item.id.trim().length > 0
        ? item.id.trim().slice(0, 80)
        : `testimonial-${crypto.randomUUID()}`;

    cleaned.push({
      id,
      name,
      photo,
      comment,
      active: item.active !== false,
    });
  }

  return cleaned;
}

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: { testimonials?: unknown; sectionEnabled?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const cleaned = cleanTestimonials(body.testimonials);
  if (!Array.isArray(cleaned)) {
    return NextResponse.json({ error: cleaned.error }, { status: 400 });
  }

  const sectionEnabled =
    typeof body.sectionEnabled === "boolean" ? body.sectionEnabled : undefined;

  const result = await mutateHomepage((homepage) => {
    homepage.testimonials = cleaned;
    if (sectionEnabled !== undefined) {
      homepage.sections.testimonials = sectionEnabled;
    }
    return {
      testimonials: homepage.testimonials,
      sectionEnabled: homepage.sections.testimonials,
    };
  });

  return NextResponse.json(result);
}
