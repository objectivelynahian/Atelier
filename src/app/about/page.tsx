import Link from "next/link";
import type { Metadata } from "next";
import { ArrowRight, Droplets, ShieldCheck, Sparkles } from "lucide-react";
import { getAboutPageData } from "@/lib/db";
import { applyStoreName } from "@/lib/utils";

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getAboutPageData();
  const storeName = settings.storeName?.trim() || "Atelier";
  return {
    title: "About",
    description: `Learn how ${storeName} curates and crafts thoughtfully designed everyday goods for customers across Bangladesh.`,
  };
}

const PILLAR_ICONS = [ShieldCheck, Droplets, Sparkles];

export default async function AboutPage() {
  const { about, settings } = await getAboutPageData();
  const storeName = settings.storeName?.trim() || "Atelier";

  return (
    <div className="bg-[#F7F3EB] text-brand-bg">
      {/* Hero Header */}
      <section className="border-b border-brand-accent/20 bg-brand-bg text-brand-text">
        <div className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <p className="text-xs font-medium tracking-[0.18em] text-brand-text">
            {applyStoreName(about.heroEyebrow, storeName)}
          </p>
          <h1 className="mt-3 max-w-2xl font-serif text-5xl font-light leading-[1.06] sm:text-6xl">
            {applyStoreName(about.heroHeadline, storeName)}
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-brand-text/75 sm:text-base">
            {applyStoreName(about.heroIntro, storeName)}
          </p>
        </div>
      </section>

      {/* Editorial Story & Pillars */}
      <section className="mx-auto grid max-w-[1400px] gap-12 px-5 py-16 sm:px-8 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-24">
        <div className="lg:col-span-6">
          <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-brand-bg">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={about.imageSrc || "/images/product-placeholder.svg"}
              alt={`${storeName} thoughtfully crafted everyday goods`}
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        <div className="space-y-6 lg:col-span-6">
          <h2 className="font-serif text-4xl font-light text-brand-bg">
            {applyStoreName(about.storyHeadline, storeName)}
          </h2>
          <p className="text-sm leading-relaxed text-brand-bg/[0.78] sm:text-[15px]">
            {applyStoreName(about.storyBody, storeName)}
          </p>

          <div className="grid gap-4 pt-2 sm:grid-cols-3">
            {about.pillars.map((pillar, index) => {
              const Icon = PILLAR_ICONS[index % PILLAR_ICONS.length];
              return (
                <div
                  key={index}
                  className="rounded-xl border border-brand-bg/[0.12] bg-white p-5"
                >
                  <Icon className="h-5 w-5 text-brand-accent-dark" />
                  <h3 className="mt-3 font-serif text-xl">
                    {applyStoreName(pillar.title, storeName)}
                  </h3>
                  <p className="mt-1 text-xs text-brand-bg/65">
                    {applyStoreName(pillar.description, storeName)}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="pt-4">
            <Link
              href={about.ctaLink || "/shop"}
              className="inline-flex h-12 items-center gap-2 rounded-full bg-brand-bg px-7 text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-brand-bg"
            >
              <span>
                {applyStoreName(
                  about.ctaText || "Explore Our Collection",
                  storeName
                )}
              </span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>
    </div>
  );
}
