import { NextResponse } from "next/server";
import { getPublicStorefrontData } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const data = await getPublicStorefrontData();
  return NextResponse.json(data, {
    headers: { "Cache-Control": "no-store" },
  });
}
