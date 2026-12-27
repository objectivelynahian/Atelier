import { Suspense } from "react";
import type { Metadata } from "next";
import { ShopCatalog } from "@/components/ShopCatalog";

export const metadata: Metadata = {
  title: "Shop All Perfumes",
  description:
    "Browse authentic luxury perfume decants in 5 ml, 10 ml, 15 ml, and 30 ml sizes with budget filters and nationwide Bangladesh delivery.",
};

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-[#072E2B]">
          Loading fragrance catalog...
        </div>
      }
    >
      <ShopCatalog
        heading="Shop All Fragrances"
        subheading="Explore our complete library of genuine designer and niche decants. Filter by budget, house, decant volume, or season."
      />
    </Suspense>
  );
}
