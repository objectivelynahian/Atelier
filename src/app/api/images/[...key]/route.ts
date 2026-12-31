import { Readable } from "node:stream";
import { GetObjectCommand } from "@aws-sdk/client-s3";
import {
  getPresignedMediaUrl,
  getS3Client,
  isS3Configured,
  isVideoKey,
  isValidPublicMediaKey,
  S3_BUCKET,
} from "@/lib/s3";

export const runtime = "nodejs";

/** Buffer responses up to this size so Content-Length/Content-Range survive. */
const MAX_BUFFERED_BYTES = 8 * 1024 * 1024;

/**
 * Only single byte ranges are forwarded to S3. Multi-range requests (rare, and
 * not useful for the `<video>` element) fall back to a full response.
 */
function parseRange(range: string | null): string | undefined {
  if (!range) return undefined;
  const trimmed = range.trim();
  return /^bytes=\d*-\d*$/.test(trimmed) ? trimmed : undefined;
}

function commonHeaders(contentType?: string, contentLength?: number, etag?: string): Headers {
  const headers = new Headers();
  headers.set("Content-Type", contentType || "application/octet-stream");
  headers.set("Accept-Ranges", "bytes");
  if (contentLength !== undefined) {
    headers.set("Content-Length", String(contentLength));
  }
  if (etag) {
    headers.set("ETag", etag);
  }
  headers.set(
    "Cache-Control",
    "public, max-age=31536000, immutable, s-maxage=31536000"
  );
  // Media is served inline from our own origin. Prevent MIME sniffing and
  // neuter script execution for legacy SVG objects.
  headers.set("X-Content-Type-Options", "nosniff");
  headers.set(
    "Content-Security-Policy",
    "default-src 'none'; style-src 'unsafe-inline'; sandbox"
  );
  return headers;
}

/** Read a small object fully so the response keeps an exact Content-Length. */
async function readBody(
  body: Readable | ReadableStream,
  length: number | undefined
): Promise<Uint8Array | ReadableStream> {
  if (length !== undefined && length <= MAX_BUFFERED_BYTES) {
    if (body instanceof Readable) {
      const chunks: Buffer[] = [];
      for await (const chunk of body) {
        chunks.push(Buffer.from(chunk));
      }
      return Buffer.concat(chunks);
    }

    const reader = (body as ReadableStream<Uint8Array>).getReader();
    const chunks: Uint8Array[] = [];
    let total = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      chunks.push(value);
      total += value.length;
    }
    const out = new Uint8Array(total);
    let offset = 0;
    for (const chunk of chunks) {
      out.set(chunk, offset);
      offset += chunk.length;
    }
    return out;
  }

  return body instanceof Readable
    ? (Readable.toWeb(body) as unknown as ReadableStream)
    : body;
}

async function loadMedia(req: Request, key: string): Promise<Response> {
  if (!isS3Configured()) {
    return new Response("Image storage is not configured.", { status: 500 });
  }
  if (!isValidPublicMediaKey(key)) {
    return new Response("Not found", { status: 404 });
  }

  try {
    // Video is redirected to a presigned S3 URL instead of being proxied: the
    // storage endpoint blocks non-image responses from Vercel's egress, and
    // direct delivery also gives native Range support without function cost.
    if (isVideoKey(key)) {
      const signedUrl = await getPresignedMediaUrl(key);
      // Presigned URLs live for 1 hour. Cache the redirect for 5 minutes at
      // the edge/browser so repeat page views do not invoke the function.
      return new Response(null, {
        status: 307,
        headers: {
          Location: signedUrl,
          "Cache-Control": "public, max-age=300, s-maxage=300",
          "X-Content-Type-Options": "nosniff",
          "Content-Security-Policy": "default-src 'none'; sandbox",
        },
      });
    }

    const range = parseRange(req.headers.get("range"));
    const object = await getS3Client().send(
      new GetObjectCommand({
        Bucket: S3_BUCKET,
        Key: key,
        ...(range ? { Range: range } : {}),
      })
    );

    if (!object.Body) {
      return new Response("Not found", { status: 404 });
    }

    // This S3 endpoint rejects HeadObject, so HEAD is served from GetObject.
    // The body is discarded below without being read.
    if (req.method === "HEAD") {
      const stream = object.Body as { destroy?: () => void };
      stream.destroy?.();
      return new Response(null, {
        status: 200,
        headers: commonHeaders(object.ContentType, object.ContentLength, object.ETag),
      });
    }

    const headers = commonHeaders(
      object.ContentType,
      object.ContentLength,
      object.ETag
    );

    let status = 200;

    // S3 answers a ranged GetObject with 206 + Content-Range. When the range
    // covers the whole object (e.g. `bytes=0-`, which browsers send for media),
    // answer 200 instead so the CDN can cache the complete response.
    if (object.ContentRange) {
      const match = /^bytes (\d+)-(\d+)\/(\d+)$/.exec(object.ContentRange);
      const coversWholeObject =
        match !== null &&
        Number(match[1]) === 0 &&
        Number(match[2]) === Number(match[3]) - 1 &&
        Number(match[3]) === object.ContentLength;

      if (!coversWholeObject) {
        status = 206;
        headers.set("Content-Range", object.ContentRange);
      }
    }

    const body = await readBody(
      object.Body as unknown as Readable | ReadableStream,
      object.ContentLength
    );
    return new Response(body as BodyInit, { status, headers });
  } catch (err) {
    const name = (err as Error).name;
    const httpStatus = (err as { $metadata?: { httpStatusCode?: number } })
      .$metadata?.httpStatusCode;

    if (name === "NoSuchKey" || name === "NotFound" || httpStatus === 404) {
      return new Response("Not found", { status: 404 });
    }
    if (name === "InvalidRange" || httpStatus === 416) {
      return new Response("Range Not Satisfiable", {
        status: 416,
        headers: { "Accept-Ranges": "bytes" },
      });
    }
    console.error(
      "S3 media read failed",
      JSON.stringify({
        key,
        name,
        message: (err as Error).message,
        status: httpStatus,
        code: (err as { Code?: string }).Code,
        requestId: (err as { $metadata?: { requestId?: string } }).$metadata
          ?.requestId,
      })
    );
    return new Response("Media unavailable", { status: 502 });
  }
}

export async function GET(
  req: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key } = await params;
  return loadMedia(req, key.join("/"));
}

export async function HEAD(
  req: Request,
  { params }: { params: Promise<{ key: string[] }> }
) {
  const { key } = await params;
  return loadMedia(req, key.join("/"));
}
