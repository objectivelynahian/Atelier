import type { Metadata } from "next";
import Link from "next/link";
import { ArrowUpRight, ShieldCheck } from "lucide-react";
import { getPoliciesPageData } from "@/lib/db";
import { applyStoreName } from "@/lib/utils";
import {
  POLICY_SECTIONS,
  parsePolicyText,
  type PolicyBlock,
} from "@/lib/policies";

export async function generateMetadata(): Promise<Metadata> {
  const { settings } = await getPoliciesPageData();
  const storeName = settings.storeName?.trim() || "Atelier";
  return {
    title: "Policies",
    description: `${storeName} privacy policy, terms of service, and returns & refunds.`,
  };
}

function PolicyBlocks({
  blocks,
  storeName,
}: {
  blocks: PolicyBlock[];
  storeName: string;
}) {
  if (blocks.length === 0) {
    return (
      <p className="text-sm leading-relaxed text-brand-bg/70">
        This policy is being updated. Please contact the {storeName} support
        team for the latest details.
      </p>
    );
  }

  return (
    <div className="space-y-3.5">
      {blocks.map((block, index) => {
        if (block.type === "heading") {
          return (
            <h3
              key={index}
              className="pt-2 font-serif text-xl text-brand-bg sm:text-[22px]"
            >
              {block.text}
            </h3>
          );
        }

        if (block.type === "list") {
          return (
            <ul
              key={index}
              className="list-disc space-y-2 pl-5 text-sm leading-relaxed text-brand-bg/75 marker:text-brand-text sm:text-[15px]"
            >
              {block.items.map((item, itemIndex) => (
                <li key={itemIndex}>{item}</li>
              ))}
            </ul>
          );
        }

        return (
          <p
            key={index}
            className="text-sm leading-relaxed text-brand-bg/75 sm:text-[15px]"
          >
            {block.text}
          </p>
        );
      })}
    </div>
  );
}

export default async function PoliciesPage() {
  const { policies, settings } = await getPoliciesPageData();
  const storeName = settings.storeName?.trim() || "Atelier";

  return (
    <div className="bg-[#F7F3EB] text-brand-bg">
      <section className="border-b border-brand-accent/20 bg-brand-bg text-brand-text">
        <div className="mx-auto max-w-[1400px] px-5 py-16 sm:px-8 lg:px-10 lg:py-20">
          <p className="flex items-center gap-2 text-xs font-medium tracking-[0.18em] text-brand-text">
            <ShieldCheck className="h-4 w-4" strokeWidth={1.75} />
            Help &amp; Policies
          </p>
          <h1 className="mt-3 max-w-2xl font-serif text-5xl font-light leading-[1.06] sm:text-6xl">
            The Fine Print.
          </h1>
          <p className="mt-5 max-w-xl text-sm leading-relaxed text-brand-text/75 sm:text-base">
            Everything you need to know about shopping with {storeName} — how we
            handle your information, the terms behind each order, and how
            returns and refunds work.
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-[1400px] gap-10 px-5 py-14 sm:px-8 lg:grid-cols-12 lg:gap-14 lg:px-10 lg:py-20">
        <aside className="lg:col-span-4 xl:col-span-3">
          <div className="lg:sticky lg:top-28">
            <p className="text-xs font-semibold tracking-[0.16em] text-brand-accent-dark">
              On This Page
            </p>
            <nav aria-label="Policies sections" className="mt-4 space-y-1.5">
              {POLICY_SECTIONS.map((section) => (
                <a
                  key={section.id}
                  href={`#${section.id}`}
                  className="flex items-center justify-between rounded-lg border border-brand-bg/10 bg-white/70 px-3.5 py-2.5 text-sm text-brand-bg/75 transition hover:border-brand-accent/50 hover:text-brand-bg"
                >
                  <span>{section.title}</span>
                  <ArrowUpRight className="h-3.5 w-3.5 text-brand-accent-dark" />
                </a>
              ))}
            </nav>

            <div className="mt-6 rounded-xl border border-brand-accent/25 bg-brand-bg p-5 text-brand-text">
              <p className="font-serif text-xl">Need a hand?</p>
              <p className="mt-1 text-xs leading-relaxed text-brand-text/65">
                Our concierge can help with an order, a return, or a privacy
                request.
              </p>
              <Link
                href="/contact"
                className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold tracking-[0.08em] text-brand-text transition hover:text-white"
              >
                Contact {storeName}
                <ArrowUpRight className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
        </aside>

        <div className="space-y-14 lg:col-span-8 xl:col-span-9">
          {POLICY_SECTIONS.map((section, index) => (
            <section
              key={section.id}
              id={section.id}
              className="scroll-mt-32 border-b border-brand-bg/10 pb-14 last:border-b-0 last:pb-0"
            >
              <p className="font-serif text-sm italic tracking-[0.18em] text-brand-accent-dark">
                {String(index + 1).padStart(2, "0")}
              </p>
              <h2 className="mt-1 font-serif text-3xl font-light leading-tight text-brand-bg sm:text-4xl">
                {section.title}
              </h2>
              <div className="mt-3 h-px w-16 bg-brand-accent" aria-hidden="true" />
              <div className="mt-6">
                <PolicyBlocks
                  blocks={parsePolicyText(
                    applyStoreName(policies[section.key], storeName)
                  )}
                  storeName={storeName}
                />
              </div>
            </section>
          ))}

          <p className="text-xs leading-relaxed text-brand-bg/50">
            These policies apply to orders placed through {storeName} and our
            official support channels. Last reviewed by the {storeName} team.
          </p>
        </div>
      </div>
    </div>
  );
}
