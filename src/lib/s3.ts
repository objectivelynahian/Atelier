import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

const endpoint = process.env.AWS_ENDPOINT_URL || process.env.AWS_ENDPOINT_URL_S3;
const bucket = process.env.S3_BUCKET;
const region = process.env.AWS_REGION || "us-east-1";

let client: S3Client | null = null;

export const S3_BUCKET = bucket;

/**
 * Prefixes that may be served through the public media proxy.
 * `products/` holds product images, `media/` holds other public assets such as
 * the hero video and its poster.
 */
export const PUBLIC_MEDIA_PREFIXES = ["products/", "media/"];

/**
 * Prefixes owned by each storefront content type:
 * products -> products/, collections/about/logo/hero/testimonials -> media/...
 */
export const MEDIA_DIRECTORIES = {
  products: "products/",
  collections: "media/collections/",
  about: "media/about/",
  logo: "media/logo/",
  hero: "media/hero/",
  testimonials: "media/testimonials/",
} as const;

const SAFE_MEDIA_KEY_PATTERN = /^[A-Za-z0-9/._-]+$/;

export function isValidPublicMediaKey(key: string): boolean {
  if (!key || key.startsWith("/") || key.includes("..")) return false;
  if (!SAFE_MEDIA_KEY_PATTERN.test(key)) return false;
  return PUBLIC_MEDIA_PREFIXES.some((prefix) => key.startsWith(prefix));
}

export function isS3Configured(): boolean {
  return Boolean(
    endpoint && bucket && process.env.AWS_ACCESS_KEY_ID && process.env.AWS_SECRET_ACCESS_KEY
  );
}

export function getS3Client(): S3Client {
  if (!isS3Configured()) {
    throw new Error(
      "S3 is not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL, and S3_BUCKET."
    );
  }

  if (!client) {
    client = new S3Client({
      endpoint,
      region,
      forcePathStyle: true,
      // Ranged GETs return the checksum of the *whole* object, which fails
      // validation against the partial body. We do not need response checksum
      // validation for media streaming.
      responseChecksumValidation: "WHEN_REQUIRED",
      // Without this, presigned PUT URLs embed a checksum of the empty body,
      // and the real upload fails with `BadDigest`.
      requestChecksumCalculation: "WHEN_REQUIRED",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    });
  }

  return client;
}

/** Stable public URL for an object stored in the private bucket. */
export function publicImageUrl(key: string): string {
  return `/api/images/${key.replace(/^\/+/, "")}`;
}

const PROXY_PREFIX = "/api/images/";

/**
 * Extract the S3 key from a proxy URL, but only for managed `media/` objects.
 * Returns null for external URLs, local paths and product images so callers
 * never delete something they do not own.
 */
export function mediaKeyFromProxyUrl(url: string): string | null {
  if (!url.startsWith(PROXY_PREFIX)) return null;
  const key = url.slice(PROXY_PREFIX.length);
  return key.startsWith("media/") && isValidPublicMediaKey(key) ? key : null;
}

const VIDEO_KEY_PATTERN = /\.(m4v|mov|mp4|webm)$/i;

export function isVideoKey(key: string): boolean {
  return VIDEO_KEY_PATTERN.test(key);
}

/**
 * Short-lived presigned GET URL for an object.
 *
 * Video bytes cannot be proxied through the Vercel function: the storage
 * endpoint (fronted by Cloudflare) rejects non-image content types from
 * datacenter egress with a 403. Redirecting the browser to a presigned URL
 * keeps the bucket private, supports Range requests natively and avoids
 * streaming large files through the function.
 */
export async function getPresignedMediaUrl(
  key: string,
  expiresInSeconds = 60 * 60
): Promise<string> {
  return getSignedUrl(
    getS3Client(),
    new GetObjectCommand({
      Bucket: S3_BUCKET!,
      Key: key,
      ResponseCacheControl: "public, max-age=31536000, immutable",
      ResponseContentDisposition: "inline",
    }),
    { expiresIn: expiresInSeconds }
  );
}

/**
 * Presigned PUT URL so the browser uploads video directly to S3 instead of
 * through the Vercel function (which caps request bodies at 4.5 MB).
 */
export async function getPresignedUploadUrl(
  key: string,
  contentType: string,
  contentLength: number,
  expiresInSeconds = 15 * 60
): Promise<string> {
  return getSignedUrl(
    getS3Client(),
    new PutObjectCommand({
      Bucket: S3_BUCKET!,
      Key: key,
      ContentType: contentType,
      ContentLength: contentLength,
    }),
    {
      expiresIn: expiresInSeconds,
      signableHeaders: new Set(["content-type", "content-length"]),
    }
  );
}

/**
 * Presigned DELETE URL so the admin browser can remove the previous object.
 * The storage endpoint rejects DELETE requests from Vercel's egress, but the
 * browser deletes successfully with the same signature.
 */
export async function getPresignedDeleteUrl(
  key: string,
  expiresInSeconds = 5 * 60
): Promise<string> {
  return getSignedUrl(
    getS3Client(),
    new DeleteObjectCommand({ Bucket: S3_BUCKET!, Key: key }),
    { expiresIn: expiresInSeconds }
  );
}
