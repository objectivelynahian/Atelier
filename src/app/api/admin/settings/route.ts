import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import type { Settings } from "@/types/store";

export async function PUT(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: Partial<Settings>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const settings = await mutateDb((db) => {
    const s = db.settings;
    if (typeof body.storeName === "string" && body.storeName.trim()) {
      s.storeName = body.storeName.trim();
    }
    if (typeof body.bkashNumber === "string" && body.bkashNumber.trim()) {
      s.bkashNumber = body.bkashNumber.trim();
    }
    if (body.deliveryInsideDhaka !== undefined) {
      s.deliveryInsideDhaka = Math.max(0, Math.round(Number(body.deliveryInsideDhaka) || 0));
    }
    if (body.deliveryOutsideDhaka !== undefined) {
      s.deliveryOutsideDhaka = Math.max(0, Math.round(Number(body.deliveryOutsideDhaka) || 0));
    }
    if (body.bestSellerMode === "auto" || body.bestSellerMode === "manual") {
      s.bestSellerMode = body.bestSellerMode;
    }
    if (typeof body.contactPhone === "string") s.contactPhone = body.contactPhone.trim();
    if (typeof body.contactEmail === "string") s.contactEmail = body.contactEmail.trim();
    if (typeof body.address === "string") s.address = body.address.trim();
    if (typeof body.businessHours === "string") s.businessHours = body.businessHours.trim();
    if (typeof body.facebookUrl === "string") s.facebookUrl = body.facebookUrl.trim();
    if (typeof body.instagramUrl === "string") s.instagramUrl = body.instagramUrl.trim();
    if (typeof body.whatsappNumber === "string") s.whatsappNumber = body.whatsappNumber.trim();
    if (typeof body.brandBackground === "string" && /^#[0-9a-fA-F]{6}$/.test(body.brandBackground.trim())) {
      s.brandBackground = body.brandBackground.trim();
    }
    if (typeof body.brandTextColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.brandTextColor.trim())) {
      s.brandTextColor = body.brandTextColor.trim();
    }
    if (typeof body.brandAccentColor === "string" && /^#[0-9a-fA-F]{6}$/.test(body.brandAccentColor.trim())) {
      s.brandAccentColor = body.brandAccentColor.trim();
    }
    return s;
  });

  return NextResponse.json({ settings });
}
