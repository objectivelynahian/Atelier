"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BadgePercent,
  BookOpen,
  ExternalLink,
  FolderKanban,
  Home,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquareQuote,
  Package,
  PackageCheck,
  ScrollText,
  Settings,
  ShoppingBag,
  X,
} from "lucide-react";
import { useAdmin } from "@/context/AdminContext";

const NAV_ITEMS = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard, exact: true },
  { label: "Orders", href: "/admin/orders", icon: ShoppingBag, badge: true },
  { label: "Products", href: "/admin/products", icon: Package },
  { label: "Collections", href: "/admin/collections", icon: FolderKanban },
  { label: "Offers", href: "/admin/offers", icon: BadgePercent },
  { label: "Restock Requests", href: "/admin/restock", icon: PackageCheck, restockBadge: true },
  { label: "Homepage", href: "/admin/homepage", icon: Home },
  { label: "Ribbon", href: "/admin/ribbon", icon: Megaphone },
  {
    label: "Testimonials",
    href: "/admin/testimonials",
    icon: MessageSquareQuote,
  },
  { label: "Policies", href: "/admin/policies", icon: ScrollText },
  { label: "About", href: "/admin/about", icon: BookOpen },
  { label: "Settings", href: "/admin/settings", icon: Settings },
];

export function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { loading, authenticated, state, unseenOrders, unseenRestockRequests, logout } =
    useAdmin();
  const [mobileOpen, setMobileOpen] = useState(false);

  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  if (loading || !authenticated || !state) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F7F3EB] text-[#072E2B]">
        <div className="text-center">
          <p className="font-serif text-3xl tracking-[0.24em] text-[#072E2B]">
            ATELIER
          </p>
          <p className="mt-2 text-xs text-[#072E2B]/60">
            Verifying admin session...
          </p>
        </div>
      </div>
    );
  }

  const isActive = (href: string, exact?: boolean) => {
    if (exact) return pathname === href;
    if (href === "/admin/orders") {
      return pathname === "/admin/orders" || (pathname.startsWith("/admin/orders/") && pathname !== "/admin/orders/new");
    }
    return pathname === href || pathname.startsWith(href + "/");
  };

  const SidebarContent = (
    <div className="flex h-full flex-col bg-[var(--brand-bg)] text-brand-text">
      {/* Brand Header */}
      <div className="flex min-h-16 items-center justify-between border-b border-[#C8A253]/20 px-5 py-3">
        <Link href="/admin" className="flex flex-col items-start gap-1">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={state.homepage.logoSrc || "/images/atelier-logo.png"}
            alt={state.settings.storeName}
            width={570}
            height={313}
            className="h-9 w-auto object-contain"
          />
          <span className="text-[10px] tracking-[0.18em] text-brand-text/50">
            ADMIN CONSOLE
          </span>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          aria-label="Close sidebar"
          className="rounded-lg p-1.5 text-brand-text/70 hover:bg-white/10 md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Navigation Links (PRD §4.8) */}
      <nav aria-label="Admin sidebar" className="flex-1 space-y-1 overflow-y-auto px-3 py-4">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.href, item.exact);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={`flex items-center justify-between rounded-lg px-3.5 py-2.5 text-[13px] font-medium transition ${
                active
                  ? "bg-[var(--brand-bg)] text-brand-text ring-1 ring-[#C8A253]/30"
                  : "text-brand-text/75 hover:bg-white/[0.05] hover:text-brand-text"
              }`}
            >
              <span className="flex items-center gap-3">
                <Icon
                  className={`h-4 w-4 ${
                    active ? "text-brand-text" : "text-brand-text/55"
                  }`}
                  strokeWidth={1.75}
                />
                <span>{item.label}</span>
              </span>

              {/* Red badge showing unseen orders count (PRD §4.8) */}
              {item.badge && unseenOrders > 0 && (
                <span
                  aria-label={`${unseenOrders} unseen orders`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold tabular-nums text-white shadow-sm"
                >
                  {unseenOrders}
                </span>
              )}

              {/* Red badge showing restock requests not yet marked */}
              {item.restockBadge && unseenRestockRequests > 0 && (
                <span
                  aria-label={`${unseenRestockRequests} unmarked restock requests`}
                  className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 text-[11px] font-bold tabular-nums text-white shadow-sm"
                >
                  {unseenRestockRequests}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Footer Actions */}
      <div className="space-y-2 border-t border-[#C8A253]/15 p-3">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-between rounded-lg border border-[#C8A253]/25 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-brand-text transition hover:border-[#D6B36A]"
        >
          <span>View Public Storefront</span>
          <ExternalLink className="h-3.5 w-3.5" />
        </Link>

        <div className="flex items-center justify-between px-2 pt-1">
          <span className="truncate text-[11px] text-brand-text/55">
            {state.adminIdentifier}
          </span>
          <button
            type="button"
            onClick={logout}
            className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs text-brand-text/75 transition hover:bg-white/10 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sign Out</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F7F3EB] text-[#072E2B] md:flex">
      {/* Desktop & Tablet Persistent Sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#072E2B]/15 md:block lg:w-64">
        <div className="sticky top-0 h-screen">{SidebarContent}</div>
      </aside>

      {/* Mobile Top Header */}
      <div className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-[#C8A253]/20 bg-[var(--brand-bg)] px-4 text-brand-text md:hidden">
        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open admin menu"
          className="inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
        >
          <Menu className="h-5 w-5" />
        </button>
        <Link href="/admin" aria-label={state.settings.storeName} className="flex items-center">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={state.homepage.logoSrc || "/images/atelier-logo.png"}
            alt={state.settings.storeName}
            width={570}
            height={313}
            className="h-9 w-auto object-contain"
          />
        </Link>
        <Link
          href="/admin/orders"
          className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg hover:bg-white/10"
          aria-label="Orders"
        >
          <ShoppingBag className="h-4 w-4 text-brand-text" />
          {unseenOrders > 0 && (
            <span className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
              {unseenOrders}
            </span>
          )}
        </Link>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/60 backdrop-blur-xs"
          />
          <div className="relative z-10 h-full w-64 shadow-2xl">
            {SidebarContent}
          </div>
        </div>
      )}

      {/* Main Content Area */}
      <main className="min-w-0 flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <div className="mx-auto max-w-[1320px]">{children}</div>
      </main>
    </div>
  );
}
