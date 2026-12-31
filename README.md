# Atelier — Full-Stack E-Commerce Storefront & Built-in CMS

A full-stack e-commerce storefront and custom built-in admin CMS built with **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS**, **Neon Postgres**, **S3-compatible Object Storage**, and **Bun**.

---

## Features

### Public Storefront
- Editorial homepage with video/image hero carousel, rotating headlines, announcement ribbon, toggleable & renamable sections, and client testimonials
- Shop & collection catalog with filtering, sorting, and live priority-based offer pricing
- Product detail pages with admin-defined size selector, product attributes, and out-of-stock restock requests
- Cart drawer & page, checkout with delivery zones, payment methods (`COD`, `bKash`, `Other`), Zod validation, and idempotent order creation
- Generated PDF receipts for customers and admins (`pdf-lib`)
- Editable `/about`, `/policies`, and `/contact` pages
- Dynamic site-wide branding (logo + primary, text, and accent theme colors) controlled from the admin panel

### Built-in Admin CMS (`/admin`)
- **Dashboard**: Revenue, cost of goods, profit analytics (using admin-only cost snapshots), monthly reports, and top-selling products/variants
- **Orders**: Status tracking, payment verification, unseen-order badges, PDF receipts, and manual order creation (`Facebook`, `Messenger`, `WhatsApp`, `Phone`, `Other`)
- **Catalog**: Product CRUD with flexible admin-defined size names/prices, inline stock toggles, bulk actions, dynamic-column CSV import, and collection management
- **Offers**: Priority-based promotion engine (`Product` > `Collection` > `Store`)
- **Content**: Editable Homepage hero/sections/announcement ribbon/featured/best-sellers, Testimonials (with photo uploads), Policies, and About page
- **Restock Requests**: Customer waitlist tracking with unmarked-request badges
- **Settings & Auth**: Store settings, brand logo, delivery fees, contact/social links, live brand theme colors, CLI-provisioned admin account, HMAC-signed `HttpOnly` session auth (`scryptSync`), and shared database-backed login rate limiting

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
- **Data Isolation**: Public API responses strip admin-only `costPrice` fields before sending products to the storefront.
- **Cost & Price Snapshots**: Orders freeze `listUnitPrice`, `unitPrice`, and `costPrice` at purchase time so later catalog edits never alter historical profit reports.
- **Direct-to-S3 Uploads**: Large media (brand logo, hero video/poster, about image, testimonial photos) use presigned `PUT`/`DELETE` URLs to bypass serverless body-size limits.
- **Dynamic CSS Variable Theming**: Brand primary, text, and accent colors are stored in Postgres and applied via RGB-channel CSS variables with automatic readable shade derivation for light backgrounds.
- **Targeted Database Writes**: Order creation and restock requests use targeted SQL transactions; admin/content edits diff-write only changed rows instead of rewriting the whole store.
- **Shared Rate Limiting**: Postgres-backed throttling protects admin login, order creation, and restock requests across serverless instances.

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
| `DATABASE_URL_UNPOOLED` | Yes for migrations | Direct Postgres connection URL |
| `TEST_DATABASE_URL` | Integration tests only | Dedicated Postgres test database URL; must differ from `DATABASE_URL` |
| `SESSION_SECRET` | Yes in production | Signs admin session cookies (`openssl rand -hex 32`) |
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

On an empty Postgres database, `src/lib/db.ts` automatically creates the schema and seeds placeholder data from `src/lib/seed.ts`. No default admin credentials are seeded. Create the administrator account from the CLI with `bun run admin:create`; web-based admin setup is disabled.

---

## Testing

Tests are split into unit tests and PostgreSQL integration tests.

- **Unit tests** cover checkout validation, quantity sanitization, and empty-cart order validation. No database required.
- **Integration tests** cover real order creation, idempotency, caller-owned transactions, rollback, and concurrent requests against PostgreSQL.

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
