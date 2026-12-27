"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type { PublicStorefrontPayload } from "@/lib/db";
import { DEFAULT_TESTIMONIALS } from "@/lib/testimonials";
import type {
  BannerMessage,
  Collection,
  HomepageConfig,
  Offer,
  PublicProduct,
  Settings,
} from "@/types/store";

interface StorefrontContextValue {
  loading: boolean;
  products: PublicProduct[];
  collections: Collection[];
  banners: BannerMessage[];
  offers: Offer[];
  settings: Settings;
  homepage: HomepageConfig;
  deliveredCounts: Record<string, number>;
  refresh: () => Promise<void>;
}

const DEFAULT_SETTINGS: Settings = {
  storeName: "Atelier",
  bkashNumber: "01711-000000",
  deliveryInsideDhaka: 80,
  deliveryOutsideDhaka: 130,
  bestSellerMode: "auto",
  contactPhone: "+880 1711-000000",
  contactEmail: "concierge@atelier.example",
  address: "House 18, Road 11, Banani, Dhaka 1213, Bangladesh",
  businessHours: "Saturday – Thursday, 10:00 AM – 9:00 PM BST",
  facebookUrl: "https://facebook.com",
  instagramUrl: "https://instagram.com",
  whatsappNumber: "+880 1711-000000",
  ribbonEnabled: true,
  ribbonBackground: "#031917",
  ribbonTextColor: "#ebd39e",
};

const DEFAULT_HOMEPAGE: HomepageConfig = {
  hero: {
    mediaType: "video",
    videoSrc: "/api/images/media/video/atelier-hero.mp4",
    imageSrc: "/api/images/media/video/atelier-hero-poster.webp",
    quote: "Perfume is the art that makes memory speak.",
    slides: [
      {
        headline: "Choose Your Own",
        accent: "Fragrance.",
        subtext:
          "Authentic designer and niche perfumes hand-poured in Bangladesh across 5 ml, 10 ml, 15 ml, and 30 ml crystal atomizers.",
      },
    ],
    ctaText: "Shop Now",
    ctaLink: "/shop",
  },
  sections: {
    collections: true,
    featured: true,
    newArrivals: true,
    bestSellers: true,
    testimonials: true,
  },
  featuredProductIds: [],
  manualBestSellerIds: [],
  testimonials: DEFAULT_TESTIMONIALS,
};

const StorefrontContext = createContext<StorefrontContextValue | null>(null);

export function StorefrontProvider({
  initialData,
  children,
}: {
  initialData?: PublicStorefrontPayload;
  children: ReactNode;
}) {
  const [data, setData] = useState<PublicStorefrontPayload | null>(
    initialData ?? null
  );
  const [loading, setLoading] = useState(!initialData);

  const refresh = useCallback(async () => {
    try {
      const res = await fetch("/api/storefront", { cache: "no-store" });
      if (!res.ok) return;
      const json = (await res.json()) as PublicStorefrontPayload;
      setData(json);
    } catch {
      // ignore transient network errors
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!initialData) {
      refresh();
    }
  }, [initialData, refresh]);

  const value = useMemo<StorefrontContextValue>(
    () => ({
      loading,
      products: data?.products ?? [],
      collections: data?.collections ?? [],
      banners: data?.banners ?? [],
      offers: data?.offers ?? [],
      settings: data?.settings ?? DEFAULT_SETTINGS,
      homepage: data?.homepage ?? DEFAULT_HOMEPAGE,
      deliveredCounts: data?.deliveredCounts ?? {},
      refresh,
    }),
    [loading, data, refresh]
  );

  return (
    <StorefrontContext.Provider value={value}>
      {children}
    </StorefrontContext.Provider>
  );
}

export function useStorefront(): StorefrontContextValue {
  const ctx = useContext(StorefrontContext);
  if (!ctx) {
    throw new Error("useStorefront must be used within StorefrontProvider");
  }
  return ctx;
}
