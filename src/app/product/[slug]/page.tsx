import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ProductDetailClient } from "@/components/ProductDetailClient";
import { getPublicStorefrontData } from "@/lib/db";
import { getRelatedProducts } from "@/lib/utils";

interface ProductPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const { products } = await getPublicStorefrontData();
  return products.map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { products, settings } = await getPublicStorefrontData();
  const product = products.find((p) => p.slug === slug);
  if (!product) return { title: "Product Not Found" };
  return {
    title: `${product.brand} ${product.name}`,
    description:
      product.tagline ||
      product.description ||
      `${product.brand} ${product.name} available at ${settings.storeName}.`,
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
