"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { Testimonial } from "@/types/store";

const MAX_TESTIMONIALS = 12;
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

function initialsFor(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "SZ";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return `${first}${last}`.toUpperCase();
}

export default function AdminTestimonialsPage() {
  const { state, refresh } = useAdmin();

  const [testimonials, setTestimonials] = useState<Testimonial[]>(() =>
    (state!.homepage.testimonials ?? []).map((testimonial) => ({
      ...testimonial,
    }))
  );
  const [sectionEnabled, setSectionEnabled] = useState(
    state!.homepage.sections.testimonials ?? true
  );
  const [saving, setSaving] = useState(false);

  const [uploadingIndex, setUploadingIndex] = useState<number | null>(null);
  const [uploadTarget, setUploadTarget] = useState<number | null>(null);
  const [uploadProgress, setUploadProgress] = useState(0);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const update = (index: number, patch: Partial<Testimonial>) =>
    setTestimonials((prev) =>
      prev.map((testimonial, i) =>
        i === index ? { ...testimonial, ...patch } : testimonial
      )
    );

  const addTestimonial = () =>
    setTestimonials((prev) => [
      ...prev,
      {
        id: `testimonial-${Date.now()}-${Math.random()
          .toString(36)
          .slice(2, 8)}`,
        name: "",
        photo: null,
        comment: "",
        active: true,
      },
    ]);

  const move = (index: number, direction: -1 | 1) =>
    setTestimonials((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });

  const deleteManagedPhoto = async (url: string | null) => {
    if (!url?.startsWith("/api/images/media/testimonials/")) return;
    try {
      const res = await fetch("/api/admin/testimonial-photo/delete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url }),
      });
      if (!res.ok) return;
      const json = (await res.json().catch(() => ({}))) as {
        deleteUrl?: string;
      };
      if (json.deleteUrl) {
        await fetch(json.deleteUrl, { method: "DELETE" }).catch(() => {});
      }
    } catch {
      // Orphaned media is harmless; the new photo is already in use.
    }
  };

  const removePhoto = (index: number) => {
    const previous = testimonials[index]?.photo ?? null;
    update(index, { photo: null });
    void deleteManagedPhoto(previous);
  };

  const handlePhotoFile = async (index: number, file: File) => {
    if (!IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WebP, or AVIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Testimonial photo must be 8 MB or smaller.");
      return;
    }

    setUploadingIndex(index);
    setUploadProgress(0);

    try {
      const presignRes = await fetch("/api/admin/testimonial-photo/presign", {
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
            setUploadProgress(
              Math.round((event.loaded / event.total) * 100)
            );
          }
        };
        xhr.onload = () => {
          if (xhr.status >= 200 && xhr.status < 300) resolve();
          else reject(new Error(`Upload failed (${xhr.status}).`));
        };
        xhr.onerror = () =>
          reject(
            new Error("Upload failed. Check your connection and try again.")
          );
        xhr.send(file);
      });

      const previous = testimonials[index]?.photo ?? null;
      update(index, { photo: presign.publicUrl });
      toast.success("Client photo uploaded. Save to publish it.");
      if (previous && previous !== presign.publicUrl) {
        void deleteManagedPhoto(previous);
      }
    } catch (err) {
      toast.error((err as Error).message || "Photo upload failed.");
    } finally {
      setUploadingIndex(null);
      setUploadProgress(0);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/testimonials", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ testimonials, sectionEnabled }),
      });
      const json = (await res.json().catch(() => ({}))) as {
        testimonials?: Testimonial[];
        sectionEnabled?: boolean;
        error?: string;
      };
      if (!res.ok) {
        toast.error(json.error || "Failed to save testimonials.");
        return;
      }
      if (Array.isArray(json.testimonials)) {
        setTestimonials(json.testimonials);
      }
      if (typeof json.sectionEnabled === "boolean") {
        setSectionEnabled(json.sectionEnabled);
      }
      // The save already returned the canonical values. Refresh the rest of the
      // admin state in the background instead of blocking the save button on
      // reloading every product and order.
      void refresh();
      toast.success(
        sectionEnabled
          ? "Testimonials updated live on the homepage"
          : "Testimonials saved. The homepage section is hidden."
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && uploadTarget !== null) {
            void handlePhotoFile(uploadTarget, file);
          }
        }}
      />

      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Testimonials
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Client cards shown on the homepage under Best Sellers, above the
            footer. Add a display name, an optional photo, and their comment.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Testimonials"}</span>
        </button>
      </div>

      <div className="flex flex-col gap-3 rounded-xl border border-[#072E2B]/12 bg-white p-5 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <p className="text-sm font-semibold text-[#072E2B]">
            Homepage visibility
          </p>
          <p className="mt-0.5 text-xs text-[#072E2B]/60">
            {testimonials.filter((testimonial) => testimonial.active).length} of{" "}
            {testimonials.length} cards are live. Hidden cards stay saved here.
          </p>
        </div>
        <label className="flex cursor-pointer items-center gap-3 text-xs font-semibold text-[#072E2B]">
          <span>Show section on homepage</span>
          <span className="relative inline-flex">
            <input
              type="checkbox"
              checked={sectionEnabled}
              onChange={(e) => setSectionEnabled(e.target.checked)}
              className="peer sr-only"
            />
            <span className="h-6 w-11 rounded-full bg-[#072E2B]/20 transition peer-checked:bg-[var(--brand-bg)]" />
            <span className="absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-white shadow transition peer-checked:translate-x-5" />
          </span>
        </label>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-serif text-2xl text-[#072E2B]">
            Cards ({testimonials.length})
          </h2>
          <p className="mt-0.5 text-xs text-[#072E2B]/60">
            Cards scroll horizontally on the storefront. Use the arrows to set
            their order.
          </p>
        </div>
        <button
          type="button"
          onClick={addTestimonial}
          disabled={testimonials.length >= MAX_TESTIMONIALS}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#072E2B]/20 px-3.5 text-xs font-semibold text-[#072E2B] transition hover:bg-[#072E2B]/5 disabled:opacity-40"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>Add Testimonial</span>
        </button>
      </div>

      <div className="space-y-4">
        {testimonials.map((testimonial, index) => (
          <div
            key={testimonial.id}
            className="rounded-xl border border-[#072E2B]/12 bg-white p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs font-semibold tracking-[0.08em] text-[#8C6D2E]">
                CARD {index + 1}
              </p>
              <div className="flex items-center gap-1.5">
                <label className="mr-2 flex cursor-pointer items-center gap-2 text-[11px] font-semibold text-[#072E2B]">
                  <input
                    type="checkbox"
                    checked={testimonial.active}
                    onChange={(e) =>
                      update(index, { active: e.target.checked })
                    }
                    className="h-4 w-4 accent-[#072E2B]"
                  />
                  <span>Visible</span>
                </label>
                <button
                  type="button"
                  onClick={() => move(index, -1)}
                  disabled={index === 0}
                  aria-label={`Move testimonial ${index + 1} up`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/60 transition hover:border-[#C8A253] hover:text-[#072E2B] disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => move(index, 1)}
                  disabled={index === testimonials.length - 1}
                  aria-label={`Move testimonial ${index + 1} down`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/60 transition hover:border-[#C8A253] hover:text-[#072E2B] disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setTestimonials((prev) =>
                      prev.filter((_, i) => i !== index)
                    )
                  }
                  aria-label={`Remove testimonial ${index + 1}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/60 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>

            <div className="mt-4 grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,2fr)]">
              <div>
                <label className="block text-xs font-semibold">
                  Display Name
                </label>
                <input
                  type="text"
                  value={testimonial.name}
                  onChange={(e) => update(index, { name: e.target.value })}
                  placeholder="e.g. Nusrat Jahan"
                  maxLength={80}
                  className={INPUT_CLASS}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold">
                  Client Comment
                </label>
                <textarea
                  value={testimonial.comment}
                  onChange={(e) => update(index, { comment: e.target.value })}
                  placeholder="What did they say about their Atelier order?"
                  rows={3}
                  maxLength={700}
                  className={TEXTAREA_CLASS}
                />
              </div>
            </div>

            <div className="mt-4 flex flex-wrap items-center gap-4 rounded-lg border border-[#072E2B]/10 bg-[#F7F3EB]/60 p-3.5">
              {testimonial.photo ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={testimonial.photo}
                  src={testimonial.photo}
                  alt={`${testimonial.name || "Client"} photo preview`}
                  className="h-16 w-16 shrink-0 rounded-full border border-[#C8A253]/40 object-cover"
                />
              ) : (
                <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-full border border-[#C8A253]/40 bg-[#C8A253]/15 text-[#8C6D2E]">
                  {testimonial.name ? (
                    <span className="font-serif text-lg">
                      {initialsFor(testimonial.name)}
                    </span>
                  ) : (
                    <UserRound className="h-6 w-6" strokeWidth={1.6} />
                  )}
                </span>
              )}

              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setUploadTarget(index);
                      fileInputRef.current?.click();
                    }}
                    disabled={uploadingIndex !== null}
                    className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-3 text-[11px] font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
                  >
                    {uploadingIndex === index ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {uploadingIndex === index
                        ? `Uploading ${uploadProgress}%`
                        : testimonial.photo
                        ? "Replace photo"
                        : "Upload photo"}
                    </span>
                  </button>
                  {testimonial.photo && (
                    <button
                      type="button"
                      onClick={() => removePhoto(index)}
                      className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#072E2B]/15 px-2.5 text-[11px] font-semibold text-[#072E2B]/70 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>Remove</span>
                    </button>
                  )}
                  <span className="text-[10px] text-[#072E2B]/50">
                    Optional · JPG, PNG, WebP, AVIF · max 8 MB
                  </span>
                </div>
                <p className="mt-1.5 text-[10px] text-[#072E2B]/50">
                  Without a photo, the card shows the client&apos;s initials.
                </p>
                {uploadingIndex === index && (
                  <div className="mt-2 h-1 w-full overflow-hidden rounded-full bg-[#072E2B]/10">
                    <div
                      className="h-full rounded-full bg-[var(--brand-bg)] transition-all"
                      style={{ width: `${uploadProgress}%` }}
                    />
                  </div>
                )}
              </div>
            </div>
          </div>
        ))}

        {testimonials.length === 0 && (
          <div className="rounded-xl border border-dashed border-[#072E2B]/20 bg-white/60 p-10 text-center">
            <p className="font-serif text-2xl text-[#072E2B]">
              No testimonials yet
            </p>
            <p className="mt-1 text-xs text-[#072E2B]/60">
              Add your first client story to show it on the homepage.
            </p>
            <button
              type="button"
              onClick={addTestimonial}
              className="mt-4 inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-4 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>Add Testimonial</span>
            </button>
          </div>
        )}
      </div>
    </form>
  );
}
