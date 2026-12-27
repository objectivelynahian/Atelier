import fs from "node:fs";
import path from "node:path";
import { getPool, importDatabase } from "@/lib/db";
import type { Database } from "@/types/store";

function loadEnv() {
  const values: Record<string, string> = {};

  for (const file of [".env", ".env.local"]) {
    const filePath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(filePath)) continue;

    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match) continue;
      let value = match[2];
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      values[match[1]] = value;
    }
  }

  for (const [key, value] of Object.entries(values)) {
    if (!process.env[key]) process.env[key] = value;
  }
}

function redactDatabaseUrl(url: string | undefined): string {
  if (!url) return "(missing)";
  return url.replace(/:\/\/([^:]+):[^@]+@/, "://$1:***@");
}

async function main() {
  loadEnv();

  // DDL/migration work should use the direct (non-pooled) connection.
  process.env.DATABASE_URL =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  if (!process.env.DATABASE_URL) {
    throw new Error(
      "No DATABASE_URL found. Run `neon deploy` first to pull Neon env vars."
    );
  }

  const sourceArg = process.argv[2];
  const sourcePath = path.resolve(
    process.cwd(),
    sourceArg && !sourceArg.startsWith("--")
      ? sourceArg
      : "data/seed-db.json"
  );
  const force = process.argv.includes("--force");

  if (!fs.existsSync(sourcePath)) {
    throw new Error(`Source database file not found: ${sourcePath}`);
  }

  const raw = fs.readFileSync(sourcePath, "utf8");
  const db = JSON.parse(raw) as Database;

  if (
    !db ||
    !Array.isArray(db.products) ||
    !Array.isArray(db.orders) ||
    !Array.isArray(db.collections)
  ) {
    throw new Error("Source file does not look like a Atelier database.");
  }

  console.log(`Source: ${sourcePath}`);
  console.log(`Target: ${redactDatabaseUrl(process.env.DATABASE_URL)}`);
  console.log(
    `Data:   ${db.products.length} products, ${db.collections.length} collections, ` +
      `${db.orders.length} orders, ${db.banners.length} banners, orderSequence=${db.orderSequence}`
  );

  const result = await importDatabase(db, { force });
  if (result.imported) {
    console.log("Migration complete: source data imported into Neon Postgres.");
  } else {
    console.log(`Skipped: ${result.reason}`);
  }
}

main()
  .catch((error) => {
    console.error("Migration failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await getPool().end().catch(() => {});
  });
