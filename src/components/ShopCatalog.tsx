"use client";

import { useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { SlidersHorizontal, X } from "lucide-react";
import { ProductCard } from "@/components/ProductCard";
import { Slider } from "@/components/ui/slider";
import { useStorefront } from "@/context/StorefrontContext";
import {
  formatBDT,
  getEffectivePrice,
  getStartingVariant,
  productHasDiscount,
} from "@/lib/utils";
import type { StorefrontProduct } from "@/types/store";

type BudgetKey = "all" | "under-500" | "500-1500" | "1500-3000" | "3000-plus";
type SortKey = "featured" | "newest" | "best-selling" | "price-asc" | "price-desc";

const BUDGET_PILLS: { key: BudgetKey; label: string; min: number; max: number }[] = [
  { key: "all", label: "All Budgets", min: 0, max: 12000 },
  { key: "under-500", label: "Under ৳500", min: 0, max: 500 },
  { key: "500-1500", label: "৳500 – ৳1,500", min: 500, max: 1500 },
  { key: "1500-3000", label: "৳1,500 – ৳3,000", min: 1500, max: 3000 },
  { key: "3000-plus", label: "Luxury ৳3,000+", min: 3000, max: 12000 },
];

interface ShopCatalogProps {
  lockedCollectionId?: string;
  heading: string;
  subheading: string;
  bannerImage?: string | null;
}

export function ShopCatalog({
  lockedCollectionId,
  heading,
  subheading,
  bannerImage,
}: ShopCatalogProps) {
  const searchParams = useSearchParams();
  const { products, collections, deliveredCounts } = useStorefront();

  const brands = useMemo(() => {
    const set = new Set(products.map((p) => p.brand));
    return [...set].sort((a, b) => a.localeCompare(b));
  }, [products]);

  const [searchQuery, setSearchQuery] = useState(searchParams.get("q") ?? "");
  const [selectedCollectionId, setSelectedCollectionId] = useState<string>(
    lockedCollectionId ?? "all"
  );
  const [selectedBrand, setSelectedBrand] = useState<string>(
    searchParams.get("brand") ?? "all"
  );
  const [budget, setBudget] = useState<BudgetKey>("all");
  const [priceRange, setPriceRange] = useState<[number, number]>([0, 12000]);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [onSaleOnly, setOnSaleOnly] = useState(searchParams.get("sale") === "true");
  const [sortBy, setSortBy] = useState<SortKey>(
    (searchParams.get("sort") as SortKey) || "featured"
  );
  const [visibleCount, setVisibleCount] = useState(12);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    if (lockedCollectionId) {
      setSelectedCollectionId(lockedCollectionId);
    }
    const brandParam = searchParams.get("brand");
    if (brandParam) setSelectedBrand(brandParam);
    const qParam = searchParams.get("q");
    if (qParam !== null) setSearchQuery(qParam);
    const sortParam = searchParams.get("sort") as SortKey | null;
    if (sortParam) setSortBy(sortParam);
    if (searchParams.get("sale") === "true") setOnSaleOnly(true);
  }, [lockedCollectionId, searchParams]);

  const handleBudgetSelect = (key: BudgetKey) => {
    setBudget(key);
    const pill = BUDGET_PILLS.find((b) => b.key === key)!;
    setPriceRange([pill.min, pill.max]);
  };

  const handleSliderChange = (vals: number[]) => {
    setBudget("all");
    setPriceRange([vals[0], vals[1]]);
  };

  const resetFilters = () => {
    setSearchQuery("");
    if (!lockedCollectionId) setSelectedCollectionId("all");
    setSelectedBrand("all");
    setBudget("all");
    setPriceRange([0, 12000]);
    setInStockOnly(false);
    setOnSaleOnly(false);
    setSortBy("featured");
  };

  const getMatchPrice = (p: StorefrontProduct): number => {
    return getEffectivePrice(getStartingVariant(p, p.offer), p.offer);
  };

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    const list = products.filter((p) => {
      if (
        selectedCollectionId !== "all" &&
        !p.collectionIds.includes(selectedCollectionId)
      ) {
        return false;
      }
      if (
        selectedBrand !== "all" &&
        p.brand.toLowerCase() !== selectedBrand.toLowerCase()
      ) {
        return false;
      }
      if (inStockOnly && !p.inStock) return false;
      if (onSaleOnly && !productHasDiscount(p, p.offer)) return false;

      if (q) {
        const hay = `${p.brand} ${p.name} ${p.tagline ?? ""} ${
          p.attributes
            ? [
                ...p.attributes.primary,
                ...p.attributes.secondary,
                ...p.attributes.details,
              ].join(" ")
            : ""
        }`.toLowerCase();
        if (!hay.includes(q)) return false;
      }

      const [minP, maxP] = priceRange;
      if (minP >= 3000) {
        const hasLuxurySize = p.variants.some((v) => {
          const ep = getEffectivePrice(v, p.offer);
          return ep >= minP && ep <= maxP;
        });
        if (!hasLuxurySize) return false;
      } else {
        const startPrice = getEffectivePrice(
          getStartingVariant(p, p.offer),
          p.offer
        );
        if (startPrice < minP || startPrice > maxP) return false;
      }

      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case "newest":
        sorted.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        break;
      case "best-selling":
        sorted.sort(
          (a, b) =>
            (deliveredCounts[b.id] ?? 0) - (deliveredCounts[a.id] ?? 0) ||
            Number(b.isBestSeller) - Number(a.isBestSeller)
        );
        break;
      case "price-asc":
        sorted.sort((a, b) => getMatchPrice(a) - getMatchPrice(b));
        break;
      case "price-desc":
        sorted.sort((a, b) => getMatchPrice(b) - getMatchPrice(a));
        break;
      default:
        sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
    }
    return sorted;
  }, [
    products,
    deliveredCounts,
    searchQuery,
    selectedCollectionId,
    selectedBrand,
    priceRange,
    inStockOnly,
    onSaleOnly,
    sortBy,
  ]);

  const activeFilterCount =
    (!lockedCollectionId && selectedCollectionId !== "all" ? 1 : 0) +
    (selectedBrand !== "all" ? 1 : 0) +
    (priceRange[0] > 0 || priceRange[1] < 12000 ? 1 : 0) +
    (inStockOnly ? 1 : 0) +
    (onSaleOnly ? 1 : 0) +
    (searchQuery.trim() ? 1 : 0);

  const FilterControls = (
    <div className="space-y-7">
      <div>
        <label className="block text-xs font-semibold tracking-[0.12em] text-brand-bg">
          Search
        </label>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Product, brand, or category..."
          className="mt-2 h-10 w-full rounded-lg border border-brand-bg/[0.18] bg-white px-3 text-sm text-brand-bg placeholder-brand-bg/40 focus:border-brand-bg focus:outline-none"
        />
      </div>

      <div>
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold tracking-[0.12em] text-brand-bg">
            Price Range
          </span>
          <span className="text-xs font-medium tabular-nums text-brand-accent-dark">
            {formatBDT(priceRange[0])} – {formatBDT(priceRange[1])}
          </span>
        </div>
        <div className="mt-3">
          <Slider
            min={0}
            max={12000}
            step={100}
            value={priceRange}
            onValueChange={handleSliderChange}
            aria-label="Filter by price range"
          />
        </div>
      </div>

      {!lockedCollectionId && (
        <div>
          <p className="text-xs font-semibold tracking-[0.12em] text-brand-bg">
            Collection
          </p>
          <div className="mt-2.5 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setSelectedCollectionId("all")}
              className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                selectedCollectionId === "all"
                  ? "bg-brand-bg text-brand-text"
                  : "border border-brand-bg/15 bg-white text-brand-bg/80 hover:border-brand-bg"
              }`}
            >
              All
            </button>
            {collections.map((col) => (
              <button
                key={col.id}
                type="button"
                onClick={() => setSelectedCollectionId(col.id)}
                className={`rounded-full px-3 py-1.5 text-xs font-medium transition ${
                  selectedCollectionId === col.id
                    ? "bg-brand-bg text-brand-text"
                    : "border border-brand-bg/15 bg-white text-brand-bg/80 hover:border-brand-bg"
                }`}
              >
                {col.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <div>
        <label
          htmlFor="brand-filter"
          className="block text-xs font-semibold tracking-[0.12em] text-brand-bg"
        >
          Brand
        </label>
        <select
          id="brand-filter"
          value={selectedBrand}
          onChange={(e) => setSelectedBrand(e.target.value)}
          className="mt-2 h-10 w-full rounded-lg border border-brand-bg/[0.18] bg-white px-3 text-sm text-brand-bg focus:border-brand-bg focus:outline-none"
        >
          <option value="all">All Brands ({brands.length})</option>
          {brands.map((b) => (
            <option key={b} value={b}>
              {b}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-3 border-t border-brand-bg/10 pt-5">
        <label className="flex cursor-pointer items-center justify-between text-sm text-brand-bg">
          <span>In Stock Only</span>
          <input
            type="checkbox"
            checked={inStockOnly}
            onChange={(e) => setInStockOnly(e.target.checked)}
            className="h-4 w-4 accent-brand-bg"
          />
        </label>
        <label className="flex cursor-pointer items-center justify-between text-sm text-brand-bg">
          <span>On Sale Only</span>
          <input
            type="checkbox"
            checked={onSaleOnly}
            onChange={(e) => setOnSaleOnly(e.target.checked)}
            className="h-4 w-4 accent-brand-bg"
          />
        </label>
      </div>

      {activeFilterCount > 0 && (
        <button
          type="button"
          onClick={resetFilters}
          className="w-full rounded-full border border-brand-bg/25 py-2.5 text-xs font-semibold text-brand-bg transition hover:border-brand-bg"
        >
          Reset All Filters ({activeFilterCount})
        </button>
      )}
    </div>
  );

  return (
    <div className="bg-[#F7F3EB] text-brand-bg">
      <section className="relative overflow-hidden border-b border-brand-accent/20 bg-brand-bg text-brand-text">
        {bannerImage && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={bannerImage}
              alt=""
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 h-full w-full object-cover opacity-28"
            />
            <div
              aria-hidden="true"
              className="absolute inset-0 bg-gradient-to-r from-brand-bg via-brand-bg/85 to-brand-bg/45"
            />
          </>
        )}
        <div className="relative mx-auto max-w-[1400px] px-5 py-14 sm:px-8 lg:px-10 lg:py-16">
          <h1 className="font-serif text-4xl font-light sm:text-5xl lg:text-6xl">
            {heading}
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-relaxed text-brand-text/75 sm:text-[15px]">
            {subheading}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-5 py-10 sm:px-8 lg:px-10 lg:py-12">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-bg/[0.12] pb-6">
          <div className="flex flex-wrap items-center gap-2">
            {BUDGET_PILLS.map((pill) => {
              const active = budget === pill.key;
              return (
                <button
                  key={pill.key}
                  type="button"
                  onClick={() => handleBudgetSelect(pill.key)}
                  className={`rounded-full px-4 py-2 text-xs font-medium transition ${
                    active
                      ? "bg-brand-bg text-brand-text shadow-sm"
                      : "border border-brand-bg/15 bg-white text-brand-bg hover:border-brand-accent"
                  }`}
                >
                  {pill.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(true)}
              className="inline-flex h-10 items-center gap-2 rounded-full border border-brand-bg/20 bg-white px-4 text-xs font-semibold text-brand-bg lg:hidden"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              <span>
                Filters{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
              </span>
            </button>

            <div className="flex items-center gap-2">
              <label
                htmlFor="sort-select"
                className="hidden text-xs text-brand-bg/60 sm:inline"
              >
                Sort
              </label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortKey)}
                className="h-10 rounded-full border border-brand-bg/20 bg-white px-4 py-0 text-xs font-medium leading-none text-brand-bg focus:border-brand-bg focus:outline-none"
              >
                <option value="featured">Featured</option>
                <option value="newest">Newest</option>
                <option value="best-selling">Best Selling</option>
                <option value="price-asc">Price: Low to High</option>
                <option value="price-desc">Price: High to Low</option>
              </select>
            </div>
          </div>
        </div>

        <div className="mt-8 grid gap-10 lg:grid-cols-12">
          <aside className="hidden lg:col-span-3 lg:block">
            <div className="sticky top-24 rounded-2xl border border-brand-bg/10 bg-white/70 p-6">
              {FilterControls}
            </div>
          </aside>

          <div className="lg:col-span-9">
            <p className="mb-5 text-xs text-brand-bg/60">
              Showing{" "}
              <span className="font-semibold text-brand-bg">
                {Math.min(visibleCount, filtered.length)}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-brand-bg">
                {filtered.length}
              </span>{" "}
              products
            </p>

            {filtered.length === 0 ? (
              <div className="rounded-2xl border border-brand-bg/[0.12] bg-white/75 px-6 py-16 text-center">
                <p className="font-serif text-3xl text-brand-bg">
                  No products match those filters
                </p>
                <p className="mt-2 text-sm text-brand-bg/65">
                  Try widening your budget range or clearing a brand or size filter.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-6 rounded-full bg-brand-bg px-6 py-2.5 text-xs font-semibold text-brand-text"
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-5 sm:grid-cols-3 sm:gap-6">
                  {filtered.slice(0, visibleCount).map((product) => (
                    <ProductCard key={product.id} product={product} />
                  ))}
                </div>

                {visibleCount < filtered.length && (
                  <div className="mt-12 text-center">
                    <button
                      type="button"
                      onClick={() => setVisibleCount((c) => c + 9)}
                      className="rounded-full border border-brand-bg px-8 py-3 text-xs font-semibold tracking-[0.14em] text-brand-bg transition hover:bg-brand-bg hover:text-brand-text"
                    >
                      Load More Products
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {mobileFiltersOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            onClick={() => setMobileFiltersOpen(false)}
            className="fixed inset-0 bg-brand-bg/65 backdrop-blur-sm"
          />
          <div className="relative z-10 flex h-full w-full max-w-sm flex-col bg-[#F7F3EB] p-6 shadow-2xl">
            <div className="flex items-center justify-between border-b border-brand-bg/[0.12] pb-4">
              <h2 className="font-serif text-2xl text-brand-bg">Filters</h2>
              <button
                type="button"
                onClick={() => setMobileFiltersOpen(false)}
                aria-label="Close filters"
                className="p-1.5 text-brand-bg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-5 flex-1 overflow-y-auto pr-1">{FilterControls}</div>
            <button
              type="button"
              onClick={() => setMobileFiltersOpen(false)}
              className="mt-4 h-11 w-full rounded-full bg-brand-bg text-xs font-semibold text-brand-text"
            >
              Show {filtered.length} Products
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
