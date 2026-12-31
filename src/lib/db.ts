import { isDeepStrictEqual } from "node:util";
import { unstable_cache } from "next/cache";
import { attachDatabasePool } from "@vercel/functions";
import { Pool, type PoolClient } from "pg";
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
 * `mutateDb` is retained for low-traffic admin/content edits: it takes a
 * Postgres advisory lock, loads the store snapshot, mutates it, and writes only
 * the rows that actually changed. Hot paths (orders, restock requests) use
 * targeted SQL transactions that never rewrite the catalogue.
 */

const LOCK_KEY = 728394001;
const ORDER_LOCK_KEY = 728394002;

/** Tag shared by all public storefront reads; invalidated by admin writes. */
export const STOREFRONT_CACHE_TAG = "storefront";
const STOREFRONT_CACHE_REVALIDATE_SECONDS = 300;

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

CREATE INDEX IF NOT EXISTS orders_delivered_status_idx
  ON orders (status) WHERE status = 'delivered';

/* Precomputed units sold per product for delivered orders. Kept in sync by
 * trigger so storefront reads never scan/explode the full orders table. */
CREATE TABLE IF NOT EXISTS product_delivered_counts (
  product_id text PRIMARY KEY,
  units_sold integer NOT NULL DEFAULT 0
);

CREATE OR REPLACE FUNCTION refresh_product_delivered_counts()
RETURNS trigger AS $$
BEGIN
  IF TG_OP IN ('UPDATE', 'DELETE') AND OLD.status = 'delivered' THEN
    UPDATE product_delivered_counts AS c
    SET units_sold = GREATEST(0, c.units_sold - d.units)
    FROM (
      SELECT
        item->>'productId' AS product_id,
        SUM((item->>'quantity')::integer) AS units
      FROM jsonb_array_elements(OLD.items) AS elements(item)
      WHERE item->>'productId' IS NOT NULL
      GROUP BY item->>'productId'
    ) AS d
    WHERE c.product_id = d.product_id;
  END IF;

  IF TG_OP IN ('INSERT', 'UPDATE') AND NEW.status = 'delivered' THEN
    INSERT INTO product_delivered_counts (product_id, units_sold)
    SELECT
      item->>'productId' AS product_id,
      SUM((item->>'quantity')::integer) AS units
    FROM jsonb_array_elements(NEW.items) AS elements(item)
    WHERE item->>'productId' IS NOT NULL
    GROUP BY item->>'productId'
    ON CONFLICT (product_id) DO UPDATE
      SET units_sold = product_delivered_counts.units_sold + EXCLUDED.units_sold;
  END IF;

  RETURN COALESCE(NEW, OLD);
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS orders_delivered_counts_trg ON orders;
CREATE TRIGGER orders_delivered_counts_trg
  AFTER INSERT OR UPDATE OF status, items OR DELETE ON orders
  FOR EACH ROW EXECUTE FUNCTION refresh_product_delivered_counts();

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM app_meta WHERE key = 'delivered_counts_backfilled'
  ) THEN
    INSERT INTO product_delivered_counts (product_id, units_sold)
    SELECT
      item->>'productId' AS product_id,
      SUM((item->>'quantity')::integer) AS units
    FROM orders AS o
    CROSS JOIN LATERAL jsonb_array_elements(o.items) AS elements(item)
    WHERE o.status = 'delivered' AND item->>'productId' IS NOT NULL
    GROUP BY item->>'productId'
    ON CONFLICT (product_id) DO UPDATE
      SET units_sold = EXCLUDED.units_sold;

    INSERT INTO app_meta (key, value)
    VALUES ('delivered_counts_backfilled', 'true'::jsonb)
    ON CONFLICT (key) DO NOTHING;
  END IF;
END;
$$;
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
      max: Number(process.env.PG_POOL_MAX ?? 10),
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

async function runSchemaSetup(): Promise<void> {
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
}

/**
 * Schema DDL is applied at deploy time (`bun run db:ensure`) on Vercel so
 * request-time cold starts do not run DDL. Local dev and tests still
 * auto-ensure the schema.
 */
