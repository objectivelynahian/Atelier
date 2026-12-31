import fs from "node:fs";
import path from "node:path";
import { ensureSchemaForDeploy, getPool } from "@/lib/db";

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

async function main() {
  loadEnv();

  // DDL work should use the direct (non-pooled) connection when available.
  process.env.DATABASE_URL =
    process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;

  if (!process.env.DATABASE_URL) {
    throw new Error(
      "No DATABASE_URL found. Run `neon deploy` or set DATABASE_URL before building."
    );
  }

  await ensureSchemaForDeploy();
  await getPool()
    .end()
    .catch(() => {});
  console.log("Database schema is up to date.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
