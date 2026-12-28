"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Droplets,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  Truck,
  ZoomIn,
} from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { RestockRequestModal } from "@/components/RestockRequestModal";
import { useCart } from "@/context/CartContext";
import { useStorefront } from "@/context/StorefrontContext";
import {
  formatBDT,
  getDiscountPercent,
  getEffectivePrice,
  getSprayEstimate,
} from "@/lib/utils";
import type { VariantSize, PublicProduct } from "@/types/store";

interface ProductDetailClientProps {
  product: PublicProduct;
  related: PublicProduct[];
}

export function ProductDetailClient({
  product,
  related,
}: ProductDetailClientProps) {
  const router = useRouter();
  const { addItem } = useCart();
  const { settings } = useStorefront();

  const [activeImg, setActiveImg] = useState(0);
  const [zoomed, setZoomed] = useState(false);
  const [zoomOrigin, setZoomOrigin] = useState("50% 50%");
  const [selectedSize, setSelectedSize] = useState<VariantSize>(250);
  const [quantity, setQuantity] = useState(1);
  const [justAdded, setJustAdded] = useState(false);
  const [restockOpen, setRestockOpen] = useState(false);

  const variant =
    product.variants.find((v) => v.size === selectedSize) ?? product.variants[0];
  const effectivePrice = getEffectivePrice(variant, product.offer);
  const discountPct = getDiscountPercent(variant, product.offer);
  const hasDiscount = discountPct > 0;

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!zoomed) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * 100;
    const y = ((e.clientY - rect.top) / rect.height) * 100;
    setZoomOrigin(`${x.toFixed(1)}% ${y.toFixed(1)}%`);
  };

  const handleAddToCart = () => {
    if (!product.inStock) return;
    addItem(product.id, variant.size, quantity, { openCart: true });
    setJustAdded(true);
    setTimeout(() => setJustAdded(false), 1800);
  };

  // PRD §3.5: Buy Now skips the cart and goes straight to checkout with this item
  const handleBuyNow = () => {
    if (!product.inStock) return;
    const params = new URLSearchParams({
      buyNow: product.id,
      size: String(variant.size),
      qty: String(quantity),
    });
    router.push(`/checkout?${params.toString()}`);
  };

  return (
    <div className="bg-[#F7F3EB] text-brand-bg">
      <div className="mx-auto max-w-[1400px] px-5 pt-6 sm:px-8 lg:px-10">
        <nav
          aria-label="Breadcrumb"
          className="flex items-center gap-2 text-xs text-brand-bg/55"
        >
          <Link href="/" className="hover:text-brand-bg">
            Home
          </Link>
          <span>/</span>
          <Link href="/shop" className="hover:text-brand-bg">
            Shop
          </Link>
          <span>/</span>
          <Link
            href={`/shop?brand=${encodeURIComponent(product.brand)}`}
            className="hover:text-brand-bg"
          >
            {product.brand}
          </Link>
          <span>/</span>
          <span className="truncate font-medium text-brand-bg">
            {product.name}
          </span>
        </nav>
      </div>

      <section className="mx-auto grid max-w-[1400px] gap-10 px-5 py-8 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:px-10 lg:py-12">
        {/* === LEFT: MULTI-IMAGE GALLERY === */}
        <div className="lg:col-span-6">
          <div
            onClick={() => setZoomed((z) => !z)}
            onMouseMove={handleMouseMove}
            onMouseLeave={() => setZoomed(false)}
            className="group relative aspect-[4/5] w-full cursor-zoom-in overflow-hidden rounded-2xl bg-[#EAE2D2]"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={product.images[activeImg] || product.images[0]}
              alt={`${product.brand} ${product.name} view ${activeImg + 1}`}
              style={{
                transformOrigin: zoomOrigin,
                transform: zoomed ? "scale(1.85)" : "scale(1)",
              }}
              className="h-full w-full object-cover transition-transform duration-300 ease-out"
            />

            <div className="pointer-events-none absolute left-4 top-4 flex gap-2">
              {!product.inStock ? (
                <span className="rounded-full bg-brand-bg/90 px-3.5 py-1.5 text-xs font-semibold text-brand-text">
                  Out of Stock
                </span>
              ) : hasDiscount ? (
                <span className="rounded-full bg-brand-accent px-3.5 py-1.5 text-xs font-semibold text-brand-bg">
                  Save {discountPct}%
                </span>
              ) : null}
            </div>

            <span className="pointer-events-none absolute bottom-4 right-4 hidden items-center gap-1.5 rounded-full bg-brand-bg/75 px-3 py-1.5 text-[11px] text-brand-text backdrop-blur-sm sm:inline-flex">
              <ZoomIn className="h-3.5 w-3.5" />
              <span>{zoomed ? "Click to reset" : "Click to zoom"}</span>
            </span>

            {product.images.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed(false);
                    setActiveImg((i) =>
                      i === 0 ? product.images.length - 1 : i - 1
                    );
                  }}
                  aria-label="Previous image"
                  className="absolute left-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-brand-bg shadow-md transition hover:bg-white"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setZoomed(false);
                    setActiveImg((i) => (i + 1) % product.images.length);
                  }}
                  aria-label="Next image"
                  className="absolute right-3 top-1/2 -translate-y-1/2 inline-flex h-9 w-9 items-center justify-center rounded-full bg-white/85 text-brand-bg shadow-md transition hover:bg-white"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </>
            )}
          </div>

          {product.images.length > 1 && (
            <div className="mt-4 grid grid-cols-3 gap-3">
              {product.images.map((img, idx) => (
                <button
                  key={`${img}-${idx}`}
                  type="button"
                  onClick={() => {
                    setZoomed(false);
                    setActiveImg(idx);
                  }}
                  className={`aspect-[4/5] overflow-hidden rounded-xl border-2 transition ${
                    idx === activeImg
                      ? "border-brand-bg"
                      : "border-transparent opacity-70 hover:opacity-100"
                  }`}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={img}
                    alt={`${product.name} thumbnail ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* === RIGHT: DETAILS, DECANT SELECTOR & ACTIONS === */}
        <div className="lg:col-span-6">
          <div className="flex flex-wrap items-center gap-2">
            <Link
              href={`/shop?brand=${encodeURIComponent(product.brand)}`}
              className="text-xs font-semibold tracking-[0.16em] text-brand-accent-dark hover:underline"
            >
              {product.brand}
            </Link>
            {product.material && (
              <>
                <span className="text-brand-bg/30">·</span>
                <span className="text-xs text-brand-bg/65">
                  {product.material}
                </span>
              </>
            )}
          </div>

          <h1 className="mt-2 font-serif text-4xl font-light text-brand-bg sm:text-5xl">
            {product.name}
          </h1>

          {(product.category || product.edition) && (
            <div className="mt-3 flex flex-wrap gap-2">
              {product.category && (
                <span className="rounded-full border border-brand-bg/15 bg-white px-3 py-1 text-[11px] font-medium text-brand-bg">
                  {product.category}
                </span>
              )}
              {product.edition && (
                <span className="rounded-full border border-brand-bg/15 bg-white px-3 py-1 text-[11px] font-medium text-brand-bg">
                  {product.edition}
                </span>
              )}
            </div>
          )}

          {/* Dynamic Price Display */}
          <div className="mt-6 flex items-baseline gap-3 border-y border-brand-bg/[0.12] py-5 tabular-nums">
            <span className="font-serif text-4xl font-medium text-brand-bg">
              {formatBDT(effectivePrice)}
            </span>
            {hasDiscount && (
              <>
                <span className="text-lg text-brand-bg/40 line-through">
                  {formatBDT(variant.price)}
                </span>
                <span className="rounded-full bg-brand-accent/25 px-3 py-0.5 text-xs font-semibold text-brand-accent-dark">
                  Save {formatBDT(variant.price - effectivePrice)} ({discountPct}%)
                </span>
              </>
            )}
            <span className="ml-auto text-xs text-brand-bg/60">
              {getSprayEstimate(variant.size)}
            </span>
          </div>

          <p className="mt-5 text-sm leading-relaxed text-brand-bg/[0.78] sm:text-[15px]">
            {product.description}
          </p>

          {/* 4-Size Decant Selector (PRD §3.5) */}
          <div className="mt-7">
            <div className="flex items-center justify-between">
              <p className="text-xs font-semibold tracking-[0.14em] text-brand-bg">
                Select Decant Size
              </p>
              <span className="inline-flex items-center gap-1 text-xs text-brand-accent-dark">
                <Droplets className="h-3.5 w-3.5" />
                {variant.size} ml glass atomizer
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
              {product.variants.map((v) => {
                const active = v.size === selectedSize;
                const vPrice = getEffectivePrice(v, product.offer);
                const vDisc = getDiscountPercent(v, product.offer);
                return (
                  <button
                    key={v.size}
                    type="button"
                    onClick={() => setSelectedSize(v.size)}
                    className={`relative rounded-xl border p-3.5 text-left transition ${
                      active
                        ? "border-brand-bg bg-brand-bg text-brand-text shadow-md"
                        : "border-brand-bg/[0.18] bg-white text-brand-bg hover:border-brand-accent"
                    }`}
                  >
                    {vDisc > 0 && (
                      <span
                        className={`absolute right-2 top-2 rounded px-1.5 py-0.5 text-[9px] font-bold ${
                          active
                            ? "bg-brand-accent text-brand-bg"
                            : "bg-brand-bg/10 text-brand-bg"
                        }`}
                      >
                        -{vDisc}%
                      </span>
                    )}
                    <span className="block font-serif text-2xl">{v.size} ml</span>
                    <span
                      className={`mt-1 block text-xs font-semibold tabular-nums ${
                        active ? "text-brand-text" : "text-brand-bg/75"
                      }`}
                    >
                      {formatBDT(vPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quantity + Add to Cart + Buy Now */}
          <div className="mt-7 space-y-3">
            {!product.inStock ? (
              <div className="rounded-xl border border-red-900/15 bg-red-50/80 px-5 py-4 text-sm text-red-900">
                <p className="font-semibold">Out of Stock</p>
                <p className="mt-0.5 text-xs text-red-900/75">
                  This fragrance is currently out of stock. Explore related
                  scents below or request to restock.
                </p>
              </div>
            ) : (
              <div className="flex flex-wrap items-center gap-3">
                <div className="inline-flex h-12 items-center rounded-full border border-brand-bg/25 bg-white px-2">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    aria-label="Decrease quantity"
                    className="p-2 text-brand-bg/70 hover:text-brand-bg"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-8 text-center text-sm font-semibold tabular-nums">
                    {quantity}
                  </span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(10, q + 1))}
                    aria-label="Increase quantity"
                    className="p-2 text-brand-bg/70 hover:text-brand-bg"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleAddToCart}
                  className="inline-flex h-12 flex-1 items-center justify-center gap-2 rounded-full bg-brand-bg px-6 text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-brand-bg"
                >
                  {justAdded ? (
                    <>
                      <Check className="h-4 w-4 text-brand-text" />
                      <span>Added to Bag</span>
                    </>
                  ) : (
                    <>
                      <ShoppingBag className="h-4 w-4" />
                      <span>
                        Add to Cart · {formatBDT(effectivePrice * quantity)}
                      </span>
                    </>
                  )}
                </button>
              </div>
            )}

            {product.inStock ? (
              <button
                type="button"
                onClick={handleBuyNow}
                className="gold-shimmer-btn h-12 w-full rounded-full bg-brand-accent text-xs font-semibold tracking-[0.16em] text-brand-bg transition hover:bg-brand-accent"
              >
                Buy Now — Direct Checkout
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setRestockOpen(true)}
                className="gold-shimmer-btn h-12 w-full rounded-full bg-brand-accent text-xs font-semibold tracking-[0.16em] text-brand-bg transition hover:bg-brand-accent"
              >
                Request to Restock
              </button>
            )}
          </div>

          {/* Product Specifications */}
          {product.attributes && (
            <div className="mt-9 rounded-2xl border border-brand-bg/[0.12] bg-white/75 p-6">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4 text-brand-accent-dark" />
                <h2 className="font-serif text-2xl text-brand-bg">
                  Specifications
                </h2>
              </div>

              <div className="mt-4 divide-y divide-brand-bg/10 text-sm">
                <div className="grid grid-cols-3 gap-4 py-3">
                  <span className="text-xs font-semibold text-brand-accent-dark">
                    Primary
                  </span>
                  <span className="col-span-2 text-brand-bg/85">
                    {product.attributes.primary.join(", ")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 py-3">
                  <span className="text-xs font-semibold text-brand-accent-dark">
                    Secondary
                  </span>
                  <span className="col-span-2 text-brand-bg/85">
                    {product.attributes.secondary.join(", ")}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-4 py-3">
                  <span className="text-xs font-semibold text-brand-accent-dark">
                    Details
                  </span>
                  <span className="col-span-2 text-brand-bg/85">
                    {product.attributes.details.join(", ")}
                  </span>
                </div>
              </div>
            </div>
          )}

          <div className="mt-6 grid grid-cols-2 gap-4 text-xs text-brand-bg/70">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-brand-accent-dark" />
              <span>100% Authentic Original Juice</span>
            </div>
            <div className="flex items-center gap-2">
              <Truck className="h-4 w-4 text-brand-accent-dark" />
              <span>
                Dhaka ৳{settings.deliveryInsideDhaka} · Nationwide ৳
                {settings.deliveryOutsideDhaka}
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* You May Also Like (PRD §3.5) */}
      {related.length > 0 && (
        <section className="border-t border-brand-bg/10 bg-white/55 py-16 lg:py-20">
          <div className="mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-10">
            <h2 className="font-serif text-3xl font-light text-brand-bg sm:text-4xl">
              You May Also Like
            </h2>
            <div className="mt-8 grid grid-cols-2 gap-5 sm:gap-7 lg:grid-cols-4">
              {related.map((item) => (
                <ProductCard key={item.id} product={item} />
              ))}
            </div>
          </div>
        </section>
      )}

      {restockOpen && (
        <RestockRequestModal
          product={product}
          onClose={() => setRestockOpen(false)}
        />
      )}
    </div>
  );
}
