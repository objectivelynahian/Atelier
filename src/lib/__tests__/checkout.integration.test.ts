import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import type { PoolClient } from "pg";
import { ensureSchema, getPool } from "@/lib/db";
import { createPublicOrder, OrderValidationError } from "@/lib/orderService";
import { MAX_ITEM_QUANTITY } from "@/lib/utils";

/* ------------------------------------------------------------------ */
/* Test database safety + setup                                        */
/* ------------------------------------------------------------------ */

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL?.trim();

function parsePostgresTarget(raw: string): {
  host: string;
  database: string;
} {
  const url = new URL(raw);
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("TEST_DATABASE_URL must use postgres:// or postgresql://");
  }
  // Treat pooled and direct endpoints for the same Neon host as one target.
  const host = url.hostname
    .toLowerCase()
    .replace(/-pooler(?=\.)/, "");
  const database = decodeURIComponent(url.pathname.replace(/^\/+/, "")).toLowerCase();
  return { host, database };
}

if (!TEST_DATABASE_URL) {
  throw new Error(
    "TEST_DATABASE_URL is required for integration tests. Point it at a dedicated test database; integration tests will not run against DATABASE_URL."
  );
}

const testTarget = parsePostgresTarget(TEST_DATABASE_URL);

const DB_ENV_KEYS = new Set([
  "DATABASE_URL",
  "DATABASE_URL_UNPOOLED",
  "NEON_DATABASE_URL",
]);

/** Bun test does not auto-load .env.local, so inspect env files explicitly. */
function readEnvFileDatabaseUrls(): string[] {
  const urls: string[] = [];
  const files = [
    ".env",
    ".env.local",
    ".env.development",
    ".env.development.local",
    ".env.production",
    ".env.production.local",
  ];
  for (const file of files) {
    const filePath = path.resolve(process.cwd(), file);
    if (!fs.existsSync(filePath)) continue;
    for (const line of fs.readFileSync(filePath, "utf8").split(/\r?\n/)) {
      const match = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
      if (!match || !DB_ENV_KEYS.has(match[1])) continue;
      let value = match[2];
      if (
        (value.startsWith('"') && value.endsWith('"')) ||
        (value.startsWith("'") && value.endsWith("'"))
      ) {
        value = value.slice(1, -1);
      }
      if (value.trim()) urls.push(value.trim());
    }
  }
  return urls;
}

const forbiddenUrls = Array.from(
  new Set(
    [
      process.env.DATABASE_URL,
      process.env.DATABASE_URL_UNPOOLED,
      process.env.NEON_DATABASE_URL,
      ...readEnvFileDatabaseUrls(),
    ].filter((value): value is string => Boolean(value && value.trim()))
  )
);

for (const raw of forbiddenUrls) {
  try {
    const target = parsePostgresTarget(raw);
    if (
      target.host === testTarget.host &&
      target.database === testTarget.database
    ) {
      throw new Error(
        "Refusing to run integration tests: TEST_DATABASE_URL points at the development/production database. Use a dedicated test database."
      );
    }
  } catch (error) {
    if (error instanceof Error && error.message.startsWith("Refusing")) {
      throw error;
    }
    // Ignore malformed non-test env values; TEST_DATABASE_URL itself was parsed above.
  }
}

// The db helpers read DATABASE_URL when the pool is first created. Redirect
// this test process to the dedicated test database before any DB call.
process.env.DATABASE_URL = TEST_DATABASE_URL;

const TEST_PRODUCT_ID = "test-prod-checkout";
const TEST_OOS_PRODUCT_ID = "test-prod-checkout-oos";
const BASELINE_SEQUENCE = 0;

const TEST_VARIANTS = [
  { size: "Small", price: 1000, costPrice: 400 },
  { size: "Medium", price: 2000, costPrice: 800 },
  { size: "Large", price: 3500, costPrice: 1400 },
  { size: "Extra Large", price: 6000, costPrice: 2400 },
];