export async function ensureSchema(): Promise<void> {
  if (process.env.VERCEL && process.env.ATELIER_RUNTIME_SCHEMA !== "1") {
    return;
  }
  await ensureSchemaNow();
}

/** Unconditionally ensure the schema; used by the deploy-time `db:ensure`. */
export async function ensureSchemaForDeploy(): Promise<void> {
  await ensureSchemaNow();
}

async function ensureSchemaNow(): Promise<void> {
  if (!schemaPromise) {
    schemaPromise = runSchemaSetup().catch((error) => {
      schemaPromise = null;
      throw error;
    });
  }
  return schemaPromise;
}

export async function invalidateStorefrontCache(): Promise<void> {
  try {
    const { revalidatePath, revalidateTag } = await import("next/cache");
    // Next 16 accepts a profile/semantics object; Next 15 ignores extra args.
    (
      revalidateTag as unknown as (
        tag: string,
        profile?: { expire?: number }
      ) => void
    )(STOREFRONT_CACHE_TAG, { expire: 0 });
    revalidatePath("/", "layout");
  } catch {
    // Scripts and integration tests run outside a Next.js request context.
  }
}

/* ------------------------------------------------------------------ */
/* Row mapping                                                         */
/* ------------------------------------------------------------------ */

type Row = Record<string, unknown>;

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  const date = new Date(String(value));
  return Number.isNaN(date.getTime()) ? String(value) : date.toISOString();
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
      size: String(variant.size),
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
    prices: ((row.prices as Offer["prices"]) ?? []).map((entry) => ({
      size: String(entry.size),
      price: Number(entry.price),
    })),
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
    items: ((row.items as OrderItem[]) ?? []).map((item) => ({
      ...item,
      size: String(item.size),
    })),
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

function normalizeAbout(about?: AboutConfig | null): AboutConfig {
  return {
    ...DEFAULT_ABOUT,
    ...about,
    pillars:
      about?.pillars && about.pillars.length > 0
        ? about.pillars
        : DEFAULT_ABOUT.pillars,
  };
}

function normalizePolicies(
  policies?: PoliciesConfig | null
): PoliciesConfig {
  return { ...DEFAULT_POLICIES, ...policies };
}

async function hasStoreData(client: PoolClient): Promise<boolean> {
  const result = await client.query(`
    SELECT (
      EXISTS (SELECT 1 FROM products LIMIT 1)
      OR EXISTS (SELECT 1 FROM collections LIMIT 1)
      OR EXISTS (SELECT 1 FROM product_collections LIMIT 1)
      OR EXISTS (SELECT 1 FROM orders LIMIT 1)
      OR EXISTS (SELECT 1 FROM banners LIMIT 1)
      OR EXISTS (SELECT 1 FROM restock_requests LIMIT 1)
      OR EXISTS (SELECT 1 FROM offers LIMIT 1)
      OR EXISTS (SELECT 1 FROM settings LIMIT 1)
      OR EXISTS (SELECT 1 FROM homepage LIMIT 1)
      OR EXISTS (SELECT 1 FROM policies LIMIT 1)
      OR EXISTS (SELECT 1 FROM about LIMIT 1)
      OR EXISTS (SELECT 1 FROM admin LIMIT 1)
      OR EXISTS (SELECT 1 FROM app_meta LIMIT 1)
    ) AS has_data
  `);
  return Boolean(result.rows[0]?.has_data);
}

