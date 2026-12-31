import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { mutateDb } from "@/lib/db";
import { verifyUploadedMediaObject } from "@/lib/mediaValidation";
import {
  getPresignedDeleteUrl,
  getS3Client,
  isS3Configured,
  mediaKeyFromProxyUrl,
  publicImageUrl,
  S3_BUCKET,
} from "@/lib/s3";
import type { Database } from "@/types/store";

const MAX_LOGO_BYTES = 5 * 1024 * 1024;
const LOGO_KEY_PATTERN =
  /^media\/logo\/[A-Za-z0-9._-]+\.(?:avif|jpe?g|png|webp)$/i;

function isMediaReferenced(db: Database, url: string): boolean {
  if (db.homepage.hero.videoSrc === url || db.homepage.hero.imageSrc === url) {
    return true;
  }
  if (db.about?.imageSrc === url) return true;
  if (db.products.some((product) => (product.images ?? []).includes(url))) {
    return true;
  }
  if (db.collections.some((collection) => collection.image === url)) {
    return true;
  }
  return false;
}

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

  let body: { key?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const key = typeof body.key === "string" ? body.key : "";
  if (!LOGO_KEY_PATTERN.test(key)) {
    return NextResponse.json({ error: "Invalid logo key." }, { status: 400 });
  }

  const client = getS3Client();

  try {
    const verification = await verifyUploadedMediaObject({
      key,
      kind: "image",
      maxBytes: MAX_LOGO_BYTES,
    });
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }
  } catch (err) {
    console.error("Could not verify logo upload", err);
    return NextResponse.json(
      { error: "Could not verify the uploaded logo." },
      { status: 502 }
    );
  }

  const proxied = publicImageUrl(key);

  const { previousKey } = await mutateDb((db) => {
    const previous = db.homepage.logoSrc || "";
    const candidate = mediaKeyFromProxyUrl(previous);
    const canDelete =
      candidate !== null && candidate !== key && !isMediaReferenced(db, previous);

    db.homepage.logoSrc = proxied;

    return { previousKey: canDelete ? candidate : null };
  });

  let deletedOld = false;
  let deleteUrl: string | undefined;

  if (previousKey) {
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: previousKey })
      );
      deletedOld = true;
    } catch (err) {
      console.error(
        "Could not delete previous logo server-side; returning presigned DELETE",
        previousKey,
        err
      );
      try {
        deleteUrl = await getPresignedDeleteUrl(previousKey);
      } catch (signErr) {
        console.error("Could not presign previous logo delete", signErr);
      }
    }
  }

  return NextResponse.json({
    url: proxied,
    deletedOld,
    ...(deleteUrl ? { deleteUrl } : {}),
  });
}