async function resetTestSchema(): Promise<void> {
  await ensureSchema();
  const pool = getPool();
  await pool.query(`
    TRUNCATE TABLE
      product_collections,
      product_delivered_counts,
      orders,
      products,
      collections,
      banners,
      restock_requests,
      offers,
      settings,
      homepage,
      policies,
      about,
      admin,
      app_meta,
      rate_limits
    RESTART IDENTITY CASCADE
  `);

  const now = new Date().toISOString();
  await pool.query(
    `INSERT INTO products (
      id, slug, name, brand, description, images, in_stock, is_featured,
      is_best_seller, variants, attributes, category, edition, material,
      tagline, created_at, updated_at, sort_order
    ) VALUES (
      $1, $2, $3, $4, $5, $6::jsonb, $7, false,
      false, $8::jsonb, NULL, NULL, NULL, NULL,
      NULL, $9, $9, 0
    )`,
    [
      TEST_PRODUCT_ID,
      "test-checkout-product",
      "Test Product",
      "Test House",
      "Integration fixture product",
      JSON.stringify(["/images/test.webp"]),
      true,
      JSON.stringify(TEST_VARIANTS),
      now,
    ]
  );
  await pool.query(
    `INSERT INTO products (
      id, slug, name, brand, description, images, in_stock, is_featured,
      is_best_seller, variants, attributes, category, edition, material,
      tagline, created_at, updated_at, sort_order
    ) VALUES (
      $1, $2, $3, $4, $5, $6::jsonb, $7, false,
      false, $8::jsonb, NULL, NULL, NULL, NULL,
      NULL, $9, $9, 1
    )`,
    [
      TEST_OOS_PRODUCT_ID,
      "test-checkout-product-oos",
      "Out Of Stock Product",
      "Test House",
      "Integration fixture out-of-stock product",
      JSON.stringify(["/images/test-oos.webp"]),
      false,
      JSON.stringify(TEST_VARIANTS),
      now,
    ]
  );
  await pool.query("INSERT INTO settings (id, data) VALUES (1, $1::jsonb)", [
    JSON.stringify({
      storeName: "Atelier Test",
      bkashNumber: "01700000000",
      deliveryInsideDhaka: 80,
      deliveryOutsideDhaka: 130,
      bestSellerMode: "auto",
      contactPhone: "+8801700000000",
      contactEmail: "test@example.com",
      address: "Test Address",
      businessHours: "Test Hours",
      facebookUrl: "",
      instagramUrl: "",
      whatsappNumber: "",
      ribbonEnabled: false,
      ribbonBackground: "#000000",
      ribbonTextColor: "#ffffff",
    }),
  ]);
  await pool.query(
    "INSERT INTO app_meta (key, value) VALUES ('state', $1::jsonb)",
    [JSON.stringify({ version: 1, orderSequence: BASELINE_SEQUENCE })]
  );
}

async function readOrderSequence(): Promise<number> {
  const result = await getPool().query(
    "SELECT value FROM app_meta WHERE key = 'state'"
  );
  return Number(
    (result.rows[0]?.value as { orderSequence?: number } | undefined)
      ?.orderSequence ?? 0
  );
}

async function countOrdersByIdempotencyKey(key: string): Promise<number> {
  const result = await getPool().query(
    "SELECT count(*)::int AS count FROM orders WHERE idempotency_key = $1",
    [key]
  );
  return Number(result.rows[0]?.count ?? 0);
}

async function withRollbackClient<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    try {
      return await fn(client);
    } finally {
      await client.query("ROLLBACK").catch(() => {});
    }
  } finally {
    client.release();
  }
}

function makePayload(idempotencyKey?: string) {
  return {
    ...(idempotencyKey ? { idempotencyKey } : {}),
    customerName: "Integration Tester",
    phone: "01712345678",
    email: "tester@example.com",
    areaDistrict: "Gulshan, Dhaka",
    address: "House 10, Road 5",
    deliveryArea: "inside_dhaka" as const,
    paymentMethod: "cod" as const,
    items: [
      {
        productId: TEST_PRODUCT_ID,
        size: "Small",
        quantity: 99, // exceeds MAX_ITEM_QUANTITY (10)
      },
    ],
  };
}

beforeAll(async () => {
  await resetTestSchema();
});

