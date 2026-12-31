import crypto from "node:crypto";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { isValidImageBuffer } from "@/lib/mediaValidation";
import { getS3Client, isS3Configured, publicImageUrl, S3_BUCKET } from "@/lib/s3";

const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_BYTES = 8 * 1024 * 1024; // 8 MB
const UPLOAD_PREFIX = "products";

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!isS3Configured()) {
    return NextResponse.json(
      { error: "Image storage is not configured on the server." },
      { status: 500 }
    );
  }

  let formData: FormData;
  try {
    formData = await req.formData();
  } catch {
    return NextResponse.json({ error: "Invalid multipart form data" }, { status: 400 });
  }

  const files = formData.getAll("files").filter((f): f is File => f instanceof File);
  if (files.length === 0) {
    return NextResponse.json({ error: "No image files provided." }, { status: 400 });
  }

  const uploaded: { url: string; key: string; originalName: string }[] = [];
  const client = getS3Client();

  for (const file of files) {
    if (!ALLOWED_MIME.has(file.type)) {
      return NextResponse.json(
        { error: `Unsupported file type for "${file.name}". Use JPG, PNG, WebP, or AVIF.` },
        { status: 400 }
      );
    }
    if (file.size > MAX_BYTES) {
      return NextResponse.json(
        { error: `"${file.name}" exceeds the 8 MB upload limit.` },
        { status: 400 }
      );
    }

    const ext =
      file.type === "image/png"
        ? ".png"
        : file.type === "image/webp"
        ? ".webp"
        : file.type === "image/avif"
        ? ".avif"
        : ".jpg";

    const safeBase = file.name
      .replace(/\.[^.]+$/, "")
      .toLowerCase()
      .replace(/[^a-z0-9-_]+/g, "-")
      .slice(0, 48);
    const filename = `${safeBase || "product"}-${crypto
      .randomBytes(4)
      .toString("hex")}${ext}`;
    const key = `${UPLOAD_PREFIX}/${filename}`;

    const arrayBuf = await file.arrayBuffer();
    if (!isValidImageBuffer(new Uint8Array(arrayBuf), file.type)) {
      return NextResponse.json(
        { error: `"${file.name}" is not a valid ${file.type} image.` },
        { status: 400 }
      );
    }

    try {
      await client.send(
        new PutObjectCommand({
          Bucket: S3_BUCKET,
          Key: key,
          Body: Buffer.from(arrayBuf),
          ContentType: file.type,
          ContentDisposition: "inline",
          CacheControl: "public, max-age=31536000, immutable",
        })
      );
    } catch (err) {
      console.error("S3 upload failed", err);
      return NextResponse.json(
        { error: `Could not upload "${file.name}" to image storage.` },
        { status: 502 }
      );
    }

    uploaded.push({
      url: publicImageUrl(key),
      key,
      originalName: file.name,
    });
  }

  return NextResponse.json({ uploaded }, { status: 201 });
}
