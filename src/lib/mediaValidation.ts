import { GetObjectCommand } from "@aws-sdk/client-s3";
import {
  getS3Client,
  isS3Configured,
  isValidPublicMediaKey,
  S3_BUCKET,
} from "@/lib/s3";

export const IMAGE_MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".avif": "image/avif",
};

export const VIDEO_MIME_BY_EXT: Record<string, string[]> = {
  ".mp4": ["video/mp4"],
  ".m4v": ["video/x-m4v", "video/mp4"],
  ".mov": ["video/quicktime"],
  ".webm": ["video/webm"],
};

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

export function detectMediaMime(bytes: Uint8Array): string | null {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    bytes.length >= 8 &&
    bytes[0] === 0x89 &&
    ascii(bytes, 1, 3) === "PNG" &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "image/png";
  }
  if (
    bytes.length >= 12 &&
    ascii(bytes, 0, 4) === "RIFF" &&
    ascii(bytes, 8, 4) === "WEBP"
  ) {
    return "image/webp";
  }
  if (bytes.length >= 12 && ascii(bytes, 4, 4) === "ftyp") {
    const brand = ascii(bytes, 8, 4);
    if (brand === "avif" || brand === "avis") {
      return "image/avif";
    }
    if (brand === "qt  ") {
      return "video/quicktime";
    }
    if (brand === "heic" || brand === "heix" || brand === "hevc" || brand === "mif1" || brand === "msf1") {
      return null;
    }
    return "video/mp4";
  }
  if (
    bytes.length >= 4 &&
    bytes[0] === 0x1a &&
    bytes[1] === 0x45 &&
    bytes[2] === 0xdf &&
    bytes[3] === 0xa3
  ) {
    return "video/webm";
  }
  if (bytes.length >= 8) {
    const atom = ascii(bytes, 4, 4);
    if (["moov", "mdat", "wide", "free", "skip", "pnot"].includes(atom)) {
      return "video/quicktime";
    }
  }
  return null;
}

/** Check direct upload buffers before writing to S3. */
export function isValidImageBuffer(
  bytes: Uint8Array,
  declaredMime: string
): boolean {
  if (!ALLOWED_IMAGE_MIME_TYPES.has(declaredMime)) return false;
  return detectMediaMime(bytes) === declaredMime;
}

function parseTotalSize(contentRange: string | undefined, contentLength: number | undefined): number {
  if (contentRange) {
    const match = /\/(\d+)$/.exec(contentRange);
    if (match) return Number(match[1]);
  }
  return contentLength ?? Number.NaN;
}

export type UploadVerificationResult =
  | { ok: true; contentType: string; size: number }
  | { ok: false; error: string };

/**
 * Verify a presigned upload using the S3 object itself: key prefix, size cap,
 * stored Content-Type, and magic bytes. Runs with a hard timeout.
 */
export async function verifyUploadedMediaObject({
  key,
  kind,
  maxBytes,
}: {
  key: string;
  kind: "image" | "video";
  maxBytes: number;
}): Promise<UploadVerificationResult> {
  if (!isValidPublicMediaKey(key)) {
    return { ok: false, error: "Invalid media key." };
  }
  if (!isS3Configured()) {
    throw new Error("Media storage is not configured.");
  }

  const extension = key.includes(".")
    ? key.slice(key.lastIndexOf(".")).toLowerCase()
    : "";
  const allowedMimes: string[] | null =
    kind === "image"
      ? IMAGE_MIME_BY_EXT[extension]
        ? [IMAGE_MIME_BY_EXT[extension]]
        : null
      : VIDEO_MIME_BY_EXT[extension] ?? null;
  if (!allowedMimes) {
    return { ok: false, error: "Unsupported media file type." };
  }

  const response = await getS3Client().send(
    new GetObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Range: "bytes=0-63",
    }),
    { abortSignal: AbortSignal.timeout(5_000) }
  );

  const body = response.Body as
    | { transformToByteArray?: () => Promise<Uint8Array> }
    | undefined;
  if (!body?.transformToByteArray) {
    return { ok: false, error: "Uploaded file could not be verified." };
  }
  const bytes = await body.transformToByteArray();
  if (bytes.length === 0) {
    return { ok: false, error: "Uploaded file is empty." };
  }

  const size = parseTotalSize(response.ContentRange, response.ContentLength);
  if (!Number.isFinite(size) || size <= 0) {
    return { ok: false, error: "Uploaded file size could not be verified." };
  }
  if (size > maxBytes) {
    return { ok: false, error: "Uploaded file exceeds the size limit." };
  }

  const storedContentType = (response.ContentType ?? "")
    .split(";")[0]
    .trim()
    .toLowerCase();
  if (!allowedMimes.includes(storedContentType)) {
    return { ok: false, error: "Uploaded file Content-Type is not allowed." };
  }

  const detected = detectMediaMime(bytes);
  const detectedMatches =
    kind === "image"
      ? detected === allowedMimes[0]
      : detected !== null &&
        ((extension === ".m4v" || extension === ".mp4")
          ? detected === "video/mp4"
          : extension === ".mov"
            ? detected === "video/quicktime"
            : extension === ".webm"
              ? detected === "video/webm"
              : false);

  if (!detectedMatches) {
    return { ok: false, error: "Uploaded file content does not match its type." };
  }

  return { ok: true, contentType: storedContentType, size };
}
