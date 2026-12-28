"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowRight } from "lucide-react";
import { useStorefront } from "@/context/StorefrontContext";
import { applyStoreName } from "@/lib/utils";

gsap.registerPlugin(ScrollTrigger);

export function HeroSequence() {
  const { homepage, settings } = useStorefront();
  const storeName = settings.storeName?.trim() || "Atelier";
  const hero = homepage.hero;
  const slides =
    hero.slides.length > 0
      ? hero.slides
      : [
          {
            headline: "Thoughtfully Crafted",
            accent: "Everyday Goods.",
            subtext:
              "Curated studio essentials designed for modern living.",
          },
        ];

  const sectionRef = useRef<HTMLElement | null>(null);
  const videoWrapRef = useRef<HTMLDivElement | null>(null);
  const copyWrapRef = useRef<HTMLDivElement | null>(null);
  const copyTextRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const hasMountedRef = useRef(false);

  const [activeBeat, setActiveBeat] = useState<number>(0);
  const [displayedBeat, setDisplayedBeat] = useState<number>(0);
  const [videoFailed, setVideoFailed] = useState<boolean>(false);

  const showVideo = hero.mediaType === "video" && !videoFailed && Boolean(hero.videoSrc);
  const quote = applyStoreName(
    hero.quote?.trim() || "Good design is as little design as possible.",
    storeName
  );

  useEffect(() => {
    const video = videoRef.current;
    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (video && showVideo) {
      // The hero film plays continuously; there are no playback controls.
      video.muted = true;
      video.play().catch(() => {});
    }

    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      if (copyWrapRef.current) {
        gsap.fromTo(
          copyWrapRef.current.children,
          { y: 20, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.85,
            stagger: 0.1,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }

      if (videoWrapRef.current && sectionRef.current) {
        gsap.to(videoWrapRef.current, {
          yPercent: 7,
          ease: "none",
          scrollTrigger: {
            trigger: sectionRef.current,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });
      }
    }, sectionRef);

    return () => ctx.revert();
  }, [showVideo]);

  // Fade the copy out before swapping to the next beat's headline.
  useEffect(() => {
    const el = copyTextRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    if (displayedBeat === activeBeat) {
      // Beat caught up mid-fade (e.g. the video was seeked back) — settle visible.
      if (prefersReduced) {
        gsap.set(el, { opacity: 1, y: 0 });
      } else if (parseFloat(el.style.opacity || "1") < 1) {
        gsap.killTweensOf(el);
        const restore = gsap.to(el, {
          opacity: 1,
          y: 0,
          duration: 0.3,
          ease: "power2.out",
        });
        return () => {
          restore.kill();
        };
      }
      return;
    }

    if (prefersReduced) {
      gsap.killTweensOf(el);
      setDisplayedBeat(activeBeat);
      return;
    }

    gsap.killTweensOf(el);
    const tween = gsap.to(el, {
      opacity: 0,
      y: -10,
      duration: 0.32,
      ease: "power2.in",
      onComplete: () => setDisplayedBeat(activeBeat),
    });

    return () => {
      tween.kill();
    };
  }, [activeBeat, displayedBeat]);

  // Fade the new copy back in once the swap has happened.
  useEffect(() => {
    const el = copyTextRef.current;
    if (!el) return;

    if (!hasMountedRef.current) {
      hasMountedRef.current = true;
      return;
    }

    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      gsap.killTweensOf(el);
      gsap.set(el, { opacity: 1, y: 0 });
      return;
    }

    gsap.killTweensOf(el);
    const tween = gsap.fromTo(
      el,
      { opacity: 0, y: 12 },
      { opacity: 1, y: 0, duration: 0.55, ease: "power2.out" }
    );

    return () => {
      tween.kill();
    };
  }, [displayedBeat]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || slides.length <= 1) return;
    const t = video.currentTime;
    const nextBeat = Math.min(
      slides.length - 1,
      t < 2.35 ? 0 : t < 4.55 ? 1 : 2
    );
    setActiveBeat((prev) => (prev === nextBeat ? prev : nextBeat));
  };

  const currentSlide = slides[displayedBeat] ?? slides[0];

  return (
    <section
      id="hero"
      ref={sectionRef}
      aria-label={`${storeName} Hero`}
      className="relative flex min-h-[calc(100svh-6.25rem)] w-full flex-col justify-between overflow-hidden bg-brand-bg lg:min-h-[calc(100svh-4rem)]"
    >
      {/* === HERO MEDIA STAGE (Video + Graceful Image Fallback) === */}
      <div
        ref={videoWrapRef}
        className="relative aspect-video w-full shrink-0 overflow-hidden bg-brand-bg sm:h-[52svh] sm:aspect-auto lg:absolute lg:inset-0 lg:h-full"
      >
        {showVideo ? (
          <video
            ref={videoRef}
            src={hero.videoSrc}
            poster={hero.imageSrc}
            autoPlay
            muted
            loop
            playsInline
            preload="auto"
            onError={() => setVideoFailed(true)}
            onTimeUpdate={handleTimeUpdate}
            aria-label={`${storeName} hero media`}
            className="h-full w-full object-cover object-center lg:object-[63%_center]"
          />
        ) : (
          /* eslint-disable-next-line @next/next/no-img-element */
          <img
            src={hero.imageSrc}
            alt={`${storeName} hero media`}
            fetchPriority="high"
            className="h-full w-full object-cover object-center lg:object-[63%_center]"
          />
        )}

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 hidden lg:block"
          style={{
            background:
              "linear-gradient(90deg, rgb(var(--brand-bg-rgb) / 0.92) 0%, rgb(var(--brand-bg-rgb) / 0.62) 34%, rgb(var(--brand-bg-rgb) / 0.14) 58%, rgb(var(--brand-bg-rgb) / 0.02) 100%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-28 bg-gradient-to-t from-brand-bg via-brand-bg/55 to-transparent"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-16 bg-gradient-to-b from-brand-bg/70 to-transparent"
        />
      </div>

      {/* === EDITORIAL FOREGROUND === */}
      <div className="relative z-10 mx-auto flex w-full max-w-[1400px] flex-1 flex-col justify-between px-5 pb-7 pt-6 sm:px-8 lg:px-10 lg:py-16">
        <div ref={copyWrapRef} className="my-auto max-w-xl">
          <p className="mb-3 text-xs font-medium tracking-[0.18em] text-brand-text">
            Thoughtfully Crafted Everyday Goods
          </p>

          <div ref={copyTextRef}>
            <h1 className="font-serif text-[46px] font-light leading-[1.02] tracking-[-0.015em] text-brand-text sm:text-[62px] lg:text-[78px]">
              {applyStoreName(currentSlide.headline, storeName)}
              <br />
              <span className="font-normal italic text-brand-text">
                {applyStoreName(currentSlide.accent, storeName)}
              </span>
            </h1>

            <p className="mt-5 max-w-md text-sm leading-relaxed text-brand-text/80 sm:text-[15px]">
              {applyStoreName(currentSlide.subtext, storeName)}
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3.5">
            <Link
              href={hero.ctaLink || "/shop"}
              className="gold-shimmer-btn inline-flex h-12 items-center justify-center gap-2.5 rounded-full bg-brand-accent px-7 text-xs font-semibold tracking-[0.16em] text-brand-bg shadow-[0_12px_32px_rgb(var(--brand-accent-rgb)/0.28)] transition hover:bg-brand-accent/90"
            >
              <span>{hero.ctaText || "Shop Now"}</span>
              <ArrowRight className="h-4 w-4" strokeWidth={2} />
            </Link>
          </div>
        </div>

        {/* === HERO QUOTE === */}
        <div className="mt-8 flex items-center justify-end border-t border-brand-accent/20 pt-4">
          <p className="max-w-full text-balance text-right font-serif text-sm italic tracking-[0.04em] text-brand-text/90 sm:max-w-[70%] sm:text-[15px]">
            &ldquo;{quote}&rdquo;
          </p>
        </div>
      </div>
    </section>
  );
}
