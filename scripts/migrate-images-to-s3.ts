/**
 * Migrate existing local product images to S3-compatible object storage.
 *
 * Usage:
 *   bun run images:migrate            # upload + update Postgres
 *   bun run images:migrate --dry-run  # report only, no uploads/writes
 *
 * Uploads are idempotent: deterministic keys are overwritten with the same
 * local file, and database rows are only touched when their URLs change.
 *
 * Images referenced by products.images and collections.image as local paths
 * (/images/... or /uploads/...) are uploaded under the `products/` prefix.
 * Rows are updated to the stable proxy URLs (`/api/images/products/...`).
 * External URLs and already-migrated proxy URLs are left untouched.
 */
import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { Client } from "pg";
import { getS3Client, isS3Configured, S3_BUCKET } from "@/lib/s3";

const LOCK_KEY = 728394001;
const PROXY_PREFIX = "/api/images/";

const MIME_BY_EXT: Record<string, string> = {
  ".avif": "image/avif",
  ".jpeg": "image/jpeg",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

type ProductRow = {
  id: string;
  slug: string;
  images: string[];
};

type CollectionRow = {
  id: string;
  slug: string;
  image: string | null;
};

function isLocalPath(image: string): boolean {
  if (!image.startsWith("/") || image.startsWith(PROXY_PREFIX)) return false;
  const rel = image.replace(/^\/+/, "");
  if (rel.includes("..")) return false;
  return rel.startsWith("images/") || rel.startsWith("uploads/");
}

function s3KeyFor(rel: string): string {
  if (rel.startsWith("images/products/")) {
    return `products/${rel.slice("images/products/".length)}`;
  }
  if (rel.startsWith("images/")) {
    return `products/${rel.slice("images/".length)}`;
  }
  // /uploads/... -> products/uploads/...
  return `products/${rel}`;
}

function publicUrlForKey(key: string): string {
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
    const { rows } = await db.query<ProductRow>(
      "SELECT id, slug, images FROM products ORDER BY sort_order, id"
    );
    const collections = await db.query<CollectionRow>(
      "SELECT id, slug, image FROM collections ORDER BY sort_order, id"
    );

    // Collect every unique local image referenced by a product or collection.
    const localRelPaths = new Set<string>();
    for (const row of rows) {
      for (const image of row.images ?? []) {
        if (isLocalPath(image)) localRelPaths.add(image.replace(/^\/+/, ""));
      }
    }
    for (const row of collections.rows) {
      if (row.image && isLocalPath(row.image)) {
        localRelPaths.add(row.image.replace(/^\/+/, ""));
      }
    }

    console.log(
      `Found ${rows.length} products and ${collections.rows.length} collections referencing ${localRelPaths.size} local image file(s).`
    );

    const mapping = new Map<string, string>();
    let uploaded = 0;
    const missing: string[] = [];

    for (const rel of [...localRelPaths].sort()) {
      const abs = path.resolve(process.cwd(), "public", rel);
      const stat = await fs.stat(abs).catch(() => null);
      if (!stat?.isFile()) {
        missing.push(rel);
        console.warn(`  MISSING ${rel}`);
        continue;
      }

      const key = s3KeyFor(rel);
      const url = publicUrlForKey(key);
      mapping.set(rel, url);

      if (dryRun) {
        console.log(`  would upload ${rel} -> ${key}`);
        continue;
      }

      const Body = await fs.readFile(abs);
      await uploadObject(key, abs, Body);
      uploaded += 1;
      console.log(`  upload  ${rel} -> ${key}`);
    }

    if (dryRun) {
      console.log(`\nDry run complete. Would upload ${mapping.size} image(s).`);
      return;
    }

    console.log(
      `\nS3 uploads complete: ${uploaded} uploaded, ${missing.length} missing.`
    );

    // Apply URL changes under the same advisory lock the app uses, so we do not
    // race with a concurrent read-modify-write of the store document.
    await db.query("BEGIN");
    await db.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);

    const backup: Record<string, string[]> = {};
    const collectionBackup: Record<string, string> = {};
    let updatedProducts = 0;
    let updatedCollections = 0;

    try {
      const fresh = await db.query<ProductRow>(
        "SELECT id, slug, images FROM products ORDER BY sort_order, id"
      );

      for (const row of fresh.rows) {
        const oldImages = Array.isArray(row.images) ? row.images : [];
        let changed = false;
        const nextImages = oldImages.map((image) => {
          if (!isLocalPath(image)) return image;
          const rel = image.replace(/^\/+/, "");
          const mapped = mapping.get(rel);
          if (!mapped) return image;
          changed = true;
          return mapped;
        });

        if (!changed) continue;

        backup[row.id] = oldImages;
        await db.query(
          "UPDATE products SET images = $1::jsonb, updated_at = now() WHERE id = $2",
          [JSON.stringify(nextImages), row.id]
        );
        updatedProducts += 1;
      }

      const freshCollections = await db.query<CollectionRow>(
        "SELECT id, slug, image FROM collections ORDER BY sort_order, id"
      );

      for (const row of freshCollections.rows) {
        if (!row.image || !isLocalPath(row.image)) continue;
        const rel = row.image.replace(/^\/+/, "");
        const mapped = mapping.get(rel);
        if (!mapped) continue;

        collectionBackup[row.id] = row.image;
        await db.query("UPDATE collections SET image = $1 WHERE id = $2", [
          mapped,
          row.id,
        ]);
        updatedCollections += 1;
      }

      await db.query("COMMIT");
    } catch (err) {
      await db.query("ROLLBACK").catch(() => {});
      throw err;
    }

    if (Object.keys(backup).length > 0) {
      const backupPath = path.join(
        os.tmpdir(),
        `atelier-image-migration-backup-${Date.now()}.json`
      );
      await fs.writeFile(backupPath, JSON.stringify(backup, null, 2), "utf8");
      console.log(`Backup of prior product image arrays: ${backupPath}`);
    }

    if (Object.keys(collectionBackup).length > 0) {
      const backupPath = path.join(
        os.tmpdir(),
        `atelier-collection-image-migration-backup-${Date.now()}.json`
      );
      await fs.writeFile(
        backupPath,
        JSON.stringify(collectionBackup, null, 2),
        "utf8"
      );
      console.log(`Backup of prior collection images: ${backupPath}`);
    }

    console.log(
      `Updated ${updatedProducts} product row(s) and ${updatedCollections} collection(s).`
    );
  } finally {
    await db.end();
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