async function assertSeedable(client: PoolClient): Promise<void> {
  if (await hasStoreData(client)) {
    throw new Error(
      "Refusing to seed: store tables contain data but the app_meta 'state' marker is missing. Restore app_meta, or run db:migrate with --force if overwriting is intentional."
    );
  }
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
    policies: normalizePolicies(storedPolicies),
    about: normalizeAbout(storedAbout),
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
        $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28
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

/* ------------------------------------------------------------------ */
/* Targeted write helpers                                              */
/* ------------------------------------------------------------------ */

async function upsertRow(
  client: PoolClient,
  table: string,
  columns: string[],
  values: unknown[],
  conflictColumns: string[]
): Promise<void> {
  const placeholders = columns.map((_, index) => `$${index + 1}`).join(", ");
  const conflictSet = new Set(conflictColumns);
  const updates = columns
    .filter((column) => !conflictSet.has(column))
    .map((column) => `${column} = EXCLUDED.${column}`)
    .join(", ");
  await client.query(
    `INSERT INTO ${table} (${columns.join(", ")})
     VALUES (${placeholders})
     ON CONFLICT (${conflictColumns.join(", ")}) DO UPDATE SET ${updates}`,
    values
  );
}

function productValues(product: Product, sortOrder: number): unknown[] {
  return [
    product.id,
    product.slug,
    product.name,
    product.brand,
    product.description,
    JSON.stringify(product.images),
    product.inStock,
    product.isFeatured,
    product.isBestSeller,
    JSON.stringify(
      product.variants.map(({ size, price, costPrice }) => ({
        size,
        price,
        costPrice,
      }))
    ),
    product.attributes === null ? null : JSON.stringify(product.attributes),
    product.category,
    product.edition,
    product.material,
    product.tagline,
    product.createdAt,
    product.updatedAt,
    sortOrder,
  ];
}

const PRODUCT_COLUMNS = [
  "id",
  "slug",
  "name",
  "brand",
  "description",
  "images",
  "in_stock",
  "is_featured",
  "is_best_seller",
  "variants",
  "attributes",
  "category",
  "edition",
  "material",
  "tagline",
  "created_at",
  "updated_at",
  "sort_order",
];

const COLLECTION_COLUMNS = [
  "id",
  "name",
  "slug",
  "sort_order",
  "description",
  "tagline",
  "image",
];

function collectionValues(collection: Collection): unknown[] {
  return [
    collection.id,
    collection.name,
    collection.slug,
    collection.sortOrder,
    collection.description,
    collection.tagline,
    collection.image,
  ];
}

const ORDER_COLUMNS = [
  "id",
  "order_number",
  "idempotency_key",
  "access_token_hash",
  "customer_name",
  "phone",
  "email",
  "area_district",
  "delivery_area",
  "address",
  "note",
  "payment_method",
  "bkash_txn_id",
  "bkash_sender_number",
  "status",
  "payment_status",
  "source",
  "created_by",
  "items",
  "subtotal",
  "discount",
  "delivery_charge",
  "total",
  "created_at",
  "updated_at",
  "seen_by_admin",
  "status_history",
  "sort_order",
];

function orderValues(order: Order, sortOrder: number): unknown[] {
  return [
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
    sortOrder,
  ];
}

const BANNER_COLUMNS = ["id", "text", "link", "active", "sort_order"];

function bannerValues(banner: BannerMessage): unknown[] {
  return [banner.id, banner.text, banner.link, banner.active, banner.sortOrder];
}

const RESTOCK_COLUMNS = [
  "id",
  "product_id",
  "product_name",
  "customer_name",
  "phone",
  "email",
  "status",
  "created_at",
  "updated_at",
  "sort_order",
];

function restockValues(request: RestockRequest, sortOrder: number): unknown[] {
  return [
    request.id,
    request.productId,
    request.productName,
    request.customerName,
    request.phone,
    request.email,
    request.status,
    request.createdAt,
    request.updatedAt,
    sortOrder,
  ];
}

const OFFER_COLUMNS = [
  "id",
  "scope",
  "target_id",
  "discount_type",
  "percentage",
  "prices",
  "sort_order",
  "created_at",
  "updated_at",
];

function offerValues(offer: Offer): unknown[] {
  return [
    offer.id,
    offer.scope,
    offer.targetId,
    offer.discountType,
    offer.percentage,
    JSON.stringify(offer.prices ?? []),
    offer.sortOrder,
    offer.createdAt,
    offer.updatedAt,
  ];
}

interface SyncRowsOptions<T> {
  client: PoolClient;
  table: string;
  columns: string[];
  before: T[];
  after: T[];
  valuesOf: (item: T, index: number) => unknown[];
}

/**
 * Write only inserted, changed, reordered, or deleted rows for an `id`-keyed
 * table. Unchanged rows are left alone.
 */
async function syncIdRows<T>({
  client,
  table,
  columns,
  before,
  after,
  valuesOf,
}: SyncRowsOptions<T & { id: string }>): Promise<void> {
  const beforeMap = new Map(
    before.map((item, index) => [item.id, { item, index }])
  );
  const afterIds = new Set<string>();

  for (let index = 0; index < after.length; index += 1) {
    const item = after[index];
    afterIds.add(item.id);
    const previous = beforeMap.get(item.id);
    if (
      !previous ||
      previous.index !== index ||
      !isDeepStrictEqual(previous.item, item)
    ) {
      await upsertRow(client, table, columns, valuesOf(item, index), ["id"]);
    }
  }

  for (const id of beforeMap.keys()) {
    if (!afterIds.has(id)) {
      await client.query(`DELETE FROM ${table} WHERE id = $1`, [id]);
    }
  }
}

/**
 * Apply the difference between two in-memory snapshots instead of deleting and
 * re-inserting every row. Used by legacy `mutateDb` admin/content mutators.
 */
async function writeDatabaseDiff(
  client: PoolClient,
  before: Database,
  after: Database
): Promise<void> {
  await syncIdRows({
    client,
    table: "products",
    columns: PRODUCT_COLUMNS,
    before: before.products,
    after: after.products,
    valuesOf: (product, index) => productValues(product, index),
  });

  await syncIdRows({
    client,
    table: "collections",
    columns: COLLECTION_COLUMNS,
    before: before.collections,
    after: after.collections,
    valuesOf: (collection) => collectionValues(collection),
  });

  // Sync product/collection links after both parent tables exist.
  const linkKey = (link: ProductCollection) => `${link.productId}\u0000${link.collectionId}`;
  const beforeLinks = new Map(
    before.productCollections.map((link) => [linkKey(link), link])
  );
  const afterLinks = new Map(
    after.productCollections.map((link) => [linkKey(link), link])
  );
  for (const [key, link] of afterLinks) {
    if (!beforeLinks.has(key)) {
      await client.query(
        `INSERT INTO product_collections (product_id, collection_id)
         VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [link.productId, link.collectionId]
      );
    }
  }
  for (const [key, link] of beforeLinks) {
    if (!afterLinks.has(key)) {
      await client.query(
        "DELETE FROM product_collections WHERE product_id = $1 AND collection_id = $2",
        [link.productId, link.collectionId]
      );
    }
  }

  await syncIdRows({
    client,
    table: "orders",
    columns: ORDER_COLUMNS,
    before: before.orders,
    after: after.orders,
    valuesOf: (order, index) => orderValues(order, index),
  });

  await syncIdRows({
    client,
    table: "banners",
    columns: BANNER_COLUMNS,
    before: before.banners,
    after: after.banners,
    valuesOf: (banner) => bannerValues(banner),
  });

  await syncIdRows({
    client,
    table: "restock_requests",
    columns: RESTOCK_COLUMNS,
    before: before.restockRequests,
    after: after.restockRequests,
    valuesOf: (request, index) => restockValues(request, index),
  });

  await syncIdRows({
    client,
    table: "offers",
    columns: OFFER_COLUMNS,
    before: before.offers,
    after: after.offers,
    valuesOf: (offer) => offerValues(offer),
  });

  if (!isDeepStrictEqual(before.settings, after.settings)) {
    await client.query("UPDATE settings SET data = $1 WHERE id = 1", [
      JSON.stringify(after.settings),
    ]);
  }
  if (!isDeepStrictEqual(before.homepage, after.homepage)) {
    await client.query("UPDATE homepage SET data = $1 WHERE id = 1", [
      JSON.stringify(after.homepage),
    ]);
  }
  if (!isDeepStrictEqual(before.policies, after.policies)) {
    await client.query("UPDATE policies SET data = $1 WHERE id = 1", [
      JSON.stringify(after.policies),
    ]);
  }
  if (!isDeepStrictEqual(before.about, after.about)) {
    await client.query("UPDATE about SET data = $1 WHERE id = 1", [
      JSON.stringify(after.about),
    ]);
  }
  if (!isDeepStrictEqual(before.admin, after.admin)) {
    await client.query(
      `UPDATE admin SET identifier = $1, password_hash = $2, salt = $3 WHERE id = 1`,
      [after.admin.identifier, after.admin.passwordHash, after.admin.salt]
    );
  }
  if (
    before.version !== after.version ||
    before.orderSequence !== after.orderSequence
  ) {
    await client.query(
      `UPDATE app_meta
       SET value = jsonb_build_object('version', $1::int, 'orderSequence', $2::int)
       WHERE key = 'state'`,
      [after.version, after.orderSequence]
    );
  }
}

/* ------------------------------------------------------------------ */
/* Targeted transactional helpers for hot write paths                  */
/* ------------------------------------------------------------------ */

/** Plain transaction without the global store lock. */
export async function withDbTransaction<T>(
  fn: (client: PoolClient) => Promise<T>
): Promise<T> {
  await ensureSchema();

  const client = await getPool().connect();
  try {
    await client.query("BEGIN ISOLATION LEVEL REPEATABLE READ");
    const result = await fn(client);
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
 * Transaction for order creation/updates. Serializes only with other order
 * writes (for the shared order number sequence), not with catalogue edits.
 */
export async function withOrderTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
  existingClient?: PoolClient
): Promise<T> {
  if (existingClient) {
    // Caller owns this client's transaction lifecycle. Only serialize order
    // writes; never begin, commit, roll back, or release the caller's client.
    await existingClient.query("SELECT pg_advisory_xact_lock($1)", [
      ORDER_LOCK_KEY,
    ]);
    return fn(existingClient);
  }

  await ensureSchema();

  const client = await getPool().connect();
  try {
    // READ COMMITTED (not REPEATABLE READ): after waiting on the advisory
    // lock, an idempotency retry must see the order committed by the previous
    // lock holder.
    await client.query("BEGIN ISOLATION LEVEL READ COMMITTED");
    await client.query("SELECT pg_advisory_xact_lock($1)", [ORDER_LOCK_KEY]);
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    throw error;
  } finally {
    client.release();
  }
}

export interface OrderPricingContext {
  products: Product[];
  productCollections: ProductCollection[];
  offers: Offer[];
  settings: Settings;
}

/** Load only the catalogue data needed to price and validate an order. */
export async function loadOrderPricingContext(
  client: PoolClient,
  productIds: string[]
): Promise<OrderPricingContext> {
  const uniqueIds = [...new Set(productIds)];

  const productsResult = await client.query(
    "SELECT * FROM products WHERE id = ANY($1::text[]) ORDER BY sort_order ASC, id ASC",
    [uniqueIds]
  );
  const linksResult = await client.query(
    "SELECT product_id, collection_id FROM product_collections WHERE product_id = ANY($1::text[]) ORDER BY product_id, collection_id",
    [uniqueIds]
  );
  const offersResult = await client.query(
    "SELECT * FROM offers ORDER BY sort_order ASC, id ASC"
  );
  const settingsResult = await client.query(
    "SELECT data FROM settings WHERE id = 1"
  );

  const settingsRow = settingsResult.rows[0] as Row | undefined;
  if (!settingsRow) {
    throw new Error("Store settings are missing.");
  }

  return {
    products: productsResult.rows.map(mapProduct),
    productCollections: linksResult.rows.map(
      (row): ProductCollection => ({
        productId: String(row.product_id),
        collectionId: String(row.collection_id),
      })
    ),
    offers: offersResult.rows.map(mapOffer),
    settings: settingsRow.data as Settings,
  };
}

export async function allocateOrderIdentity(
  client: PoolClient,
  now: Date
): Promise<{ id: string; orderNumber: string }> {
  const metaResult = await client.query(
    "SELECT value FROM app_meta WHERE key = 'state' FOR UPDATE"
  );
  const metaRow = metaResult.rows[0] as Row | undefined;
  if (!metaRow) {
    throw new Error("Store metadata is missing.");
  }
  const meta = metaRow.value as { orderSequence?: number };
  const sequence = Number(meta.orderSequence ?? 0) + 1;
  await client.query(
    `UPDATE app_meta
     SET value = jsonb_set(value, '{orderSequence}', to_jsonb($1::int), true)
     WHERE key = 'state'`,
    [sequence]
  );
  return {
    id: `ord-${sequence}`,
    orderNumber: `ATL-${now.getFullYear()}-${sequence}`,
  };
}

export async function findOrderByIdempotencyKey(
  client: PoolClient,
  idempotencyKey: string
): Promise<Order | null> {
  const result = await client.query(
    "SELECT * FROM orders WHERE idempotency_key = $1 LIMIT 1",
    [idempotencyKey]
  );
  const row = result.rows[0] as Row | undefined;
  return row ? mapOrder(row) : null;
}

export async function updateOrderAccessTokenHash(
  client: PoolClient,
  id: string,
  hash: string
): Promise<void> {
  await client.query(
    "UPDATE orders SET access_token_hash = $2 WHERE id = $1",
    [id, hash]
  );
}

export async function insertOrderRow(
  client: PoolClient,
  order: Order,
  sortOrder = 0
): Promise<void> {
  await upsertRow(client, "orders", ORDER_COLUMNS, orderValues(order, sortOrder), [
    "id",
  ]);
}

async function updateOrderRow(client: PoolClient, order: Order): Promise<void> {
  const values = orderValues(order, 0);
  const columns = ORDER_COLUMNS.slice(1, -1);
  const mutableValues = values.slice(1, -1);
  const assignments = columns
    .map((column, index) => `${column} = $${index + 2}`)
    .join(", ");
  await client.query(`UPDATE orders SET ${assignments} WHERE id = $1`, [
    order.id,
    ...mutableValues,
  ]);
}

export async function mutateOrderById(
  id: string,
  mutator: (order: Order) => void | Promise<void>
): Promise<Order | null> {
  const updated = await withOrderTransaction(async (client) => {
    const result = await client.query(
      "SELECT * FROM orders WHERE id = $1 FOR UPDATE",
      [id]
    );
    const row = result.rows[0] as Row | undefined;
    if (!row) return null;
    const order = mapOrder(row);
    await mutator(order);
    await updateOrderRow(client, order);
    return order;
  });
  if (updated) {
    await invalidateStorefrontCache();
  }
  return updated;
}

export async function createRestockRequestForProduct(
  productId: string,
  build: (product: { id: string; brand: string; name: string }) => RestockRequest
): Promise<RestockRequest | null> {
  return withDbTransaction(async (client) => {
    const productResult = await client.query(
      "SELECT id, brand, name FROM products WHERE id = $1 LIMIT 1",
      [productId]
    );
    const productRow = productResult.rows[0] as Row | undefined;
    if (!productRow) return null;

    const request = build({
      id: String(productRow.id),
      brand: String(productRow.brand),
      name: String(productRow.name),
    });
    await client.query(
      `INSERT INTO restock_requests (
        id, product_id, product_name, customer_name, phone, email, status,
        created_at, updated_at, sort_order
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)`,
      restockValues(request, 0)
    );
    return request;
  });
}

export async function deleteAllRestockRequests(): Promise<number> {
  await ensureSchema();
  const result = await getPool().query("DELETE FROM restock_requests");
  return result.rowCount ?? 0;
}

export async function updateRestockRequestStatus(
  id: string,
  status: RestockRequest["status"],
  updatedAt: string
): Promise<RestockRequest | null> {
  await ensureSchema();
  const result = await getPool().query(
    `UPDATE restock_requests
     SET status = $2, updated_at = $3
     WHERE id = $1
     RETURNING *`,
    [id, status, updatedAt]
  );
  const row = result.rows[0] as Row | undefined;
  return row ? mapRestockRequest(row) : null;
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
    await assertSeedable(client);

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

    const before = await loadDatabase(client);
    if (!before) {
      await assertSeedable(client);
    }
    const db = before ? structuredClone(before) : createSeedDatabase();
    const result = await mutator(db);
    if (before) {
      await writeDatabaseDiff(client, before, db);
    } else {
      await writeDatabase(client, db);
    }
    await client.query("COMMIT");
    await invalidateStorefrontCache();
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
 * `mutateDb` still reads the full store snapshot, which is too heavy for small
 * content edits such as testimonials. This helper takes the same advisory lock
 * (so it still serializes with whole-store edits) but touches just
 * `homepage.data`.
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
    await invalidateStorefrontCache();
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
    if (!existing && !options.force && (await hasStoreData(client))) {
      await client.query("COMMIT");
      return {
        imported: false,
        reason:
          "Postgres contains store data without the app_meta 'state' marker; pass --force to overwrite.",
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
  settings: Settings;
  homepage: HomepageConfig;
  deliveredCounts: Record<string, number>;
}

export interface AboutPageData {
  about: AboutConfig;
  settings: Settings;
}

export interface PoliciesPageData {
  policies: PoliciesConfig;
  settings: Settings;
}

/**
 * Safe public projection for all storefront pages & APIs.
 * Explicitly strips admin-only `costPrice` and `admin` credentials.
 */
async function loadPublicStorefrontData(): Promise<PublicStorefrontPayload> {
  await ensureSchema();

  // Retrieve the complete public storefront projection in one database
  // round trip. A single statement also gives us a consistent snapshot.
  const result = await getPool().query(`
    SELECT
      EXISTS (
        SELECT 1 FROM app_meta WHERE key = 'state'
      ) AS initialized,

      EXISTS (
        SELECT 1 FROM admin WHERE id = 1
      ) AS admin_exists,

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(p) ORDER BY p.sort_order ASC, p.id ASC
          )
          FROM products p
        ),
        '[]'::jsonb
      ) AS products,

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(c) ORDER BY c.sort_order ASC, c.id ASC
          )
          FROM collections c
        ),
        '[]'::jsonb
      ) AS collections,

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(pc) ORDER BY pc.product_id, pc.collection_id
          )
          FROM product_collections pc
        ),
        '[]'::jsonb
      ) AS product_collections,

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(b) ORDER BY b.sort_order ASC, b.id ASC
          )
          FROM banners b
          WHERE b.active = true
        ),
        '[]'::jsonb
      ) AS banners,

      COALESCE(
        (
          SELECT jsonb_agg(
            to_jsonb(o) ORDER BY o.sort_order ASC, o.id ASC
          )
          FROM offers o
        ),
        '[]'::jsonb
      ) AS offers,

      (
        SELECT data FROM settings WHERE id = 1
      ) AS settings,

      (
        SELECT data FROM homepage WHERE id = 1
      ) AS homepage,

      COALESCE(
        (
          SELECT jsonb_object_agg(
            delivered.product_id,
            delivered.units_sold
          )
          FROM product_delivered_counts AS delivered
          WHERE delivered.units_sold > 0
        ),
        '{}'::jsonb
      ) AS delivered_counts
  `);

  const row = result.rows[0] as Row;

  // Preserve the existing first-run database initialization behaviour.
  if (!row.initialized) {
    await readDb();
    return loadPublicStorefrontData();
  }

  const settings = row.settings as Settings | null;
  const homepage = row.homepage as HomepageConfig | null;

  if (!settings || !homepage || !row.admin_exists) {
    throw new Error(
      "Postgres store is partially initialized (missing settings, homepage, or admin row)."
    );
  }

  const offers = (row.offers as Row[]).map(mapOffer);

  const products = (row.products as Row[]).map((productRow) =>
    toPublicProduct(
      mapProduct(productRow),
      (row.product_collections as Row[]).map((link) => ({
        productId: String(link.product_id),
        collectionId: String(link.collection_id),
      })),
      offers
    )
  );

  const collections = (row.collections as Row[]).map(mapCollection);

  const banners = (row.banners as Row[]).map(
    (banner): BannerMessage => ({
      id: String(banner.id),
      text: String(banner.text),
      link: asNullableString(banner.link),
      active: Boolean(banner.active),
      sortOrder: Number(banner.sort_order),
    })
  );

  const deliveredCounts = Object.fromEntries(
    Object.entries(
      (row.delivered_counts ?? {}) as Record<string, unknown>
    ).map(([productId, count]) => [productId, Number(count)])
  );

  return {
    products,
    collections,
    banners,
    settings,
    homepage: normalizeHomepage(homepage),
    deliveredCounts,
  };
}

const getCachedPublicStorefrontData = unstable_cache(
  loadPublicStorefrontData,
  ["storefront-public-v1"],
  {
    tags: [STOREFRONT_CACHE_TAG],
    revalidate: STOREFRONT_CACHE_REVALIDATE_SECONDS,
  }
);

export async function getPublicStorefrontData(): Promise<PublicStorefrontPayload> {
  return getCachedPublicStorefrontData();
}

async function loadAboutPageData(): Promise<AboutPageData> {
  await ensureSchema();
  const result = await getPool().query(`
    SELECT
      (SELECT data FROM about WHERE id = 1) AS about,
      (SELECT data FROM settings WHERE id = 1) AS settings
  `);
  const row = result.rows[0] as Row | undefined;
  const settings = row?.settings as Settings | null | undefined;
  if (!settings) {
    // Brand-new database: run the normal first-run initialization path.
    await readDb();
    return loadAboutPageData();
  }
  return {
    about: normalizeAbout(row?.about as AboutConfig | null | undefined),
    settings,
  };
}

const getCachedAboutPageData = unstable_cache(
  loadAboutPageData,
  ["storefront-about-v1"],
  {
    tags: [STOREFRONT_CACHE_TAG],
    revalidate: STOREFRONT_CACHE_REVALIDATE_SECONDS,
  }
);

export async function getAboutPageData(): Promise<AboutPageData> {
  return getCachedAboutPageData();
}

async function loadPoliciesPageData(): Promise<PoliciesPageData> {
  await ensureSchema();
  const result = await getPool().query(`
    SELECT
      (SELECT data FROM policies WHERE id = 1) AS policies,
      (SELECT data FROM settings WHERE id = 1) AS settings
  `);
  const row = result.rows[0] as Row | undefined;
  const settings = row?.settings as Settings | null | undefined;
  if (!settings) {
    await readDb();
    return loadPoliciesPageData();
  }
  return {
    policies: normalizePolicies(
      row?.policies as PoliciesConfig | null | undefined
    ),
    settings,
  };
}

const getCachedPoliciesPageData = unstable_cache(
  loadPoliciesPageData,
  ["storefront-policies-v1"],
  {
    tags: [STOREFRONT_CACHE_TAG],
    revalidate: STOREFRONT_CACHE_REVALIDATE_SECONDS,
  }
);

export async function getPoliciesPageData(): Promise<PoliciesPageData> {
  return getCachedPoliciesPageData();
}

async function loadHomepageLogoSrc(): Promise<string | null> {
  await ensureSchema();
  const result = await getPool().query(
    "SELECT data->>'logoSrc' AS logo_src FROM homepage WHERE id = 1"
  );
  const row = result.rows[0] as Row | undefined;
  return row?.logo_src ? String(row.logo_src) : null;
}

const getCachedHomepageLogoSrc = unstable_cache(
  loadHomepageLogoSrc,
  ["storefront-logo-src-v1"],
  {
    tags: [STOREFRONT_CACHE_TAG],
    revalidate: STOREFRONT_CACHE_REVALIDATE_SECONDS,
  }
);

export async function getHomepageLogoSrc(): Promise<string | null> {
  return getCachedHomepageLogoSrc();
}

