import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { getPresignedDeleteUrl, isS3Configured } from "@/lib/s3";

const PROXY_PREFIX = "/api/images/";
const TESTIMONIAL_PREFIX = "media/testimonials/";

/**
 * Returns a short-lived presigned DELETE for an uploaded testimonial photo.
 * The storage endpoint rejects DELETE from Vercel's egress, so the admin
 * browser performs the delete directly.
 */
export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isS3Configured()) {
    return NextResponse.json(
      { error: "Media storage is not configured on the server." },
      { status: 500 }
    );
  }

  let body: { url?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const url = typeof body.url === "string" ? body.url : "";
  if (!url.startsWith(PROXY_PREFIX)) {
    return NextResponse.json(
      { error: "Only managed testimonial photos can be deleted." },
      { status: 400 }
    );
  }

  const key = url.slice(PROXY_PREFIX.length);
  if (!key.startsWith(TESTIMONIAL_PREFIX)) {
    return NextResponse.json(
      { error: "Only managed testimonial photos can be deleted." },
      { status: 400 }
    );
  }

  const deleteUrl = await getPresignedDeleteUrl(key);
  return NextResponse.json({ deleteUrl });
}
