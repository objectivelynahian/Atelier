/**
 * Migrate the homepage hero video/poster from local `public/` paths to
 * S3-compatible object storage.
 *
 * Usage:
 *   bun run hero:migrate              # upload + update Postgres
 *   bun run hero:migrate --dry-run    # report only, no uploads/writes
 *   bun run hero:migrate --upload-only # upload files, leave Postgres untouched
 *
 * Uploads are idempotent: deterministic keys are overwritten with the same
 * local file, and the homepage row is only touched when a URL changes.
 *
 * Local paths (`/video/...`, `/images/...`, `/uploads/...`) referenced by
 * `homepage.hero.videoSrc` and `homepage.hero.imageSrc` are uploaded under the
 * `media/` prefix. Rows are updated to the stable proxy URLs
 * (`/api/images/media/...`). External URLs and already-migrated proxy URLs are
 * left untouched.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { Client } from "pg";
import { getS3Client, isS3Configured, S3_BUCKET } from "@/lib/s3";

const LOCK_KEY = 728394001;
const PROXY_PREFIX = "/api/images/";
const MEDIA_PREFIX = "media/";

const MIME_BY_EXT: Record<string, string> = {
  ".avif": "image/avif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".m4v": "video/x-m4v",
  ".mov": "video/quicktime",
  ".mp4": "video/mp4",
  ".png": "image/png",
  ".webm": "video/webm",
  ".webp": "image/webp",
};

type HeroMedia = {
  videoSrc?: string;
  imageSrc?: string;
  [key: string]: unknown;
};

type HomepageData = {
  hero?: HeroMedia;
  [key: string]: unknown;
};

function isLocalPath(image: string): boolean {
  if (!image.startsWith("/") || image.startsWith(PROXY_PREFIX)) return false;
  const rel = image.replace(/^\/+/, "");
  if (!rel || rel.includes("..")) return false;
  return rel.startsWith("video/") || rel.startsWith("images/") || rel.startsWith("uploads/");
}

function s3KeyFor(rel: string): string {
  // public/video/foo.mp4 -> media/video/foo.mp4
  return `${MEDIA_PREFIX}${rel}`;
}

function proxyUrlForKey(key: string): string {
  return `${PROXY_PREFIX}${key}`;
}

function contentTypeFor(filePath: string): string {
  return MIME_BY_EXT[path.extname(filePath).toLowerCase()] || "application/octet-stream";
}

async function uploadObject(key: string, abs: string, body: Buffer): Promise<void> {
  await getS3Client().send(
    new PutObjectCommand({
      Bucket: S3_BUCKET,
      Key: key,
      Body: body,
      ContentType: contentTypeFor(abs),
      ContentDisposition: "inline",
      CacheControl: "public, max-age=31536000, immutable",
    })
  );
}

async function main() {
  const args = new Set(process.argv.slice(2));
  const dryRun = args.has("--dry-run");
  const uploadOnly = args.has("--upload-only");

  if (!isS3Configured()) {
    throw new Error(
      "S3 is not configured. Set AWS_ACCESS_KEY_ID, AWS_SECRET_ACCESS_KEY, AWS_ENDPOINT_URL, and S3_BUCKET."
    );
  }

  const connectionString =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL or DATABASE_URL_UNPOOLED is required.");
  }

  const db = new Client({ connectionString });
  await db.connect();

  try {
    const { rows } = await db.query<{ data: HomepageData }>(
      "SELECT data FROM homepage WHERE id = 1"
    );
    const hero = rows[0]?.data?.hero;
    if (!hero) {
      throw new Error("homepage.hero not found in Postgres; nothing to migrate.");
    }

    const localPaths = new Set<string>();
    for (const field of ["videoSrc", "imageSrc"] as const) {
      const value = hero[field];
      if (typeof value === "string" && isLocalPath(value)) localPaths.add(value);
    }

    console.log(
      `Found ${localPaths.size} local hero media file(s) to migrate.`
    );

    const mapping = new Map<string, string>();
    const missing: string[] = [];

    for (const localPath of [...localPaths].sort()) {
      const rel = localPath.replace(/^\/+/, "");
      const abs = path.resolve(process.cwd(), "public", rel);
      const stat = await fs.stat(abs).catch(() => null);
      if (!stat?.isFile()) {
        missing.push(localPath);
        console.warn(`  MISSING ${localPath}`);
        continue;
      }

      const key = s3KeyFor(rel);
      mapping.set(localPath, proxyUrlForKey(key));

      if (dryRun) {
        console.log(`  would upload ${localPath} -> ${key}`);
        continue;
      }

      const body = await fs.readFile(abs);
      await uploadObject(key, abs, body);
      console.log(`  upload  ${localPath} -> ${key}`);
    }

    if (dryRun) {
      console.log(`\nDry run complete. Would upload ${mapping.size} file(s).`);
      return;
    }

    console.log(
      `\nS3 uploads complete: ${mapping.size} uploaded, ${missing.length} missing.`
    );

    if (uploadOnly) {
      console.log("Upload-only mode: homepage row left unchanged.");
      return;
    }

    if (mapping.size === 0) {
      console.log("Nothing to update in Postgres.");
      return;
    }

    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);

    let updated = 0;
    const backup: Partial<HeroMedia> = {};

    try {
      const fresh = await db.query<{ data: HomepageData }>(
        "SELECT data FROM homepage WHERE id = 1 FOR UPDATE"
      );
      const data = fresh.rows[0]?.data;
      if (!data?.hero) {
        throw new Error("homepage.hero disappeared while migrating.");
      }

      const nextHero: HeroMedia = { ...data.hero };
      for (const field of ["videoSrc", "imageSrc"] as const) {
        const value = data.hero[field];
        if (typeof value !== "string") continue;
        const mapped = mapping.get(value);
        if (!mapped) continue;
        backup[field] = value;
        nextHero[field] = mapped;
        updated += 1;
      }

      if (updated > 0) {
        await db.query("UPDATE homepage SET data = $1 WHERE id = 1", [
          JSON.stringify({ ...data, hero: nextHero }),
        ]);
      }

      await db.query("COMMIT");
    } catch (err) {
      await db.query("ROLLBACK").catch(() => {});
      throw err;
    }

    if (Object.keys(backup).length > 0) {
      const backupPath = path.join(
        os.tmpdir(),
        `atelier-hero-media-migration-backup-${Date.now()}.json`
      );
      await fs.writeFile(backupPath, JSON.stringify(backup, null, 2), "utf8");
      console.log(`Backup of prior hero media fields: ${backupPath}`);
    }

    console.log(`Updated ${updated} hero field(s).`);
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
