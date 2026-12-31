# Atelier — Full-Stack E-Commerce Storefront & Built-in CMS

A full-stack e-commerce storefront and custom built-in admin CMS built with **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS**, **Neon Postgres**, **S3-compatible Object Storage**, and **Bun**.

---

## Features

### Public Storefront
- Editorial homepage with video/image hero carousel, rotating headlines, announcement ribbon, toggleable & renamable sections, and client testimonials
- Shop & collection catalog with filtering, sorting, live priority-based offer pricing, and admin-managed collection images
- Product detail pages with admin-defined size selector, product attributes, and out-of-stock restock requests
- Cart drawer & page, checkout with delivery zones, payment methods (`COD`, `bKash`, `Other`), Zod validation (field length limits, max 50 items), and UUID-idempotent order creation
- Generated PDF receipts for customers and admins (`pdf-lib`), fetched with an order access token via `x-order-token` header (never query strings)
- Editable `/about`, `/policies`, and `/contact` pages
- Dynamic site-wide branding (logo + primary, text, and accent theme colors) controlled from the admin panel

### Built-in Admin CMS (`/admin`)
- **Dashboard**: Revenue, cost of goods, profit analytics (using admin-only cost snapshots), monthly reports, and top-selling products/variants
- **Orders**: Status tracking, payment verification, unseen-order badges, PDF receipts, and manual order creation (`Facebook`, `Messenger`, `WhatsApp`, `Phone`, `Other`)
- **Catalog**: Product CRUD with flexible admin-defined size names/prices, inline stock toggles, bulk actions, dynamic-column CSV import, and collection management with cover image upload (JPG/PNG/WebP/AVIF; SVG uploads rejected, local SVG placeholders remain)
- **Offers**: Priority-based promotion engine (`Product` > `Collection` > `Store`)
- **Content**: Editable Homepage hero/sections/announcement ribbon/featured/best-sellers, Testimonials (with photo uploads), Policies, and About page
- **Restock Requests**: Customer waitlist tracking with unmarked-request badges
- **Settings & Auth**: Store settings, brand logo, delivery fees, contact/social links, live brand theme colors, CLI-only admin provisioning, HMAC-signed `HttpOnly` session auth (`scryptSync`) with credential-version revocation, and shared database-backed login/setup rate limiting

---

## Tech Stack
- **Framework:** Next.js 15 (App Router), React 19, TypeScript
- **Styling & Motion:** Tailwind CSS, Radix UI, Lucide Icons, Framer Motion, GSAP, Lenis
- **Database:** Neon Postgres (`pg` connection pool, JSONB columns, advisory locks, transactions)
- **Object Storage:** S3-compatible private bucket (AWS SDK v3, presigned `PUT`/`DELETE` uploads, proxied media delivery)
- **Forms & Validation:** React Hook Form, Zod
- **Utilities:** `sharp`, `pdf-lib`, `sonner`
- **Runtime & Deployment:** Bun, Vercel (`@vercel/functions`)

---

