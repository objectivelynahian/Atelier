import Link from "next/link";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { HeroSequence } from "@/components/HeroSequence";
import { ProductCard } from "@/components/ProductCard";
import { TestimonialsSection } from "@/components/TestimonialsSection";
import { getPublicStorefrontData } from "@/lib/db";
import { applyStoreName } from "@/lib/utils";

export const dynamic = "force-dynamic";

/**
 * Atelier Homepage — PRD §3.2 exact section order, controlled by admin settings:
 * 1. Hero section
 * 2. Collections showcase (Men, Women, Unisex, Summer, Winter + admin additions)
 * 3. Featured products (hand-picked by admin)
 * 4. New arrivals (most recently added automatically)
 * 5. Best sellers (automatic from Delivered order counts OR manual admin picks)
 * 6. Testimonials (admin-managed, horizontally scrollable)
 * 7. Footer (rendered globally by AppShell)
 */
export default async function HomePage() {
  const { products, collections, homepage, settings, deliveredCounts } =
    await getPublicStorefrontData();
  const storeName = settings.storeName?.trim() || "Atelier";

  const pById = new Map(products.map((p) => [p.id, p]));

  // 3. Featured products (hand-picked by admin)
  const featured = homepage.featuredProductIds
    .map((id) => pById.get(id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p))
    .slice(0, 4);
  const featuredList =
    featured.length > 0
      ? featured
      : products.filter((p) => p.isFeatured).slice(0, 4);

  // 4. New arrivals (automatically most recently added)
  const newArrivals = [...products]
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, 4);

  // 5. Best sellers (automatic from delivered order counts OR manual mode per PRD §3.2 & §4.9)
  const bestSellers =
    settings.bestSellerMode === "manual"
      ? homepage.manualBestSellerIds
          .map((id) => pById.get(id))
          .filter((p): p is NonNullable<typeof p> => Boolean(p))
          .slice(0, 4)
      : [...products]
          .sort(
            (a, b) =>
              (deliveredCounts[b.id] ?? 0) - (deliveredCounts[a.id] ?? 0) ||
              b.createdAt.localeCompare(a.createdAt)
          )
          .slice(0, 4);

  // 6. Testimonials (managed from Admin → Testimonials)
  const testimonials = (homepage.testimonials ?? []).filter(
    (testimonial) => testimonial.active !== false
  );

  return (
    <div className="bg-[#F7F3EB] text-brand-bg">
      {/* 1. Hero Section */}
      <HeroSequence />

      {/* 2. Collections Showcase (PRD §3.2 & §3.3) */}
      {homepage.sections.collections && collections.length > 0 && (
        <section className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 lg:px-10 lg:py-24">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h2 className="font-serif text-4xl font-light text-brand-bg sm:text-5xl">
                {applyStoreName(
                  homepage.sectionMeta?.collections?.title || "Collections",
                  storeName
                )}
              </h2>
              <p className="mt-2 max-w-lg text-sm text-brand-bg/[0.68]">
                {applyStoreName(
                  homepage.sectionMeta?.collections?.subtitle ||
                    "Curated categories tailored for everyday living.",
                  storeName
                )}
              </p>
            </div>
            <Link
              href="/shop"
              className="inline-flex items-center gap-2 text-xs font-semibold tracking-[0.14em] text-brand-bg underline-offset-4 hover:underline"
            >
              <span>Shop All {products.length} Products</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-5">
            {collections.map((col) => (
              <Link
                key={col.id}
                href={`/collections/${col.slug}`}
                className="group relative aspect-[4/5] overflow-hidden rounded-2xl bg-brand-bg"
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={col.image || "/images/collections/exclusive.webp"}
                  alt={`${col.name} collection`}
                  loading="lazy"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-brand-bg/90 via-brand-bg/25 to-transparent"
                />

                <div className="absolute inset-x-0 bottom-0 flex items-end justify-between p-5 text-brand-text">
                  <div>
                    <p className="text-[10px] font-medium tracking-[0.14em] text-brand-text">
                      {col.tagline}
                    </p>
                    <h3 className="mt-1 font-serif text-3xl font-normal">
                      {col.name}
                    </h3>
                  </div>
                  <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-brand-accent/45 bg-brand-bg/55 text-brand-text backdrop-blur-sm transition-transform duration-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5">
                    <ArrowUpRight className="h-4 w-4" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* 3. Featured Products (PRD §3.2) */}
      {homepage.sections.featured && featuredList.length > 0 && (
        <section className="border-t border-brand-bg/10 bg-white/55 py-20">
          <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-10">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-4xl font-light text-brand-bg">
                  {applyStoreName(
                    homepage.sectionMeta?.featured?.title || "Featured Picks",
                    storeName
                  )}
                </h2>
                <p className="mt-1.5 text-sm text-brand-bg/65">
                  {applyStoreName(
                    homepage.sectionMeta?.featured?.subtitle ||
                      "Hand-picked highlights from our current catalog.",
                    storeName
                  )}
                </p>
              </div>
              <Link
                href="/shop"
                className="hidden items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-brand-bg hover:underline sm:inline-flex"
              >
                <span>Shop All</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-5 sm:gap-7 lg:grid-cols-4">
              {featuredList.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 4. New Arrivals (PRD §3.2 — automatically most recently added) */}
      {homepage.sections.newArrivals && newArrivals.length > 0 && (
        <section className="mx-auto max-w-[1400px] px-5 py-20 sm:px-8 lg:px-10">
          <div className="flex items-end justify-between gap-4">
            <div>
              <h2 className="font-serif text-4xl font-light text-brand-bg">
                {applyStoreName(
                  homepage.sectionMeta?.newArrivals?.title || "New Arrivals",
                  storeName
                )}
              </h2>
              <p className="mt-1.5 text-sm text-brand-bg/65">
                {applyStoreName(
                  homepage.sectionMeta?.newArrivals?.subtitle ||
                    "Freshly added pieces from our latest release.",
                  storeName
                )}
              </p>
            </div>
            <Link
              href="/shop?sort=newest"
              className="hidden items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-brand-bg hover:underline sm:inline-flex"
            >
              <span>Explore Newest</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="mt-10 grid grid-cols-2 gap-5 sm:gap-7 lg:grid-cols-4">
            {newArrivals.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      {/* 5. Best Sellers (PRD §3.2 — auto from Delivered orders or manual picks) */}
      {homepage.sections.bestSellers && bestSellers.length > 0 && (
        <section className="border-t border-brand-bg/10 bg-white/55 py-20">
          <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-10">
            <div className="flex items-end justify-between gap-4">
              <div>
                <h2 className="font-serif text-4xl font-light text-brand-bg">
                  {applyStoreName(
                    homepage.sectionMeta?.bestSellers?.title || "Best Sellers",
                    storeName
                  )}
                </h2>
                <p className="mt-1.5 text-sm text-brand-bg/65">
                  {applyStoreName(
                    homepage.sectionMeta?.bestSellers?.subtitle ||
                      "Our most-requested studio essentials.",
                    storeName
                  )}
                </p>
              </div>
              <Link
                href="/shop?sort=best-selling"
                className="hidden items-center gap-1.5 text-xs font-semibold tracking-[0.14em] text-brand-bg hover:underline sm:inline-flex"
              >
                <span>View Best Sellers</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-2 gap-5 sm:gap-7 lg:grid-cols-4">
              {bestSellers.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 6. Testimonials (PRD §3.2 — editable from Admin → Testimonials) */}
      {homepage.sections.testimonials && testimonials.length > 0 && (
        <TestimonialsSection
          testimonials={testimonials}
          title={homepage.sectionMeta?.testimonials?.title}
          subtitle={homepage.sectionMeta?.testimonials?.subtitle}
        />
      )}
    </div>
  );
}
