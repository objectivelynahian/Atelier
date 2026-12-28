"use client";

import Link from "next/link";
import {
  formatBDT,
  getDiscountPercent,
  getEffectivePrice,
  getStartingVariant,
} from "@/lib/utils";
import type { PublicProduct } from "@/types/store";

interface ProductCardProps {
  product: PublicProduct;
}

export function ProductCard({ product }: ProductCardProps) {
  const startingVariant = getStartingVariant(product, product.offer);
  const effectivePrice = getEffectivePrice(startingVariant, product.offer);
  const discountPct = getDiscountPercent(startingVariant, product.offer);
  const hasDiscount = discountPct > 0;
  const variantSizes = product.variants.map((variant) => variant.size);
  const sizeRange =
    variantSizes.length > 1
      ? `${Math.min(...variantSizes)} – ${Math.max(...variantSizes)}`
      : `${variantSizes[0] ?? ""}`;

  return (
    <article className="group flex flex-col">
      <div className="relative aspect-[4/5] w-full overflow-hidden rounded-xl bg-[#EAE2D2]">
        <Link
          href={`/product/${product.slug}`}
          className="block h-full w-full"
          aria-label={`View ${product.brand} ${product.name}`}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={product.images[0]}
            alt={`${product.brand} ${product.name}`}
            loading="lazy"
            className={`h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.04] ${
              !product.inStock ? "opacity-75 grayscale-[25%]" : ""
            }`}
          />
        </Link>

        {/* Sale & Out-of-Stock Badges (PRD §3.4 & §3.7) */}
        <div className="pointer-events-none absolute left-3 top-3 flex flex-col gap-1.5">
          {!product.inStock ? (
            <span className="rounded-full bg-brand-bg/[0.92] px-3 py-1 text-[10px] font-semibold tracking-[0.12em] text-brand-text">
              Out of Stock
            </span>
          ) : hasDiscount ? (
            <span className="rounded-full bg-brand-accent px-2.5 py-1 text-[10px] font-semibold tracking-[0.1em] text-brand-bg">
              {discountPct}% OFF
            </span>
          ) : null}
        </div>
      </div>

      <div className="mt-3.5 flex flex-1 flex-col justify-between">
        <div>
          <p className="text-[11px] font-medium tracking-[0.12em] text-brand-accent-dark">
            {product.brand}
          </p>
          <Link
            href={`/product/${product.slug}`}
            className="mt-0.5 block font-serif text-[21px] font-normal leading-snug text-brand-bg transition-colors hover:text-brand-bg"
          >
            {product.name}
          </Link>
          {product.tagline && (
            <p className="mt-0.5 line-clamp-1 text-xs text-brand-bg/55">
              {product.tagline}
            </p>
          )}
        </div>

        <div className="mt-2.5 flex items-baseline justify-between gap-2 border-t border-brand-bg/10 pt-2.5 tabular-nums">
          <div className="flex items-baseline gap-2">
            <span className="text-sm font-semibold text-brand-bg">
              {formatBDT(effectivePrice)}
            </span>
            {hasDiscount && (
              <span className="text-xs text-brand-bg/40 line-through">
                {formatBDT(startingVariant.price)}
              </span>
            )}
          </div>
          <span className="text-[11px] text-brand-bg/50">Sizes {sizeRange}</span>
        </div>
      </div>
    </article>
  );
}
