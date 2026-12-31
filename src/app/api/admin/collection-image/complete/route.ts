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

const MAX_COLLECTION_IMAGE_BYTES = 8 * 1024 * 1024;
const COLLECTION_IMAGE_KEY_PATTERN =
  /^media\/collections\/[A-Za-z0-9._-]+\.(?:avif|jpe?g|png|webp)$/i;

/** Never delete media that is still referenced by another storefront asset. */
function isMediaReferenced(
  db: Database,
  url: string,
  excludeCollectionId: string
): boolean {
  if (db.homepage.hero.videoSrc === url) return true;
  if (db.homepage.hero.imageSrc === url) return true;
  if (db.about?.imageSrc === url) return true;
  if (db.products.some((product) => (product.images ?? []).includes(url))) {
    return true;
  }
  if (
    db.collections.some(
      (collection) =>
        collection.id !== excludeCollectionId && collection.image === url
    )
  ) {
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

  let body: { key?: unknown; collectionId?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const key = typeof body.key === "string" ? body.key : "";
  const collectionId =
    typeof body.collectionId === "string" ? body.collectionId : "";
  if (!COLLECTION_IMAGE_KEY_PATTERN.test(key)) {
    return NextResponse.json({ error: "Invalid image key." }, { status: 400 });
  }
  if (!collectionId) {
    return NextResponse.json(
      { error: "Collection is required." },
      { status: 400 }
    );
  }

  const client = getS3Client();

  try {
    const verification = await verifyUploadedMediaObject({
      key,
      kind: "image",
      maxBytes: MAX_COLLECTION_IMAGE_BYTES,
    });
    if (!verification.ok) {
      return NextResponse.json({ error: verification.error }, { status: 400 });
    }
  } catch (err) {
    console.error("Could not verify collection image upload", err);
    return NextResponse.json(
      { error: "Could not verify the uploaded collection image." },
      { status: 502 }
    );
  }

  const proxied = publicImageUrl(key);

  const result = await mutateDb((db) => {
    const collection = db.collections.find((c) => c.id === collectionId);
    if (!collection) return null;

    const previous = collection.image || "";
    const candidate = mediaKeyFromProxyUrl(previous);
    const canDelete =
      candidate !== null &&
      candidate !== key &&
      !isMediaReferenced(db, previous, collectionId);

    collection.image = proxied;
    return {
      collection,
      previousKey: canDelete ? candidate : null,
    };
  });

  if (!result) {
    return NextResponse.json(
      { error: "Collection not found." },
      { status: 404 }
    );
  }

  let deletedOld = false;
  let deleteUrl: string | undefined;

  if (result.previousKey) {
    try {
      await client.send(
        new DeleteObjectCommand({ Bucket: S3_BUCKET, Key: result.previousKey })
      );
      deletedOld = true;
    } catch (err) {
      console.error(
        "Could not delete previous collection image server-side; returning presigned DELETE",
        result.previousKey,
        err
      );
      try {
        deleteUrl = await getPresignedDeleteUrl(result.previousKey);
      } catch (signErr) {
        console.error("Could not presign previous collection image delete", signErr);
      }
    }
  }

  return NextResponse.json({
    url: proxied,
    collection: result.collection,
    deletedOld,
    ...(deleteUrl ? { deleteUrl } : {}),
  });
}