afterAll(async () => {
  await getPool()
    .end()
    .catch(() => {});
});

/* ------------------------------------------------------------------ */
/* Integration tests                                                   */
/* ------------------------------------------------------------------ */

describe("Integration: Order Service (PostgreSQL)", () => {
  test("creates and deduplicates an order inside a caller-owned transaction, then rolls back", async () => {
    const key = `test-idem-${crypto.randomUUID()}`;
    const sequenceBefore = await readOrderSequence();
    let orderId = "";

    await withRollbackClient(async (client) => {
      const first = await createPublicOrder(makePayload(key), null, client);
      orderId = first.order.id;
      expect(first.deduplicated).toBe(false);
      expect(first.order.items[0].quantity).toBe(MAX_ITEM_QUANTITY);

      const visible = await client.query(
        "SELECT id FROM orders WHERE id = $1",
        [orderId]
      );
      expect(visible.rowCount).toBe(1);

      const second = await createPublicOrder(makePayload(key), null, client);
      expect(second.deduplicated).toBe(true);
      expect(second.order.orderNumber).toBe(first.order.orderNumber);
    });

    // Caller-owned transaction was rolled back by the test, not by the service.
    expect(await countOrdersByIdempotencyKey(key)).toBe(0);
    expect(await readOrderSequence()).toBe(sequenceBefore);

    // The client must still be usable after the service returns.
    const probe = await getPool().query("SELECT 1 AS ok");
    expect(probe.rows[0]?.ok).toBe(1);
  });

  test("propagates validation errors and leaves cleanup to the caller", async () => {
    const key = `test-oos-${crypto.randomUUID()}`;
    const sequenceBefore = await readOrderSequence();

    await withRollbackClient(async (client) => {
      await expect(
        createPublicOrder(
          {
            ...makePayload(key),
            items: [
              {
                productId: TEST_OOS_PRODUCT_ID,
                size: "Small",
                quantity: 1,
              },
            ],
          },
          null,
          client
        )
      ).rejects.toThrow(OrderValidationError);

      const visible = await client.query(
        "SELECT id FROM orders WHERE idempotency_key = $1",
        [key]
      );
      expect(visible.rowCount).toBe(0);
    });

    expect(await countOrdersByIdempotencyKey(key)).toBe(0);
    expect(await readOrderSequence()).toBe(sequenceBefore);
  });

  test("deduplicates concurrent requests sharing an idempotency key using independent connections", async () => {
    const key = `test-concurrent-${crypto.randomUUID()}`;
    const sequenceBefore = await readOrderSequence();
    const baselineOrderCount = Number(
      (await getPool().query("SELECT count(*)::int AS count FROM orders"))
        .rows[0]?.count ?? 0
    );

    try {
      const [first, second] = await Promise.all([
        createPublicOrder(makePayload(key)),
        createPublicOrder(makePayload(key)),
      ]);

      const results = [first, second];
      expect(results.filter((r) => r.deduplicated === false).length).toBe(1);
      expect(results.filter((r) => r.deduplicated === true).length).toBe(1);
      expect(first.order.orderNumber).toBe(second.order.orderNumber);
      expect(first.order.id).toBe(second.order.id);
      expect(await countOrdersByIdempotencyKey(key)).toBe(1);
      expect(await readOrderSequence()).toBe(sequenceBefore + 1);
    } finally {
      // This test commits via the production-managed transactions, so clean
      // up the committed row and restore the fixture sequence explicitly.
      await getPool().query("DELETE FROM orders WHERE idempotency_key = $1", [
        key,
      ]);
      await getPool().query(
        `UPDATE app_meta
         SET value = jsonb_set(value, '{orderSequence}', to_jsonb($1::int), true)
         WHERE key = 'state'`,
        [sequenceBefore]
      );
    }

    expect(await countOrdersByIdempotencyKey(key)).toBe(0);
    expect(await readOrderSequence()).toBe(BASELINE_SEQUENCE);
    const finalCount = Number(
      (await getPool().query("SELECT count(*)::int AS count FROM orders"))
        .rows[0]?.count ?? 0
    );
    expect(finalCount).toBe(baselineOrderCount);
  });
});
