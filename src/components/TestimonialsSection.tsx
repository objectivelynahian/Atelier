"use client";

import { useEffect, useState } from "react";
import { Quote } from "lucide-react";
import { useStorefront } from "@/context/StorefrontContext";
import { applyStoreName } from "@/lib/utils";
import type { Testimonial } from "@/types/store";

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AT";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return `${first}${last}`.toUpperCase();
}

function TestimonialAvatar({
  name,
  photo,
}: {
  name: string;
  photo: string | null;
}) {
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [photo]);

  if (photo && !failed) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={photo}
        alt={`${name}'s photo`}
        loading="lazy"
        onError={() => setFailed(true)}
        className="h-12 w-12 shrink-0 rounded-full border border-brand-accent/40 object-cover"
      />
    );
  }

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-brand-accent/40 bg-brand-accent/15 font-serif text-base font-medium tracking-wide text-brand-text"
    >
      {initialsFor(name)}
    </span>
  );
}

function TestimonialCard({
  testimonial,
  duplicate = false,
}: {
  testimonial: Testimonial;
  duplicate?: boolean;
}) {
  return (
    <article
      aria-hidden={duplicate || undefined}
      className="relative flex w-[82vw] shrink-0 flex-col overflow-hidden rounded-2xl border border-brand-accent/25 bg-brand-bg p-6 shadow-[0_24px_60px_-40px_rgba(0,0,0,0.55)] transition-colors hover:border-brand-accent/55 sm:w-[calc(50vw_-_20px)] lg:w-[calc(25vw_-_20px)] xl:w-[calc(20vw_-_20px)]"
    >
      <Quote
        aria-hidden="true"
        className="h-7 w-7 text-brand-text/55"
        strokeWidth={1.4}
      />
      <p className="mt-5 flex-1 text-sm leading-relaxed text-brand-text/80">
        {testimonial.comment}
      </p>

      <div className="mt-7 flex items-center gap-3 border-t border-brand-accent/15 pt-5">
        <TestimonialAvatar
          name={testimonial.name}
          photo={testimonial.photo}
        />
        <p className="min-w-0 truncate text-sm font-medium text-brand-text">
          {testimonial.name}
        </p>
      </div>
    </article>
  );
}

export function TestimonialsSection({
  testimonials,
  title = "Testimonials",
  subtitle = "Notes and impressions from our customers.",
}: {
  testimonials: Testimonial[];
  title?: string;
  subtitle?: string;
}) {
  const { settings } = useStorefront();
  const storeName = settings.storeName;
  return (
    <section
      aria-labelledby="testimonials-heading"
      className="relative overflow-hidden border-t border-brand-bg/10 bg-white py-20 text-brand-bg lg:py-24"
    >
      <div className="relative mx-auto max-w-[1400px] px-5 sm:px-8 lg:px-10">
        <p className="flex items-center gap-2.5 text-[11px] font-semibold tracking-[0.22em] text-brand-accent-dark">
          <span className="h-px w-8 bg-brand-accent/70" />
          Words from our clients
        </p>
        <h2
          id="testimonials-heading"
          className="mt-3 font-serif text-4xl font-light text-brand-bg sm:text-5xl"
        >
          {applyStoreName(title, storeName)}
        </h2>
        <p className="mt-2 max-w-xl text-sm leading-relaxed text-brand-bg/65">
          {applyStoreName(subtitle, storeName)}
        </p>
      </div>

      {/* Full-bleed marquee: cards run from the left edge to the right edge. */}
      <div className="testimonial-rail testimonial-scroll mt-10 w-full">
        <div
          className="testimonial-marquee flex w-max"
          style={{
            animationDuration: `${Math.max(32, testimonials.length * 9)}s`,
          }}
        >
          {[0, 1].map((copy) => (
            <div
              key={copy}
              aria-hidden={copy === 1 || undefined}
              className={`flex shrink-0 gap-5 pr-5 ${
                copy === 1 ? "testimonial-marquee-clone" : ""
              }`}
            >
              {testimonials.map((testimonial) => (
                <TestimonialCard
                  key={`${copy}-${testimonial.id}`}
                  testimonial={{
                    ...testimonial,
                    comment: applyStoreName(
                      testimonial.comment,
                      storeName
                    ),
                  }}
                  duplicate={copy === 1}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

    </section>
  );
}
