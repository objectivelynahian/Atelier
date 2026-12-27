"use client";

import Link from "next/link";
import { Mail, MapPin, Phone, ShieldCheck, Truck, Wallet } from "lucide-react";
import { useStorefront } from "@/context/StorefrontContext";

export function Footer() {
  const { collections, settings, homepage } = useStorefront();
  const logoSrc = homepage.logoSrc || "/images/atelier-logo.png";

  return (
    <footer className="border-t border-brand-accent/20 bg-brand-bg text-brand-text">
      <div className="border-b border-brand-accent/15">
        <div className="mx-auto grid max-w-[1400px] gap-6 px-5 py-8 sm:grid-cols-3 sm:px-8 lg:px-10">
          <div className="flex items-start gap-3.5">
            <ShieldCheck
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-text"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-sm font-medium text-brand-text">
                100% Authentic Fragrances
              </p>
              <p className="mt-0.5 text-xs text-brand-text/60">
                Hand-decanted directly from original designer &amp; niche flacons.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <Truck
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-text"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-sm font-medium text-brand-text">
                Nationwide Delivery Across Bangladesh
              </p>
              <p className="mt-0.5 text-xs text-brand-text/60">
                Inside Dhaka ৳{settings.deliveryInsideDhaka} · Outside Dhaka ৳
                {settings.deliveryOutsideDhaka}
              </p>
            </div>
          </div>
          <div className="flex items-start gap-3.5">
            <Wallet
              className="mt-0.5 h-5 w-5 shrink-0 text-brand-text"
              strokeWidth={1.6}
            />
            <div>
              <p className="text-sm font-medium text-brand-text">
                Cash on Delivery &amp; Manual bKash
              </p>
              <p className="mt-0.5 text-xs text-brand-text/60">
                Guest checkout in under 2 minutes with zero account required.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-14 sm:px-8 md:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr] lg:px-10">
        <div>
          <Link
            href="/"
            aria-label={settings.storeName}
            className="inline-flex items-center transition-opacity hover:opacity-90"
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={logoSrc}
              alt={settings.storeName}
              width={570}
              height={313}
              className="h-16 w-auto object-contain sm:h-20"
            />
          </Link>
          <p className="mt-4 max-w-sm text-sm leading-relaxed text-brand-text/[0.68]">
            Bangladesh&apos;s curated house for authentic luxury perfume decants in
            5 ml, 10 ml, 15 ml, and 30 ml crystal atomizers.
          </p>
          <div className="mt-6 flex items-center gap-4 text-xs font-medium text-brand-text">
            {settings.instagramUrl && (
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noreferrer"
                className="transition hover:text-white"
              >
                Instagram
              </a>
            )}
            <span className="text-brand-text/40">/</span>
            {settings.facebookUrl && (
              <a
                href={settings.facebookUrl}
                target="_blank"
                rel="noreferrer"
                className="transition hover:text-white"
              >
                Facebook
              </a>
            )}
            <span className="text-brand-text/40">/</span>
            <Link href="/contact" className="transition hover:text-white">
              Concierge
            </Link>
          </div>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.16em] text-brand-text">
            Collections
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-brand-text/75">
            {collections.map((col) => (
              <li key={col.id}>
                <Link
                  href={`/collections/${col.slug}`}
                  className="transition hover:text-brand-text"
                >
                  {col.name}
                </Link>
              </li>
            ))}
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.16em] text-brand-text">
            Maison &amp; Policies
          </h3>
          <ul className="mt-4 space-y-2.5 text-sm text-brand-text/75">
            <li>
              <Link href="/shop" className="transition hover:text-brand-text">
                Shop All Perfumes
              </Link>
            </li>
            <li>
              <Link href="/cart" className="transition hover:text-brand-text">
                Shopping Bag
              </Link>
            </li>
            <li>
              <Link
                href="/policies#returns-refunds"
                className="transition hover:text-brand-text"
              >
                Returns &amp; Refunds
              </Link>
            </li>
            <li>
              <Link
                href="/policies#privacy-policy"
                className="transition hover:text-brand-text"
              >
                Privacy Policy
              </Link>
            </li>
            <li>
              <Link
                href="/policies#terms-of-service"
                className="transition hover:text-brand-text"
              >
                Terms of Service
              </Link>
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-xs font-semibold tracking-[0.16em] text-brand-text">
            Dhaka Concierge
          </h3>
          <ul className="mt-4 space-y-3 text-sm text-brand-text/75">
            <li className="flex items-start gap-2.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-text" />
              <span>{settings.address}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 shrink-0 text-brand-text" />
              <span>{settings.contactPhone}</span>
            </li>
            <li className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 shrink-0 text-brand-text" />
              <span>{settings.contactEmail}</span>
            </li>
          </ul>
          <p className="mt-4 text-xs text-brand-text/50">
            {settings.businessHours}
          </p>
        </div>
      </div>

      <div className="border-t border-brand-accent/15">
        <div className="mx-auto flex max-w-[1400px] flex-col items-center justify-between gap-3 px-5 py-5 text-xs text-brand-text/50 sm:flex-row sm:px-8 lg:px-10">
          <p>
            © {new Date().getFullYear()} {settings.storeName} Bangladesh. All
            rights reserved.
          </p>
          <div className="flex items-center gap-5">
            <span>
              Decants are independently rebottled from genuine original
              fragrances.
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
