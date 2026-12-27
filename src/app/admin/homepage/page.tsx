"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import { Check, Loader2, Save, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { HeroMediaType, HeroSlide, HomepageSectionKey } from "@/types/store";

const VIDEO_ACCEPT = "video/mp4,video/webm,video/quicktime,video/x-m4v";
const VIDEO_MIME_TYPES = new Set([
  "video/mp4",
  "video/webm",
  "video/quicktime",
  "video/x-m4v",
]);
const MAX_VIDEO_BYTES = 50 * 1024 * 1024;

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,image/avif";
const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;

export default function AdminHomepagePage() {
  const { state, refresh } = useAdmin();
  const initial = state!.homepage;
  const products = state!.products;
  const bestSellerMode = state!.settings.bestSellerMode;

  const [mediaType, setMediaType] = useState<HeroMediaType>(
    initial.hero.mediaType
  );
  const [logoSrc, setLogoSrc] = useState(
    initial.logoSrc || "/images/atelier-logo.png"
  );
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const [videoSrc, setVideoSrc] = useState(initial.hero.videoSrc);
  const [imageSrc, setImageSrc] = useState(initial.hero.imageSrc);
  const [quote, setQuote] = useState(initial.hero.quote ?? "");
  const [ctaText, setCtaText] = useState(initial.hero.ctaText);
  const [ctaLink, setCtaLink] = useState(initial.hero.ctaLink);
  const [slides, setSlides] = useState<HeroSlide[]>(initial.hero.slides);

  const [sections, setSections] = useState(initial.sections);
  const [sectionMeta, setSectionMeta] = useState<
    Record<HomepageSectionKey, { title: string; subtitle: string }>
  >({
    collections: {
      title: initial.sectionMeta?.collections?.title ?? "Collections",
      subtitle:
        initial.sectionMeta?.collections?.subtitle ??
        "Curated fragrance wardrobes tailored for Bangladesh's climate and every occasion.",
    },
    featured: {
      title: initial.sectionMeta?.featured?.title ?? "Featured Picks",
      subtitle:
        initial.sectionMeta?.featured?.subtitle ??
        "Hand-picked signature scents curated by Atelier.",
    },
    newArrivals: {
      title: initial.sectionMeta?.newArrivals?.title ?? "New Arrivals",
      subtitle:
        initial.sectionMeta?.newArrivals?.subtitle ??
        "Freshly arrived designer and niche flacons ready to decant.",
    },
    bestSellers: {
      title: initial.sectionMeta?.bestSellers?.title ?? "Best Sellers",
      subtitle:
        initial.sectionMeta?.bestSellers?.subtitle ??
        "Bangladesh's most-requested luxury fragrance decants.",
    },
    testimonials: {
      title: initial.sectionMeta?.testimonials?.title ?? "Testimonials",
      subtitle:
        initial.sectionMeta?.testimonials?.subtitle ??
        "Authentic impressions from fragrance lovers across Bangladesh.",
    },
  });
  const [featuredIds, setFeaturedIds] = useState<string[]>(
    initial.featuredProductIds
  );
  const [manualBestIds, setManualBestIds] = useState<string[]>(
    initial.manualBestSellerIds
  );
  const [saving, setSaving] = useState(false);
  const videoInputRef = useRef<HTMLInputElement | null>(null);
  const [videoUploading, setVideoUploading] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);

  const toggleId = (
    id: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>
  ) => {
    setter((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleVideoFile = async (file: File) => {
    if (!VIDEO_MIME_TYPES.has(file.type)) {
      toast.error("Choose an MP4, WebM, MOV, or M4V video.");
      return;
    }
    if (file.size > MAX_VIDEO_BYTES) {
      toast.error("Video must be 50 MB or smaller.");
      return;
    }

    setVideoUploading(true);
    setVideoProgress(0);

    try {
      const presignRes = await fetch("/api/admin/hero-video/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const presign = await presignRes.json().catch(() => ({}));
      if (!presignRes.ok) {
        throw new Error(presign.error || "Could not start the upload.");
      }

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presign.uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setVideoProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed (${xhr.status}).`));
        };
        xhr.onerror = () =>
          reject(new Error("Upload failed. Check your connection and try again."));
        xhr.send(file);
      });

      const completeRes = await fetch("/api/admin/hero-video/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: presign.key }),
      });
      const completed = await completeRes.json().catch(() => ({}));
      if (!completeRes.ok) {
        throw new Error(completed.error || "Could not save the uploaded video.");
      }

      let removedPrevious = Boolean(completed.deletedOld);
      if (completed.deleteUrl) {
        try {
          const deleteRes = await fetch(completed.deleteUrl, { method: "DELETE" });
          removedPrevious = deleteRes.ok;
        } catch {
          removedPrevious = false;
        }
      }

      setVideoSrc(completed.url);
      setMediaType("video");
      toast.success(
        removedPrevious
          ? "Hero video uploaded."
          : "Hero video uploaded and set live."
      );
      if (completed.deleteUrl && !removedPrevious) {
        toast.warning(
          "The new video is live, but the previous file could not be removed."
        );
      }
    } catch (err) {
      toast.error((err as Error).message || "Video upload failed.");
    } finally {
      setVideoUploading(false);
      setVideoProgress(0);
      if (videoInputRef.current) videoInputRef.current.value = "";
    }
  };

  const handleImageFile = async (file: File) => {
    if (!IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WebP, or AVIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Poster image must be 8 MB or smaller.");
      return;
    }

    setImageUploading(true);
    setImageProgress(0);

    try {
      const presignRes = await fetch("/api/admin/hero-poster/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const presign = await presignRes.json().catch(() => ({}));
      if (!presignRes.ok) {
        throw new Error(presign.error || "Could not start the upload.");
      }

      await new Promise<void>((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open("PUT", presign.uploadUrl);
        xhr.setRequestHeader("Content-Type", file.type);
        xhr.upload.onprogress = (event) => {
          if (event.lengthComputable) {
            setImageProgress(Math.round((event.loaded / event.total) * 100));
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed (${xhr.status}).`));
        };
        xhr.onerror = () =>
          reject(new Error("Upload failed. Check your connection and try again."));
        xhr.send(file);
      });

      const completeRes = await fetch("/api/admin/hero-poster/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: presign.key }),
      });
      const completed = await completeRes.json().catch(() => ({}));
      if (!completeRes.ok) {
        throw new Error(completed.error || "Could not save the uploaded image.");
      }

      let removedPrevious = Boolean(completed.deletedOld);
      if (completed.deleteUrl) {
        try {
          const deleteRes = await fetch(completed.deleteUrl, { method: "DELETE" });
          removedPrevious = deleteRes.ok;
        } catch {
          removedPrevious = false;
        }
      }

      setImageSrc(completed.url);
      toast.success(
        removedPrevious
          ? "Poster uploaded."
          : "Poster uploaded and set live."
      );
      if (completed.deleteUrl && !removedPrevious) {
        toast.warning(
          "The new poster is live, but the previous file could not be removed."
        );
      }
    } catch (err) {
      toast.error((err as Error).message || "Poster upload failed.");
    } finally {
      setImageUploading(false);
      setImageProgress(0);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const handleLogoFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    const allowed = new Set([
      "image/png",
      "image/jpeg",
      "image/webp",
      "image/avif",
      "image/svg+xml",
    ]);
    if (!allowed.has(file.type)) {
      toast.error("Please select a PNG, JPG, WebP, AVIF, or SVG image.");
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error("Logo image must be 5 MB or smaller.");
      return;
    }

    setUploadingLogo(true);
    try {
      const presignRes = await fetch("/api/admin/logo/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: file.name,
          contentType: file.type,
          size: file.size,
        }),
      });
      const presignData = (await presignRes.json()) as {
        key?: string;
        uploadUrl?: string;
        error?: string;
      };
      if (!presignRes.ok || !presignData.key || !presignData.uploadUrl) {
        toast.error(presignData.error || "Could not start logo upload.");
        return;
      }

      const uploadRes = await fetch(presignData.uploadUrl, {
        method: "PUT",
        headers: { "Content-Type": file.type },
        body: file,
      });
      if (!uploadRes.ok) {
        toast.error("Direct upload to storage failed.");
        return;
      }

      const completeRes = await fetch("/api/admin/logo/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: presignData.key }),
      });
      const completeData = (await completeRes.json()) as {
        url?: string;
        deleteUrl?: string;
        error?: string;
      };
      if (!completeRes.ok || !completeData.url) {
        toast.error(completeData.error || "Failed to finalize logo upload.");
        return;
      }

      if (completeData.deleteUrl) {
        fetch(completeData.deleteUrl, { method: "DELETE" }).catch(() => {});
      }

      setLogoSrc(completeData.url);
      await refresh();
      toast.success("Brand logo updated across header, footer, and admin.");
    } catch {
      toast.error("Network error while uploading logo.");
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/homepage", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          logoSrc,
          hero: {
            mediaType,
            videoSrc,
            imageSrc,
            quote,
            ctaText,
            ctaLink,
            slides,
          },
          sections,
          sectionMeta,
          featuredProductIds: featuredIds,
          manualBestSellerIds: manualBestIds,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save homepage settings.");
        return;
      }
      await refresh();
      toast.success("Homepage updated live on storefront");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Homepage Control
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Edit hero copy, video/image media, editorial quote, call-to-action,
            section visibility, featured picks, and manual best sellers.
            Testimonial cards are managed from Admin → Testimonials.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Homepage"}</span>
        </button>
      </div>

      {/* 0. Brand Logo */}
      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl text-[#072E2B]">Brand Logo</h2>
            <p className="mt-0.5 text-xs text-[#072E2B]/65">
              Displayed in the header, footer, admin sidebar, and login screen • Transparent PNG Logo
            </p>
            <p className="mt-1 font-mono text-[11px] text-[#072E2B]/50">
              {logoSrc.startsWith("/api/images/")
                ? logoSrc.slice("/api/images/".length)
                : logoSrc}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <input
              ref={logoInputRef}
              type="file"
              accept="image/png,image/jpeg,image/webp,image/avif,image/svg+xml"
              onChange={handleLogoFile}
              className="hidden"
            />
            <button
              type="button"
              disabled={uploadingLogo}
              onClick={() => logoInputRef.current?.click()}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-[#072E2B]/20 bg-white px-4 text-xs font-semibold text-[#072E2B] transition hover:bg-[#072E2B]/5 disabled:opacity-50"
            >
              {uploadingLogo ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>{uploadingLogo ? "Uploading..." : "Upload Logo"}</span>
            </button>
          </div>
        </div>
        <div className="flex items-center justify-center rounded-lg bg-[var(--brand-bg)] p-6">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={logoSrc}
            alt="Current brand logo"
            className="h-16 w-auto object-contain"
          />
        </div>
      </div>

      {/* 1. Hero Configuration */}
      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-5">
        <h2 className="font-serif text-2xl text-[#072E2B]">Hero Section</h2>

        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="block text-xs font-semibold">Hero Media</label>
            <select
              value={mediaType}
              onChange={(e) => setMediaType(e.target.value as HeroMediaType)}
              className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm"
            >
              <option value="video">Looping Video (Default)</option>
              <option value="image">Static Fallback Image</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold">CTA Button Text</label>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 px-3 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">CTA Button Link</label>
            <input
              type="text"
              value={ctaLink}
              onChange={(e) => setCtaLink(e.target.value)}
              className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 px-3 text-sm"
            />
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Hero Video</label>
            <div className="mt-1 space-y-2 rounded-lg border border-[#072E2B]/20 bg-white p-3">
              <div className="flex items-start gap-3">
                <video
                  key={videoSrc}
                  src={videoSrc || undefined}
                  className="h-16 w-28 shrink-0 rounded-md bg-[var(--brand-bg)] object-cover"
                  muted
                  loop
                  playsInline
                  preload="metadata"
                />
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept={VIDEO_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleVideoFile(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => videoInputRef.current?.click()}
                      disabled={videoUploading}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-3 text-[11px] font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
                    >
                      {videoUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {videoUploading
                          ? `Uploading ${videoProgress}%`
                          : "Upload video"}
                      </span>
                    </button>
                    <span className="text-[10px] text-[#072E2B]/50">
                      MP4, WebM, MOV, M4V · max 50 MB
                    </span>
                  </div>
                  <p
                    className="truncate font-mono text-[10px] text-[#072E2B]/50"
                    title={videoSrc}
                  >
                    {videoSrc || "No video set"}
                  </p>
                  {videoUploading && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#072E2B]/10">
                      <div
                        className="h-full rounded-full bg-[var(--brand-bg)] transition-all"
                        style={{ width: `${videoProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-1 text-[10px] text-[#072E2B]/50">
              Uploading replaces the current video and deletes the previous file
              from S3.
            </p>
          </div>
          <div>
            <label className="block text-xs font-semibold">
              Poster / Fallback Image
            </label>
            <div className="mt-1 space-y-2 rounded-lg border border-[#072E2B]/20 bg-white p-3">
              <div className="flex items-start gap-3">
                {imageSrc ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    key={imageSrc}
                    src={imageSrc}
                    alt="Hero poster preview"
                    className="h-16 w-28 shrink-0 rounded-md bg-[var(--brand-bg)] object-cover"
                  />
                ) : (
                  <div className="flex h-16 w-28 shrink-0 items-center justify-center rounded-md bg-[var(--brand-bg)] text-[10px] text-white/50">
                    No poster
                  </div>
                )}
                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={imageInputRef}
                      type="file"
                      accept={IMAGE_ACCEPT}
                      className="hidden"
                      onChange={(e) => {
                        const file = e.target.files?.[0];
                        if (file) void handleImageFile(file);
                      }}
                    />
                    <button
                      type="button"
                      onClick={() => imageInputRef.current?.click()}
                      disabled={imageUploading}
                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-3 text-[11px] font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
                    >
                      {imageUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {imageUploading
                          ? `Uploading ${imageProgress}%`
                          : "Upload poster"}
                      </span>
                    </button>
                    <span className="text-[10px] text-[#072E2B]/50">
                      JPG, PNG, WebP, AVIF · max 8 MB
                    </span>
                  </div>
                  <p
                    className="truncate font-mono text-[10px] text-[#072E2B]/50"
                    title={imageSrc}
                  >
                    {imageSrc || "No poster set"}
                  </p>
                  {imageUploading && (
                    <div className="h-1 w-full overflow-hidden rounded-full bg-[#072E2B]/10">
                      <div
                        className="h-full rounded-full bg-[var(--brand-bg)] transition-all"
                        style={{ width: `${imageProgress}%` }}
                      />
                    </div>
                  )}
                </div>
              </div>
            </div>
            <p className="mt-1 text-[10px] text-[#072E2B]/50">
              Uploading replaces the current poster and deletes the previous
              image from S3.
            </p>
          </div>
        </div>

        {/* Hero Headline Slides */}
        <div className="space-y-3 border-t border-[#072E2B]/10 pt-4">
          <p className="text-xs font-semibold">
            Hero Headlines &amp; Subtexts (Synced with Hero Video)
          </p>
          {slides.map((slide, idx) => (
            <div
              key={idx}
              className="grid gap-3 rounded-lg border border-[#072E2B]/10 bg-[#F7F3EB]/60 p-3.5 sm:grid-cols-3"
            >
              <div>
                <label className="block text-[11px] font-semibold">
                  Beat {idx + 1} Headline
                </label>
                <input
                  type="text"
                  value={slide.headline}
                  onChange={(e) =>
                    setSlides((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, headline: e.target.value } : s
                      )
                    )
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">
                  Gold Accent Word
                </label>
                <input
                  type="text"
                  value={slide.accent}
                  onChange={(e) =>
                    setSlides((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, accent: e.target.value } : s
                      )
                    )
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">Subtext</label>
                <input
                  type="text"
                  value={slide.subtext}
                  onChange={(e) =>
                    setSlides((prev) =>
                      prev.map((s, i) =>
                        i === idx ? { ...s, subtext: e.target.value } : s
                      )
                    )
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>
            </div>
          ))}

          <div className="border-t border-[#072E2B]/10 pt-3">
            <label className="block text-xs font-semibold">Hero Quote</label>
            <input
              type="text"
              value={quote}
              onChange={(e) => setQuote(e.target.value)}
              placeholder="Perfume is the art that makes memory speak."
              className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm"
            />
            <p className="mt-1 text-[10px] text-[#072E2B]/50">
              Shown at the bottom of the hero film. Quotation marks are added
              automatically. Leave blank to show the default quote.
            </p>
          </div>
        </div>
      </div>

      {/* 2. Section Show/Hide & Custom Titles */}
      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6">
        <h2 className="font-serif text-2xl text-[#072E2B]">
          Homepage Sections
        </h2>
        <p className="mt-0.5 text-xs text-[#072E2B]/60">
          Toggle visibility and rename the heading or subtitle of each section.
        </p>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {(
            [
              { key: "collections", label: "Collections Showcase" },
              { key: "featured", label: "Featured Picks" },
              { key: "newArrivals", label: "New Arrivals" },
              { key: "bestSellers", label: "Best Sellers" },
              { key: "testimonials", label: "Testimonials" },
            ] as { key: HomepageSectionKey; label: string }[]
          ).map((item) => (
            <div
              key={item.key}
              className="space-y-2.5 rounded-lg border border-[#072E2B]/15 bg-[#F7F3EB]/40 p-4"
            >
              <label className="flex cursor-pointer items-center justify-between text-xs font-semibold">
                <span>{item.label}</span>
                <input
                  type="checkbox"
                  checked={sections[item.key]}
                  onChange={(e) =>
                    setSections((prev) => ({
                      ...prev,
                      [item.key]: e.target.checked,
                    }))
                  }
                  className="h-4 w-4 accent-[#072E2B]"
                />
              </label>
              <input
                type="text"
                value={sectionMeta[item.key].title}
                onChange={(e) =>
                  setSectionMeta((prev) => ({
                    ...prev,
                    [item.key]: { ...prev[item.key], title: e.target.value },
                  }))
                }
                placeholder="Section title"
                className="h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              />
              <input
                type="text"
                value={sectionMeta[item.key].subtitle}
                onChange={(e) =>
                  setSectionMeta((prev) => ({
                    ...prev,
                    [item.key]: { ...prev[item.key], subtitle: e.target.value },
                  }))
                }
                placeholder="Section subtitle"
                className="h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              />
            </div>
          ))}
        </div>
      </div>

      {/* 3. Featured Picks & Manual Best Sellers */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6">
          <h2 className="font-serif text-2xl text-[#072E2B]">
            Featured Picks ({featuredIds.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#072E2B]/60">
            Hand-picked perfumes featured on the homepage.
          </p>
          <div className="mt-4 grid max-h-80 gap-2 overflow-y-auto pr-1">
            {products.map((p) => {
              const selected = featuredIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleId(p.id, setFeaturedIds)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                    selected
                      ? "border-[#072E2B] bg-[#072E2B]/6"
                      : "border-[#072E2B]/12 hover:border-[#C8A253]"
                  }`}
                >
                  <span>
                    <strong className="text-[#072E2B]">{p.name}</strong>{" "}
                    <span className="text-[#8C6D2E]">· {p.brand}</span>
                  </span>
                  {selected && <Check className="h-4 w-4 text-[#072E2B]" />}
                </button>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="font-serif text-2xl text-[#072E2B]">
                Manual Best Sellers ({manualBestIds.length})
              </h2>
              <p className="mt-0.5 text-xs text-[#072E2B]/60">
                Active mode:{" "}
                <strong className="text-[#072E2B]">
                  {bestSellerMode === "auto"
                    ? "Automatic (from Delivered orders)"
                    : "Manual (picked below)"}
                </strong>
                .{" "}
                <Link
                  href="/admin/settings"
                  className="font-semibold text-[#8C6D2E] underline"
                >
                  Switch in Settings
                </Link>
              </p>
            </div>
          </div>

          <div className="mt-4 grid max-h-80 gap-2 overflow-y-auto pr-1">
            {products.map((p) => {
              const selected = manualBestIds.includes(p.id);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => toggleId(p.id, setManualBestIds)}
                  className={`flex items-center justify-between rounded-lg border px-3 py-2 text-left text-xs transition ${
                    selected
                      ? "border-[#072E2B] bg-[#072E2B]/6"
                      : "border-[#072E2B]/12 hover:border-[#C8A253]"
                  }`}
                >
                  <span>
                    <strong className="text-[#072E2B]">{p.name}</strong>{" "}
                    <span className="text-[#8C6D2E]">· {p.brand}</span>
                  </span>
                  {selected && <Check className="h-4 w-4 text-[#072E2B]" />}
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </form>
  );
}
