import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { getPublicStorefrontData } from "@/lib/db";
import { getRelatedProducts } from "@/lib/utils";

export const dynamic = "force-dynamic";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { products } = await getPublicStorefrontData();
  const product = products.find((p) => p.slug === slug);
  if (!product) return { title: "Perfume Not Found" };
  return {
    title: `${product.brand} ${product.name} Decant`,
    description:
      product.tagline ||
      `${product.brand} ${product.name} authentic 5 ml, 10 ml, 15 ml & 30 ml perfume decant in Bangladesh.`,
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const { products, deliveredCounts } = await getPublicStorefrontData();
  const product = products.find((p) => p.slug === slug);
  if (!product) notFound();

  const related = getRelatedProducts(product, products, deliveredCounts, 4);

  return <ProductDetailClient product={product} related={related} />;
}
