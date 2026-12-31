import crypto from "node:crypto";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  getPresignedUploadUrl,
  isS3Configured,
  MEDIA_DIRECTORIES,
  publicImageUrl,
} from "@/lib/s3";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_EXT_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/avif": ".avif",
};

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

  let body: { filename?: unknown; contentType?: unknown; size?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const contentType =
    typeof body.contentType === "string" ? body.contentType : "";
  const ext = IMAGE_EXT_BY_MIME[contentType];
  if (!ext) {
    return NextResponse.json(
      { error: "Unsupported image type. Use JPG, PNG, WebP, or AVIF." },
      { status: 400 }
    );
  }

  const size = typeof body.size === "number" ? body.size : Number.NaN;
  if (!Number.isInteger(size) || size <= 0) {
    return NextResponse.json({ error: "Invalid file size." }, { status: 400 });
  }
  if (size > MAX_IMAGE_BYTES) {
    return NextResponse.json(
      { error: "Collection image must be 8 MB or smaller." },
      { status: 400 }
    );
  }

  const safeBase = (typeof body.filename === "string" ? body.filename : "")
    .replace(/\.[^.]+$/, "")
    .toLowerCase()
    .replace(/[^a-z0-9-_]+/g, "-")
    .slice(0, 48);

  const key = `${MEDIA_DIRECTORIES.collections}${safeBase || "collection"}-${crypto
    .randomBytes(6)
    .toString("hex")}${ext}`;
  const uploadUrl = await getPresignedUploadUrl(key, contentType, size);

  return NextResponse.json({
    key,
    uploadUrl,
    publicUrl: publicImageUrl(key),
    maxBytes: MAX_IMAGE_BYTES,
  });
}
