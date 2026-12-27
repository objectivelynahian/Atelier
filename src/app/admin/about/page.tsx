"use client";

import { useRef, useState } from "react";
import { Loader2, Plus, Save, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { AboutConfig } from "@/types/store";

const MAX_PILLARS = 6;
const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

const INPUT_CLASS =
  "mt-1.5 min-h-[42px] w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm text-[#072E2B] outline-none transition focus:border-[#8C6D2E] focus:ring-2 focus:ring-[#C8A253]/25";
const TEXTAREA_CLASS =
  "mt-1.5 w-full resize-y rounded-lg border border-[#072E2B]/20 bg-white px-3 py-2.5 text-sm leading-relaxed text-[#072E2B] outline-none transition focus:border-[#8C6D2E] focus:ring-2 focus:ring-[#C8A253]/25";

export default function AdminAboutPage() {
  const { state, refresh } = useAdmin();

  const [about, setAbout] = useState<AboutConfig>({
    ...state!.about,
    pillars: state!.about.pillars.map((pillar) => ({ ...pillar })),
  });
  const [saving, setSaving] = useState(false);

  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);

  const update = (patch: Partial<AboutConfig>) =>
    setAbout((prev) => ({ ...prev, ...patch }));

  const updatePillar = (
    index: number,
    patch: Partial<AboutConfig["pillars"][number]>
  ) =>
    setAbout((prev) => ({
      ...prev,
      pillars: prev.pillars.map((pillar, i) =>
        i === index ? { ...pillar, ...patch } : pillar
      ),
    }));

  const handleImageFile = async (file: File) => {
    if (!IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WebP, or AVIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("About image must be 8 MB or smaller.");
      return;
    }

    setImageUploading(true);
    setImageProgress(0);

    try {
      const presignRes = await fetch("/api/admin/about-image/presign", {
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

      const completeRes = await fetch("/api/admin/about-image/complete", {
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
          const deleteRes = await fetch(completed.deleteUrl, {
            method: "DELETE",
          });
          removedPrevious = deleteRes.ok;
        } catch {
          removedPrevious = false;
        }
      }

      update({ imageSrc: completed.url });
      toast.success(
        removedPrevious
          ? "About image uploaded."
          : "About image uploaded and set live."
      );
      if (completed.deleteUrl && !removedPrevious) {
        toast.warning(
          "The new image is live, but the previous file could not be removed."
        );
      }
    } catch (err) {
      toast.error((err as Error).message || "Image upload failed.");
    } finally {
      setImageUploading(false);
      setImageProgress(0);
      if (imageInputRef.current) imageInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/about", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(about),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Failed to save the about page.");
        return;
      }
      await refresh();
      toast.success("About page updated live on the storefront");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            About Page
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Edit the brand story shown on the public{" "}
            <span className="font-mono">/about</span> page. Changes go live
            immediately after saving.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save About Page"}</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#072E2B]">Hero</h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Eyebrow</label>
            <input
              type="text"
              value={about.heroEyebrow}
              onChange={(e) => update({ heroEyebrow: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Headline</label>
            <input
              type="text"
              value={about.heroHeadline}
              onChange={(e) => update({ heroHeadline: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold">Intro Paragraph</label>
          <textarea
            value={about.heroIntro}
            onChange={(e) => update({ heroIntro: e.target.value })}
            rows={3}
            className={TEXTAREA_CLASS}
          />
        </div>
      </div>

      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#072E2B]">Story</h2>

        <div>
          <label className="block text-xs font-semibold">Headline</label>
          <input
            type="text"
            value={about.storyHeadline}
            onChange={(e) => update({ storyHeadline: e.target.value })}
            className={INPUT_CLASS}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold">Body</label>
          <textarea
            value={about.storyBody}
            onChange={(e) => update({ storyBody: e.target.value })}
            rows={5}
            className={TEXTAREA_CLASS}
          />
        </div>

        <div>
          <label className="block text-xs font-semibold">Story Image</label>
          <div className="mt-1.5 flex items-start gap-4 rounded-lg border border-[#072E2B]/20 bg-white p-3">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              key={about.imageSrc}
              src={about.imageSrc || "/images/collections/exclusive.webp"}
              alt="About story image preview"
              className="h-28 w-24 shrink-0 rounded-md bg-[var(--brand-bg)] object-cover"
            />
            <div className="min-w-0 flex-1 space-y-2">
              <input
                ref={imageInputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) void handleImageFile(file);
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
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
                      : "Upload image"}
                  </span>
                </button>
                <span className="text-[10px] text-[#072E2B]/50">
                  JPG, PNG, WebP, AVIF · max 8 MB
                </span>
              </div>
              <p
                className="truncate font-mono text-[10px] text-[#072E2B]/50"
                title={about.imageSrc}
              >
                {about.imageSrc || "No image set"}
              </p>
              {imageUploading && (
                <div className="h-1 w-full overflow-hidden rounded-full bg-[#072E2B]/10">
                  <div
                    className="h-full rounded-full bg-[var(--brand-bg)] transition-all"
                    style={{ width: `${imageProgress}%` }}
                  />
                </div>
              )}
              <p className="text-[10px] text-[#072E2B]/50">
                Uploading replaces the current image and deletes the previous
                file from S3.
              </p>
            </div>
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-serif text-2xl text-[#072E2B]">
              Story Pillars
            </h2>
            <p className="mt-1 text-xs text-[#072E2B]/60">
              The small highlight cards beneath the story. Shown in order.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              update({
                pillars: [...about.pillars, { title: "", description: "" }],
              })
            }
            disabled={about.pillars.length >= MAX_PILLARS}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#072E2B]/20 px-3.5 text-xs font-semibold text-[#072E2B] transition hover:bg-[#072E2B]/5 disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Pillar</span>
          </button>
        </div>

        <div className="space-y-3">
          {about.pillars.map((pillar, index) => (
            <div
              key={index}
              className="grid gap-3 rounded-lg border border-[#072E2B]/10 bg-[#F7F3EB]/60 p-3.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)_auto]"
            >
              <div>
                <label className="block text-[11px] font-semibold">
                  Pillar {index + 1} Title
                </label>
                <input
                  type="text"
                  value={pillar.title}
                  onChange={(e) =>
                    updatePillar(index, { title: e.target.value })
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold">
                  Description
                </label>
                <input
                  type="text"
                  value={pillar.description}
                  onChange={(e) =>
                    updatePillar(index, { description: e.target.value })
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>
              <div className="flex items-end">
                <button
                  type="button"
                  onClick={() =>
                    update({
                      pillars: about.pillars.filter((_, i) => i !== index),
                    })
                  }
                  disabled={about.pillars.length <= 1}
                  aria-label={`Remove pillar ${index + 1}`}
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/60 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <h2 className="font-serif text-2xl text-[#072E2B]">
          Call to Action
        </h2>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold">Button Text</label>
            <input
              type="text"
              value={about.ctaText}
              onChange={(e) => update({ ctaText: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold">Button Link</label>
            <input
              type="text"
              value={about.ctaLink}
              onChange={(e) => update({ ctaLink: e.target.value })}
              className={INPUT_CLASS}
            />
          </div>
        </div>
      </div>
    </form>
  );
}
