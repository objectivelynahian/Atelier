import { NextResponse } from "next/server";
import { getPublicStorefrontData } from "@/lib/db";
import { toClientStorefrontPayload } from "@/lib/storefront-payload";

export const revalidate = 300;

export async function GET() {
  const data = getPublicStorefrontData();
  return NextResponse.json(toClientStorefrontPayload(await data), {
    headers: {
      "Cache-Control": "public, s-maxage=300, stale-while-revalidate=600",
    },
  });
}