## Architecture Highlights
- **Data Isolation**: Public API responses strip admin-only `costPrice` fields before sending products to the storefront; the shared client payload also omits unused offers and detail-only product fields.
- **Cost & Price Snapshots**: Orders freeze `listUnitPrice`, `unitPrice`, and `costPrice` at purchase time so later catalog edits never alter historical profit reports.
- **Static/ISR + Tagged Caching**: Public storefront pages are statically prerendered/ISR (5-minute fallback) with product/collection `generateStaticParams`. Storefront/about/policies/receipt-logo reads use tagged `unstable_cache` and are invalidated on admin writes. Functions run in `sin1` next to the Neon `ap-southeast-1` database.
- **Deploy-Time Schema + Precomputed Sales**: `bun run db:ensure` creates/updates schema at build time (no production request-path DDL) and installs the delivered-count trigger backing `product_delivered_counts`, so storefront reads never scan order items.
- **Direct-to-S3 Uploads**: Large media (brand logo, hero video/poster, about image, collection image, testimonial photos) use presigned `PUT`/`DELETE` URLs under fixed directories: `products/`, `media/collections/`, `media/about/`, `media/logo/`, `media/hero/`, `media/testimonials/`. Presigned PUT signs both `Content-Type` and `Content-Length`; complete routes verify size, content type, and magic bytes via ranged S3 reads.
- **Media Proxy Security**: `/api/images/...` only serves safe keys under `products/` and `media/`, with `nosniff`, sandboxing CSP, and immutable caching; non-image media (video) redirects to short-lived presigned URLs.
- **Dynamic CSS Variable Theming**: Brand primary, text, and accent colors are stored in Postgres and applied via RGB-channel CSS variables with automatic readable shade derivation for light backgrounds.
- **Targeted Database Writes**: Order creation and restock requests use targeted SQL transactions; admin/content edits diff-write only changed rows instead of rewriting the whole store.
- **Order Integrity**: Field length caps, max 50 items, UUID-validated idempotency keys, deterministic HMAC order access tokens (no token-hash overwrites on retry), generic server errors, and order lookup/receipt tokens via `x-order-token`.
- **Receipt Hardening**: Receipt logos only read `/api/images/<public S3 key>` with timeout/size caps; logos are never fetched from arbitrary URLs. Public receipts are rate-limited 30/10 min per IP; admin receipts 60/10 min.
- **Shared Rate Limiting**: Postgres-backed fixed-window throttling across serverless instances: login 5/5 min per validated client IP, setup 10/10 min, order creation 5/10 min, restock 5/10 min, receipts per role. Expired buckets are pruned opportunistically.
- **Security Headers**: CSP (`frame-ancestors`, `object-src`, `base-uri`, `form-action`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy`, and `X-Powered-By` disabled. Admin/order/restock API responses are `private, no-store` by default.

---

## Local Setup

### 1. Install dependencies
```bash
bun install
```

### 2. Configure environment variables
```bash
cp .env.local.example .env.local
```

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled Neon Postgres connection URL |
| `DATABASE_URL_UNPOOLED` | Yes for migrations/build DDL | Direct Postgres connection URL |
| `TEST_DATABASE_URL` | Integration tests only | Dedicated Postgres test database URL; must differ from `DATABASE_URL` |
| `SESSION_SECRET` | Yes in production | Signs admin session cookies and derives order access tokens. Must be high-entropy (>=32 chars, >=12 distinct chars); known placeholders/dev fallback are rejected in production. Generate with `openssl rand -hex 32` |
| `PG_POOL_MAX` | Optional | Per-instance Postgres pool max (defaults to `10`) |
| `AWS_ACCESS_KEY_ID` | Yes for uploads | S3-compatible storage access key |
| `AWS_SECRET_ACCESS_KEY` | Yes for uploads | S3-compatible storage secret key |
| `AWS_ENDPOINT_URL` / `AWS_ENDPOINT_URL_S3` | Yes for uploads | S3-compatible endpoint URL |
| `AWS_REGION` | Optional | S3 region (defaults to `us-east-1`) |
| `S3_BUCKET` | Yes for uploads | Private bucket for product images and media |

### 3. Run the development server
```bash
bun run dev
```

Open http://localhost:3000 (Admin CMS: http://localhost:3000/admin).

On an empty Postgres database, the schema is initialized (via `bun run db:ensure` at deploy/build time; dev and tests still auto-ensure it) and placeholder data is seeded from `src/lib/seed.ts`. No default admin credentials are seeded.

### 4. Create the administrator account

Admin creation is CLI-only; web-based setup is disabled and `/admin/login` shows CLI/contact instructions when no admin exists.

```bash
# Interactive prompt (masked password + confirmation)
bun run admin:create

# Non-interactive
printf '%s' "$ADMIN_PASSWORD" | bun run admin:create -- --identifier admin@example.com --password-stdin
```

- Identifier: 3–254 characters (lowercased). Password: 10–1024 characters.
- Supports `--identifier`, `--password-stdin`, or env `ADMIN_IDENTIFIER` / `ADMIN_PASSWORD`.
- Refuses to overwrite an already-configured admin; use the admin console to change credentials later.
- The command loads `.env` / `.env.local` and uses `DATABASE_URL_UNPOOLED` when available, so it can target a deployed database from your machine.

---

## Deployment

- `vercel.json` sets `installCommand: bun install`, `buildCommand: bun run db:ensure && bun run build`, and `regions: ["sin1"]`.
- `db:ensure` runs schema DDL before the Next build; production request paths skip runtime DDL. `DATABASE_URL` (or `DATABASE_URL_UNPOOLED`) must be available at build time.
- Vercel Git integration deploys the `main` branch to Production automatically; deployment URLs and previews are protected by Vercel Authentication. Public traffic is served via the custom production domain.
- After the first deployment, run `bun run admin:create` locally against the production database env to provision the admin account.
- Media directories in the private bucket: `products/` (product images), `media/collections/`, `media/about/`, `media/logo/`, `media/hero/`, `media/testimonials/`.

---

## Testing

Tests are split into unit tests and PostgreSQL integration tests.

- **Unit tests** cover checkout validation, field length caps, max 50-item orders, UUID idempotency key validation, deterministic access tokens, quantity sanitization, and empty-cart order validation. No database required.
- **Integration tests** cover real order creation, UUID idempotency, caller-owned transactions, rollback, and concurrent requests against PostgreSQL. Idempotent retries no longer rotate/overwrite the stored access token hash.

```bash
# Unit tests only — no database needed
bun run test:unit

# PostgreSQL integration tests (requires a dedicated test database)
TEST_DATABASE_URL="postgresql://.../atelier_test?..." bun run test:integration

# Complete suite (unit + integration)
TEST_DATABASE_URL="postgresql://.../atelier_test?..." bun test
```

`bun test` runs both suites. It **fails loudly** when `TEST_DATABASE_URL` is missing; integration tests are never silently skipped. Integration tests refuse to run if `TEST_DATABASE_URL` targets the same database as `DATABASE_URL` / `DATABASE_URL_UNPOOLED` (including pooled equivalents). They initialize the test schema, seed minimal fixtures, roll back ordinary tests, and clean up committed concurrent tests.

> `bun test` does not automatically load `.env.local`, so provide `TEST_DATABASE_URL` in the shell or CI environment. On PowerShell use `$env:TEST_DATABASE_URL="..."`.

---

## Scripts

```bash
bun run dev              # Start development server
bun run build            # Production build
bun run start            # Start production server
bun run admin:create     # Create the initial administrator account (CLI)
bun run db:ensure        # Apply schema DDL and delivered-count trigger (run by Vercel build)
bun run db:migrate <snapshot.json> [--force] # Import a JSON snapshot into Postgres
bun run images:migrate   # Upload local product images to S3
bun run hero:migrate     # Upload local hero video/poster to S3
bun run test:unit        # Run unit tests (no PostgreSQL required)
bun run test:integration # Run PostgreSQL integration tests (needs TEST_DATABASE_URL)
bun test                 # Run complete test suite (needs TEST_DATABASE_URL)
```

---

## License

Copyright (c) 2026 Nahian Al Nur

All rights reserved.

This repository is publicly available for viewing and
educational evaluation purposes only.

No permission is granted to copy, modify, distribute,
or commercially exploit this software without prior
written permission from the copyright holder.
