import { Suspense } from "react";
import type { Metadata } from "next";
import { ShopCatalog } from "@/components/ShopCatalog";

export const metadata: Metadata = {
  title: "Shop All Products",
  description:
    "Browse our complete catalog with filters, sorting, and reliable delivery.",
};

export default function ShopPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-brand-bg">
          Loading catalog...
        </div>
      }
    >
      <ShopCatalog
        heading="Shop All Products"
        subheading="Explore our complete collection. Filter by price, category, and more."
      />
    </Suspense>
  );
}
