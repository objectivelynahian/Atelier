# Atelier — Luxury Perfume E-Commerce & CMS Template

A full-stack luxury perfume decant storefront and built-in admin CMS built with **Next.js 15**, **React 19**, **TypeScript**, **Tailwind CSS**, **Neon Postgres**, **S3-compatible Object Storage**, and **Bun**.

This is a reusable white-label template using **Atelier** as a placeholder brand. Swap the logo, hero media, seed data, and environment variables to launch your own store.

---

## Features

### Public Storefront
- Editorial homepage with video/image hero carousel, rotating headlines, announcement ribbon, toggleable sections, and client testimonials
- Shop & collection catalog with filtering, sorting, and live priority-based offer pricing
- Product detail pages with decant size selector (`5ml`, `10ml`, `15ml`, `30ml`), scent notes (top/heart/base), and out-of-stock restock requests
- Cart drawer & page, checkout with delivery zones, payment methods (`COD`, `bKash`, `Other`), Zod validation, and idempotent order creation
- Generated PDF receipts for customers and admins (`pdf-lib`)
- Editable `/about`, `/policies`, and `/contact` pages

### Built-in Admin CMS (`/admin`)
- **Dashboard**: Revenue, cost of goods, profit analytics (using admin-only cost snapshots), monthly reports, and top-selling perfumes/sizes
- **Orders**: Status tracking, payment verification, unseen-order badges, PDF receipts, and manual order creation (`Facebook`, `Messenger`, `WhatsApp`, `Phone`, `Other`)
- **Catalog**: Product CRUD, inline stock toggles, bulk actions, CSV import, and collection management
- **Offers**: Priority-based promotion engine (`Product` > `Collection` > `Store`)
- **Content**: Editable Homepage hero/sections/featured/best-sellers, Announcement Ribbon, Testimonials (with photo uploads), Policies, and About page
- **Restock Requests**: Customer waitlist tracking with unmarked-request badges
- **Settings & Auth**: Store settings, delivery fees, contact/social links, and HMAC-signed `HttpOnly` session auth (`scryptSync`)

---

## Quick Start

### 1. Install dependencies
```bash
bun install
```

### 2. Configure environment variables
```bash
cp .env.local.example .env.local
```

Fill in:

| Variable | Required | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | Yes | Pooled Neon Postgres connection URL |
| `DATABASE_URL_UNPOOLED` | Yes for migrations | Direct Postgres connection URL |
| `SESSION_SECRET` | Yes in production | Signs admin session cookies (`openssl rand -hex 32`) |
| `AWS_ACCESS_KEY_ID` | Yes for uploads | S3-compatible storage access key |
| `AWS_SECRET_ACCESS_KEY` | Yes for uploads | S3-compatible storage secret key |
| `AWS_ENDPOINT_URL` | Yes for uploads | S3-compatible endpoint URL |
| `AWS_REGION` | Optional | S3 region (defaults to `us-east-1`) |
| `S3_BUCKET` | Yes for uploads | Private bucket for product images and media |

### 3. Run the development server
```bash
bun run dev
```

Open http://localhost:3000 (Admin CMS: http://localhost:3000/admin).

On an empty Postgres database, `src/lib/db.ts` automatically creates the schema (`13` tables) and seeds placeholder data from `src/lib/seed.ts`.

Default seeded admin credentials (change immediately in Admin → Settings):
- **Identifier:** `admin@atelier.example`
- **Password:** `atelier-admin-demo`

---

## Customizing for Your Brand

1. Replace placeholder logo & hero media in `public/images/atelier-logo.png`, `public/video/atelier-hero.mp4`, and `public/video/atelier-hero-poster.webp`.
2. Update colors and fonts in `tailwind.config.ts` and `src/app/globals.css`.
3. Update default store copy, contact info, and catalog items in `src/lib/seed.ts`.
4. Update metadata in `src/app/layout.tsx`.

---

## Scripts

```bash
bun run dev            # Start development server
bun run build          # Production build
bun run start          # Start production server
bun run lint           # Run ESLint
bun run db:migrate     # Import a JSON snapshot into Postgres
bun run images:migrate # Upload local product images to S3
bun run hero:migrate   # Upload local hero video/poster to S3
bun test               # Run tests
```

---

## Deploy to Vercel

`vercel.json` configures Vercel to install and build with Bun. Set the required environment variables in your Vercel project dashboard and deploy:

```bash
bunx vercel@latest link
bunx vercel@latest deploy --prod
```
