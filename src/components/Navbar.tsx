"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Menu, Search, ShoppingBag, X } from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useStorefront } from "@/context/StorefrontContext";
import { formatBDT, getEffectivePrice, getStartingVariant } from "@/lib/utils";

export function Navbar() {
  const pathname = usePathname();
  const router = useRouter();
  const { itemCount, openDrawer } = useCart();
  const { products, collections, settings, homepage } = useStorefront();
  const logoSrc = homepage.logoSrc || "/images/atelier-logo.png";

  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState("");
  const searchBoxRef = useRef<HTMLDivElement | null>(null);

  const navItems = useMemo(
    () => [
      ...collections.map((c) => ({
        label: c.name,
        href: `/collections/${c.slug}`,
      })),
      { label: "Shop All", href: "/shop" },
      { label: "About", href: "/about" },
      { label: "Contact", href: "/contact" },
    ],
    [collections]
  );

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 40);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMobileMenuOpen(false);
    setSearchOpen(false);
    setQuery("");
  }, [pathname]);

  useEffect(() => {
    if (!searchOpen) return;
    const onClick = (e: MouseEvent) => {
      if (
        searchBoxRef.current &&
        !searchBoxRef.current.contains(e.target as Node)
      ) {
        setSearchOpen(false);
      }
    };
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, [searchOpen]);

  const suggestions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q) ||
          (p.tagline ?? "").toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [query, products]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = query.trim();
    setSearchOpen(false);
    router.push(trimmed ? `/shop?q=${encodeURIComponent(trimmed)}` : "/shop");
  };

  const headerBg =
    scrolled || mobileMenuOpen || searchOpen
      ? "bg-brand-bg border-brand-accent/25 backdrop-blur-md shadow-[0_10px_30px_rgba(3,20,18,0.22)] text-brand-text"
      : "bg-brand-bg border-brand-accent/15 text-brand-text";

  return (
    <header
      className={`sticky top-0 z-40 w-full border-b transition-colors duration-300 ${headerBg}`}
    >
      <div className="mx-auto flex h-16 max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-10">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileMenuOpen}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full text-brand-text/90 transition hover:bg-white/5 hover:text-brand-text lg:hidden"
          >
            {mobileMenuOpen ? (
              <X className="h-5 w-5" />
            ) : (
              <Menu className="h-5 w-5" />
            )}
          </button>

          <Link
            href="/"
            aria-label={settings.storeName}
            className="flex shrink-0 items-center transition-opacity hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={settings.storeName}
              width={570}
              height={313}
              className="h-11 w-auto object-contain sm:h-12"
            />
          </Link>
        </div>

        <nav
          aria-label="Primary navigation"
          className="hidden items-center gap-6 lg:flex xl:gap-7"
        >
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== "/" && pathname.startsWith(item.href + "/"));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`relative py-1 text-[12px] font-medium tracking-[0.12em] transition-colors ${
                  active
                    ? "text-brand-text"
                    : "text-brand-text/80 hover:text-brand-text"
                }`}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-0.5 h-[1px] bg-brand-accent"
                  />
                )}
              </Link>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <button
            type="button"
            onClick={() => setSearchOpen((v) => !v)}
            aria-label="Search fragrances"
            aria-expanded={searchOpen}
            className="inline-flex h-10 items-center gap-2 rounded-full border border-brand-accent/25 bg-white/[0.04] px-3 text-xs text-brand-text/85 transition hover:border-brand-accent/60 hover:text-brand-text"
          >
            <Search className="h-4 w-4" strokeWidth={1.6} />
            <span className="hidden text-[12px] text-brand-text/65 sm:inline">
              Search
            </span>
          </button>

          <button
            type="button"
            onClick={openDrawer}
            aria-label={`Open shopping bag with ${itemCount} items`}
            className="relative inline-flex h-10 items-center gap-2 rounded-full border border-brand-accent/35 bg-brand-bg/70 px-3.5 text-xs font-medium tracking-[0.12em] text-brand-text transition hover:border-brand-accent hover:bg-brand-bg"
          >
            <ShoppingBag className="h-4 w-4" strokeWidth={1.6} />
            <span className="hidden sm:inline">Bag</span>
            <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-accent px-1.5 text-[11px] font-semibold tabular-nums text-brand-bg">
              {itemCount}
            </span>
          </button>
        </div>
      </div>

      {/* Live Instant Search Suggestions (PRD §3.4) */}
      {searchOpen && (
        <div
          ref={searchBoxRef}
          className="border-t border-brand-accent/20 bg-brand-bg/[0.98] px-4 py-4 backdrop-blur-xl sm:px-6"
        >
          <div className="mx-auto max-w-3xl">
            <form onSubmit={handleSearchSubmit} className="flex items-center gap-3">
              <Search className="h-4 w-4 shrink-0 text-brand-text" />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by perfume or brand (Creed Aventus, Baccarat Rouge, Dior, Oud Wood...)"
                className="w-full bg-transparent text-sm text-brand-text placeholder-brand-text/45 focus:outline-none"
                autoFocus
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery("")}
                  className="text-xs text-brand-text/55 hover:text-brand-text"
                >
                  Clear
                </button>
              )}
              <button
                type="submit"
                className="rounded-full bg-brand-accent px-4 py-1.5 text-xs font-semibold text-brand-bg transition hover:bg-brand-accent"
              >
                Search
              </button>
            </form>

            <div className="mt-4 border-t border-white/10 pt-3">
              <p className="mb-2.5 text-[11px] font-medium text-brand-text/70">
                {query.trim()
                  ? `Matching fragrances (${suggestions.length})`
                  : "Popular decants"}
              </p>
              {suggestions.length === 0 ? (
                <p className="py-4 text-sm text-brand-text/60">
                  No perfumes match &ldquo;{query}&rdquo;.
                </p>
              ) : (
                <div className="grid gap-2 sm:grid-cols-2">
                  {suggestions.map((p) => {
                    const startVar = getStartingVariant(p, p.offer);
                    const effPrice = getEffectivePrice(startVar, p.offer);
                    return (
                      <Link
                        key={p.id}
                        href={`/product/${p.slug}`}
                        onClick={() => setSearchOpen(false)}
                        className="flex items-center gap-3 rounded-lg border border-white/5 bg-white/[0.03] p-2 transition hover:border-brand-accent/40 hover:bg-white/[0.06]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.images[0]}
                          alt={`${p.brand} ${p.name}`}
                          className="h-12 w-10 shrink-0 rounded object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[11px] font-medium text-brand-text">
                            {p.brand}
                          </p>
                          <p className="truncate font-serif text-base text-brand-text">
                            {p.name}
                          </p>
                        </div>
                        <div className="text-right">
                          <p className="text-xs font-semibold tabular-nums text-brand-text">
                            {formatBDT(effPrice)}
                          </p>
                          <p className="text-[10px] text-brand-text/50">
                            from {startVar.size} ml
                          </p>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <nav
          aria-label="Mobile navigation"
          className="border-t border-brand-accent/20 bg-brand-bg/[0.98] px-6 py-6 backdrop-blur-xl lg:hidden"
        >
          <div className="grid grid-cols-2 gap-x-6 gap-y-4">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setMobileMenuOpen(false)}
                className="font-serif text-xl text-brand-text transition hover:text-brand-text"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </nav>
      )}
    </header>
  );
}
