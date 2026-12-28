import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";
import { computeDeliveredProductCounts } from "@/lib/analytics";
import { DEFAULT_ABOUT } from "@/lib/about";
import { DEFAULT_POLICIES } from "@/lib/policies";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials";
import { createSeedDatabase } from "@/lib/seed";
import { toPublicProduct } from "@/lib/utils";
import type {
  AboutConfig,
  AdminAccount,
  BannerMessage,
  Collection,
  Database,
  HomepageConfig,
  Offer,
  Order,
  OrderItem,
  OrderStatusEvent,
  PoliciesConfig,
  Product,
  ProductCollection,
  ProductVariant,
  PublicProduct,
  RestockRequest,
  Settings,
} from "@/types/store";

/**
 * Postgres-backed store.
 *
 * The app was originally built around a single JSON document. To keep the
 * existing service/API layer intact while moving to Neon Postgres, the
 * document is persisted across normalized tables (with JSONB for nested
 * value objects such as variants/order line snapshots).
 *
 * `mutateDb` takes a Postgres advisory lock so concurrent writes from multiple
 * server instances are serialized, then reads, mutates, and writes the full
 * state back inside one transaction.
 */

const LOCK_KEY = 728394001;

const SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS products (
  id text PRIMARY KEY,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  brand text NOT NULL,
  description text NOT NULL DEFAULT '',
  images jsonb NOT NULL DEFAULT '[]'::jsonb,
  in_stock boolean NOT NULL DEFAULT true,
  is_featured boolean NOT NULL DEFAULT false,
  is_best_seller boolean NOT NULL DEFAULT false,
  variants jsonb NOT NULL DEFAULT '[]'::jsonb,
  attributes jsonb,
  category text,
  edition text,
  material text,
  tagline text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS collections (
  id text PRIMARY KEY,
  name text NOT NULL,
  slug text NOT NULL UNIQUE,
  sort_order integer NOT NULL DEFAULT 0,
  description text NOT NULL DEFAULT '',
  tagline text NOT NULL DEFAULT '',
  image text
);

CREATE TABLE IF NOT EXISTS product_collections (
  product_id text NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  collection_id text NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  PRIMARY KEY (product_id, collection_id)
);

CREATE TABLE IF NOT EXISTS orders (
  id text PRIMARY KEY,
  order_number text NOT NULL UNIQUE,
  idempotency_key text UNIQUE,
  access_token_hash text,
  customer_name text NOT NULL,
  phone text NOT NULL,
  email text,
  area_district text,
  delivery_area text NOT NULL,
  address text NOT NULL DEFAULT '',
  note text NOT NULL DEFAULT '',
  payment_method text NOT NULL,
  bkash_txn_id text,
  bkash_sender_number text,
  status text NOT NULL,
  payment_status text NOT NULL,
  source text NOT NULL,
  created_by text NOT NULL,
  items jsonb NOT NULL DEFAULT '[]'::jsonb,
  subtotal integer NOT NULL DEFAULT 0,
  discount integer NOT NULL DEFAULT 0,
  delivery_charge integer NOT NULL DEFAULT 0,
  total integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  seen_by_admin boolean NOT NULL DEFAULT false,
  status_history jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS orders_created_at_idx ON orders (created_at DESC);
CREATE INDEX IF NOT EXISTS orders_order_number_idx ON orders (lower(order_number));

CREATE TABLE IF NOT EXISTS banners (
  id text PRIMARY KEY,
  text text NOT NULL,
  link text,
  active boolean NOT NULL DEFAULT true,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE TABLE IF NOT EXISTS restock_requests (
  id text PRIMARY KEY,
  product_id text NOT NULL,
  product_name text NOT NULL,
  customer_name text NOT NULL,
  phone text NOT NULL,
  email text,
  status text,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL,
  sort_order integer NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS restock_requests_created_at_idx ON restock_requests (created_at DESC);

CREATE TABLE IF NOT EXISTS offers (
  id text PRIMARY KEY,
  scope text NOT NULL,
  target_id text,
  discount_type text NOT NULL,
  percentage integer,
  prices jsonb NOT NULL DEFAULT '[]'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL,
  updated_at timestamptz NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS homepage (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS policies (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS about (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  data jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS admin (
  id smallint PRIMARY KEY DEFAULT 1 CHECK (id = 1),
  identifier text NOT NULL,
  password_hash text NOT NULL,
  salt text NOT NULL
);

CREATE TABLE IF NOT EXISTS app_meta (
  key text PRIMARY KEY,
  value jsonb NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  key text PRIMARY KEY,
  count integer NOT NULL,
  reset_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS rate_limits_reset_at_idx ON rate_limits (reset_at);
`;

/* ------------------------------------------------------------------ */
/* Connection                                                          */
/* ------------------------------------------------------------------ */

const globalForPg = globalThis as typeof globalThis & {
  __atelierPgPool?: Pool;
};

export function getPool(): Pool {
  if (!globalForPg.__atelierPgPool) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error(
        "DATABASE_URL is not set. Run `neon deploy` to pull Neon env vars into .env.local."
      );
    }

    const pool = new Pool({
      connectionString,
      max: Number(process.env.PG_POOL_MAX ?? 5),
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
    pool.on("error", (error) => {
      console.error("[db] unexpected Postgres pool error", error);
    });
    // On Vercel, keep the function instance alive long enough to drain idle
    // Postgres connections. This is a no-op outside Vercel.
    attachDatabasePool(pool);
    globalForPg.__atelierPgPool = pool;
  }
  return globalForPg.__atelierPgPool;
}

let schemaPromise: Promise<void> | null = null;

export async function ensureSchema(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = (async () => {
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        await client.query(SCHEMA_SQL);
        await client.query("COMMIT");
      } catch (error) {
        await client.query("ROLLBACK").catch(() => {});
        throw error;
      } finally {
        client.release();
      }
    })().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

/* ------------------------------------------------------------------ */
/* Row mapping                                                         */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown>;

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value);
}

function asNullableString(value: unknown): string | null {
  return value == null ? null : String(value);
}

function mapProduct(row: Row): Product {
  return {
    id: String(row.id),
    slug: String(row.slug),
    name: String(row.name),
    brand: String(row.brand),
    description: String(row.description ?? ""),
    images: (row.images as string[]) ?? [],
    inStock: Boolean(row.in_stock),
    isFeatured: Boolean(row.is_featured),
    isBestSeller: Boolean(row.is_best_seller),
    variants: ((row.variants as ProductVariant[]) ?? []).map((variant) => ({
      size: variant.size,
      price: Number(variant.price),
      costPrice:
        variant.costPrice === null || variant.costPrice === undefined
          ? null
          : Number(variant.costPrice),
    })),
    attributes: (row.attributes as Product["attributes"]) ?? null,
    category: (row.category as Product["category"]) ?? null,
    edition: (row.edition as Product["edition"]) ?? null,
    material: asNullableString(row.material),
    tagline: asNullableString(row.tagline),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapCollection(row: Row): Collection {
  return {
    id: String(row.id),
    name: String(row.name),
    slug: String(row.slug),
    sortOrder: Number(row.sort_order),
    description: String(row.description ?? ""),
    tagline: String(row.tagline ?? ""),
    image: asNullableString(row.image),
  };
}

function mapRestockRequest(row: Row): RestockRequest {
  const status =
    row.status === "restocked" || row.status === "not_restocked"
      ? row.status
      : null;
  return {
    id: String(row.id),
    productId: String(row.product_id),
    productName: String(row.product_name),
    customerName: String(row.customer_name),
    phone: String(row.phone),
    email: asNullableString(row.email),
    status,
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapOffer(row: Row): Offer {
  return {
    id: String(row.id),
    scope: row.scope as Offer["scope"],
    targetId: asNullableString(row.target_id),
    discountType: row.discount_type as Offer["discountType"],
    percentage:
      row.percentage === null || row.percentage === undefined
        ? null
        : Number(row.percentage),
    prices: (row.prices as Offer["prices"]) ?? [],
    sortOrder: Number(row.sort_order),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
  };
}

function mapOrder(row: Row): Order {
  return {
    id: String(row.id),
    orderNumber: String(row.order_number),
    idempotencyKey: asNullableString(row.idempotency_key),
    accessTokenHash: asNullableString(row.access_token_hash),
    customerName: String(row.customer_name),
    phone: String(row.phone),
    email: asNullableString(row.email) ?? undefined,
    areaDistrict: asNullableString(row.area_district) ?? undefined,
    deliveryArea: row.delivery_area as Order["deliveryArea"],
    address: String(row.address ?? ""),
    note: String(row.note ?? ""),
    paymentMethod: row.payment_method as Order["paymentMethod"],
    bkashTxnId: asNullableString(row.bkash_txn_id),
    bkashSenderNumber: asNullableString(row.bkash_sender_number),
    status: row.status as Order["status"],
    paymentStatus: row.payment_status as Order["paymentStatus"],
    source: row.source as Order["source"],
    createdBy: row.created_by as Order["createdBy"],
    items: (row.items as OrderItem[]) ?? [],
    subtotal: Number(row.subtotal),
    discount: Number(row.discount),
    deliveryCharge: Number(row.delivery_charge),
    total: Number(row.total),
    createdAt: toIso(row.created_at),
    updatedAt: toIso(row.updated_at),
    seenByAdmin: Boolean(row.seen_by_admin),
    statusHistory: (row.status_history as OrderStatusEvent[]) ?? [],
  };
}

/* ------------------------------------------------------------------ */
/* Read/write the full store document                                  */
/* ------------------------------------------------------------------ */

/** Fill in fields added after a database row was first created. */
function normalizeHomepage(homepage: HomepageConfig): HomepageConfig {
  return {
    ...homepage,
    sections: {
      ...(homepage.sections ?? {}),
      testimonials: homepage.sections?.testimonials ?? true,
    },
    testimonials: Array.isArray(homepage.testimonials)
      ? homepage.testimonials
      : DEFAULT_TESTIMONIALS.map((testimonial) => ({ ...testimonial })),
  };
}

async function loadDatabase(client: PoolClient): Promise<Database | null> {
  // Queries are sequential on purpose: a PoolClient is a single connection and
  // must not execute overlapping queries.
  const metaResult = await client.query(
    "SELECT value FROM app_meta WHERE key = 'state'"
  );
  const productResult = await client.query(
    "SELECT * FROM products ORDER BY sort_order ASC, id ASC"
  );
  const collectionResult = await client.query(
    "SELECT * FROM collections ORDER BY sort_order ASC, id ASC"
  );
  const linkResult = await client.query(
    "SELECT product_id, collection_id FROM product_collections ORDER BY product_id, collection_id"
  );
  const orderResult = await client.query(
    "SELECT * FROM orders ORDER BY sort_order ASC, id ASC"
  );
  const bannerResult = await client.query(
    "SELECT * FROM banners ORDER BY sort_order ASC, id ASC"
  );
  const restockResult = await client.query(
    "SELECT * FROM restock_requests ORDER BY created_at DESC, id ASC"
  );
  const offerResult = await client.query(
    "SELECT * FROM offers ORDER BY sort_order ASC, id ASC"
  );
  const settingsResult = await client.query(
    "SELECT data FROM settings WHERE id = 1"
  );
  const homepageResult = await client.query(
    "SELECT data FROM homepage WHERE id = 1"
  );
  const policiesResult = await client.query(
    "SELECT data FROM policies WHERE id = 1"
  );
  const aboutResult = await client.query(
    "SELECT data FROM about WHERE id = 1"
  );
  const adminResult = await client.query(
    "SELECT identifier, password_hash, salt FROM admin WHERE id = 1"
  );

  if (metaResult.rowCount === 0) {
    return null;
  }

  const settings = settingsResult.rows[0]?.data as Settings | undefined;
  const homepage = homepageResult.rows[0]?.data as HomepageConfig | undefined;
  const storedPolicies = policiesResult.rows[0]?.data as
    | PoliciesConfig
    | undefined;
  const storedAbout = aboutResult.rows[0]?.data as AboutConfig | undefined;
  const adminRow = adminResult.rows[0] as Row | undefined;

  if (!settings || !homepage || !adminRow) {
    throw new Error(
      "Postgres store is partially initialized (missing settings, homepage, or admin row)."
    );
  }

  const meta = metaResult.rows[0].value as {
    version?: number;
    orderSequence?: number;
  };

  return {
    version: Number(meta.version ?? 1),
    products: productResult.rows.map(mapProduct),
    collections: collectionResult.rows.map(mapCollection),
    productCollections: linkResult.rows.map(
      (row): ProductCollection => ({
        productId: String(row.product_id),
        collectionId: String(row.collection_id),
      })
    ),
    orders: orderResult.rows.map(mapOrder),
    banners: bannerResult.rows.map(
      (row): BannerMessage => ({
        id: String(row.id),
        text: String(row.text),
        link: asNullableString(row.link),
        active: Boolean(row.active),
        sortOrder: Number(row.sort_order),
      })
    ),
    restockRequests: restockResult.rows.map(mapRestockRequest),
    offers: offerResult.rows.map(mapOffer),
    settings,
    homepage: normalizeHomepage(homepage),
    policies: { ...DEFAULT_POLICIES, ...storedPolicies },
    about: {
      ...DEFAULT_ABOUT,
      ...storedAbout,
      pillars:
        storedAbout?.pillars && storedAbout.pillars.length > 0
          ? storedAbout.pillars
          : DEFAULT_ABOUT.pillars,
    },
    admin: {
      identifier: String(adminRow.identifier),
      passwordHash: String(adminRow.password_hash),
      salt: String(adminRow.salt),
    },
    orderSequence: Number(meta.orderSequence ?? 0),
  };
}

async function writeDatabase(client: PoolClient, db: Database): Promise<void> {
  // Replace the document atomically. Nested read-modify-write is serialized by
  // the advisory lock held by callers, so deleting and re-inserting is safe.
  await client.query("DELETE FROM product_collections");
  await client.query("DELETE FROM orders");
  await client.query("DELETE FROM products");
  await client.query("DELETE FROM collections");
  await client.query("DELETE FROM banners");
  await client.query("DELETE FROM restock_requests");
  await client.query("DELETE FROM offers");
  await client.query("DELETE FROM settings");
  await client.query("DELETE FROM homepage");
  await client.query("DELETE FROM policies");
  await client.query("DELETE FROM about");
  await client.query("DELETE FROM admin");
  await client.query("DELETE FROM app_meta");

  for (let index = 0; index < db.products.length; index += 1) {
    const product = db.products[index];
    await client.query(
      `INSERT INTO products (
        id, slug, name, brand, description, images, in_stock, is_featured,
        is_best_seller, variants, attributes, category, edition, material,
        tagline, created_at, updated_at, sort_order
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
        $16, $17, $18
      )`,
      [
        product.id,
        product.slug,
        product.name,
        product.brand,
        product.description,
        JSON.stringify(product.images),
        product.inStock,
        product.isFeatured,
        product.isBestSeller,
        JSON.stringify(product.variants.map(({ size, price, costPrice }) => ({
          size,
          price,
          costPrice,
        }))),
        product.attributes === null ? null : JSON.stringify(product.attributes),
        product.category,
        product.edition,
        product.material,
        product.tagline,
        product.createdAt,
        product.updatedAt,
        index,
      ]
    );
  }

  for (const collection of db.collections) {
    await client.query(
      `INSERT INTO collections (
        id, name, slug, sort_order, description, tagline, image
      ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [
        collection.id,
        collection.name,
        collection.slug,
        collection.sortOrder,
        collection.description,
        collection.tagline,
        collection.image,
      ]
    );
  }

  for (const link of db.productCollections) {
    await client.query(
      `INSERT INTO product_collections (product_id, collection_id)
       VALUES ($1, $2)`,
      [link.productId, link.collectionId]
    );
  }

  for (let index = 0; index < db.orders.length; index += 1) {
    const order = db.orders[index];
    await client.query(
      `INSERT INTO orders (
        id, order_number, idempotency_key, access_token_hash, customer_name, phone, email,
        area_district, delivery_area, address, note, payment_method,
        bkash_txn_id, bkash_sender_number, status, payment_status, source,
        created_by, items, subtotal, discount, delivery_charge, total,
        created_at, updated_at, seen_by_admin, status_history, sort_order
      ) VALUES (
        $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
        $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27
      )`,
      [
        order.id,
        order.orderNumber,
        order.idempotencyKey ?? null,
        order.accessTokenHash ?? null,
        order.customerName,
        order.phone,
        order.email ?? null,
        order.areaDistrict ?? null,
        order.deliveryArea,
        order.address,
        order.note,
        order.paymentMethod,
        order.bkashTxnId,
        order.bkashSenderNumber,
        order.status,
        order.paymentStatus,
        order.source,
        order.createdBy,
        JSON.stringify(order.items),
        order.subtotal,
        order.discount,
        order.deliveryCharge,
        order.total,
        order.createdAt,
        order.updatedAt,
        order.seenByAdmin,
        JSON.stringify(order.statusHistory),
        index,
      ]
    );
  }

  for (const banner of db.banners) {
    await client.query(
      `INSERT INTO banners (id, text, link, active, sort_order)
       VALUES ($1, $2, $3, $4, $5)`,
      [banner.id, banner.text, banner.link, banner.active, banner.sortOrder]
    );
  }

  const restockRequests = db.restockRequests ?? [];
  for (let index = 0; index < restockRequests.length; index += 1) {
    const request = restockRequests[index];
    await client.query(
      `INSERT INTO restock_requests (
        id, product_id, product_name, customer_name, phone, email, status,
        created_at, updated_at, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      [
        request.id,
        request.productId,
        request.productName,
        request.customerName,
        request.phone,
        request.email,
        request.status,
        request.createdAt,
        request.updatedAt,
        index,
      ]
    );
  }

  const offers = db.offers ?? [];
  for (const offer of offers) {
    await client.query(
      `INSERT INTO offers (
        id, scope, target_id, discount_type, percentage, prices, sort_order,
        created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
      [
        offer.id,
        offer.scope,
        offer.targetId,
        offer.discountType,
        offer.percentage,
        JSON.stringify(offer.prices ?? []),
        offer.sortOrder,
        offer.createdAt,
        offer.updatedAt,
      ]
    );
  }

  await client.query("INSERT INTO settings (id, data) VALUES (1, $1)", [
    JSON.stringify(db.settings),
  ]);
  await client.query("INSERT INTO homepage (id, data) VALUES (1, $1)", [
    JSON.stringify(db.homepage),
  ]);
  await client.query("INSERT INTO policies (id, data) VALUES (1, $1)", [
    JSON.stringify(db.policies ?? DEFAULT_POLICIES),
  ]);
  await client.query("INSERT INTO about (id, data) VALUES (1, $1)", [
    JSON.stringify(db.about ?? DEFAULT_ABOUT),
  ]);
  await client.query(
    `INSERT INTO admin (id, identifier, password_hash, salt)
     VALUES (1, $1, $2, $3)`,
    [db.admin.identifier, db.admin.passwordHash, db.admin.salt]
  );
  await client.query("INSERT INTO app_meta (key, value) VALUES ('state', $1)", [
    JSON.stringify({
      version: db.version,
      orderSequence: db.orderSequence,
    }),
  ]);
}

async function seedIfEmpty(): Promise<Database> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);
    const existing = await loadDatabase(client);
    if (existing) {
      await client.query("COMMIT");
      return existing;
    }

    const seeded = createSeedDatabase();
    await writeDatabase(client, seeded);
    await client.query("COMMIT");
    return seeded;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export async function readDb(): Promise<Database> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY");
    const db = await loadDatabase(client);
    if (db) {
      await client.query("COMMIT");
      return db;
    }
    await client.query("ROLLBACK");
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }

  // A brand-new database: seed it once under the write lock.
  return seedIfEmpty();
}

/**
 * Read one order plus store settings without loading the full store document.
 * Used by the receipt routes (and the public order lookup) where products,
 * collections, and every other order are irrelevant.
 */
/**
 * Read only the admin credentials row. Used to validate session tokens
 * against the current credential version without loading the full store.
 */
export async function getAdminAccount(): Promise<AdminAccount | null> {
  await ensureSchema();

  const result = await getPool().query(
    "SELECT identifier, password_hash, salt FROM admin WHERE id = 1 LIMIT 1"
  );
  const row = result.rows[0] as Row | undefined;
  if (!row) return null;

  return {
    identifier: String(row.identifier),
    passwordHash: String(row.password_hash),
    salt: String(row.salt),
  };
}

export async function getOrderWithSettings(
  query: { id: string } | { orderNumber: string }
): Promise<{ order: Order; settings: Settings } | null> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    const orderResult =
      "id" in query
        ? await client.query("SELECT * FROM orders WHERE id = $1 LIMIT 1", [
            query.id,
          ])
        : await client.query(
            "SELECT * FROM orders WHERE lower(order_number) = lower($1) LIMIT 1",
            [query.orderNumber]
          );

    if (orderResult.rowCount === 0) return null;

    const settingsResult = await client.query(
      "SELECT data FROM settings WHERE id = 1"
    );
    if (settingsResult.rowCount === 0) return null;

    return {
      order: mapOrder(orderResult.rows[0] as Row),
      settings: settingsResult.rows[0].data as Settings,
    };
  } finally {
    client.release();
  }
}

export async function mutateDb<T>(
  mutator: (db: Database) => T | Promise<T>
): Promise<T> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);

    const db = (await loadDatabase(client)) ?? createSeedDatabase();
    const result = await mutator(db);
    await writeDatabase(client, db);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Update only the homepage JSONB row.
 *
 * `mutateDb` reads and rewrites the entire store, which is far too expensive
 * for small content edits such as testimonials. This helper takes the same
 * advisory lock (so it still serializes with full-document writes) but touches
 * just `homepage.data`.
 */
export async function mutateHomepage<T>(
  mutator: (homepage: HomepageConfig) => T | Promise<T>
): Promise<T> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);

    const row = await client.query("SELECT data FROM homepage WHERE id = 1");
    if (row.rowCount === 0) {
      throw new Error("Homepage configuration is missing.");
    }

    const homepage = normalizeHomepage(row.rows[0].data as HomepageConfig);
    const result = await mutator(homepage);

    await client.query("UPDATE homepage SET data = $1 WHERE id = 1", [
      JSON.stringify(homepage),
    ]);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/**
 * Import a full store document. Used by `npm run db:migrate` to move the
 * existing `data/seed-db.json` file into Neon.
 */
export async function importDatabase(
  db: Database,
  options: { force?: boolean } = {}
): Promise<{ imported: boolean; reason?: string }> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock($1)", [LOCK_KEY]);

    const existing = await loadDatabase(client);
    if (existing && !options.force) {
      await client.query("COMMIT");
      return {
        imported: false,
        reason: "Postgres already contains store data; pass --force to overwrite.",
      };
    }

    await writeDatabase(client, db);
    await client.query("COMMIT");
    return { imported: true };
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

/* ------------------------------------------------------------------ */
/* Public storefront projection                                        */
/* ------------------------------------------------------------------ */

export interface PublicStorefrontPayload {
  products: PublicProduct[];
  collections: Collection[];
  banners: BannerMessage[];
  offers: Offer[];
  settings: Settings;
  homepage: HomepageConfig;
  deliveredCounts: Record<string, number>;
}

/**
 * Safe public projection for all storefront pages & APIs.
 * Explicitly strips admin-only `costPrice` and `admin` credentials.
 */
export async function getPublicStorefrontData(): Promise<PublicStorefrontPayload> {
  const db = await readDb();
  const offers = [...db.offers].sort((a, b) => a.sortOrder - b.sortOrder);
  const products = db.products.map((p) =>
    toPublicProduct(p, db.productCollections, offers)
  );
  const collections = [...db.collections].sort(
    (a, b) => a.sortOrder - b.sortOrder
  );
  const banners = [...db.banners]
    .filter((b) => b.active)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const deliveredCounts = computeDeliveredProductCounts(db.orders);

  return {
    products,
    collections,
    banners,
    offers,
    settings: db.settings,
    homepage: db.homepage,
    deliveredCounts,
  };
}
