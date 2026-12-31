import { Suspense } from "react";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { ShopCatalog } from "@/components/ShopCatalog";
import { getPublicStorefrontData } from "@/lib/db";

interface CollectionPageProps {
  params: Promise<{ slug: string }>;
}

export async function generateStaticParams() {
  const { collections } = await getPublicStorefrontData();
  return collections.map((collection) => ({ slug: collection.slug }));
}

export async function generateMetadata({
  params,
}: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const { collections } = await getPublicStorefrontData();
  const col = collections.find((c) => c.slug === slug);
  if (!col) return { title: "Collection Not Found" };
  return {
    title: `${col.name} Collection`,
    description: col.description,
  };
}

export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const { collections } = await getPublicStorefrontData();
  const collection = collections.find((c) => c.slug === slug);
  if (!collection) notFound();

  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-brand-bg">
          Loading {collection.name} collection...
        </div>
      }
    >
      <ShopCatalog
        lockedCollectionId={collection.id}
        heading={`${collection.name} Collection`}
        subheading={collection.description}
        bannerImage={collection.image}
      />
    </Suspense>
  );
}
