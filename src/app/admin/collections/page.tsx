"use client";

import { useRef, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  Check,
  Loader2,
  Plus,
  Trash2,
  Upload,
} from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { Collection } from "@/types/store";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
const IMAGE_MIME_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
]);

export default function AdminCollectionsPage() {
  const { state, refresh } = useAdmin();
  const collections = state?.collections ?? [];
  const products = state?.products ?? [];
  const productCollections = state?.productCollections ?? [];

  const [newName, setNewName] = useState("");
  const [newTagline, setNewTagline] = useState("");
  const [creating, setCreating] = useState(false);

  const [selectedColId, setSelectedColId] = useState<string>(
    collections[0]?.id ?? ""
  );
  const activeCol: Collection | undefined =
    collections.find((c) => c.id === selectedColId) ?? collections[0];

  const [editName, setEditName] = useState(activeCol?.name ?? "");
  const [editTagline, setEditTagline] = useState(activeCol?.tagline ?? "");
  const [editDesc, setEditDesc] = useState(activeCol?.description ?? "");
  const [editImage, setEditImage] = useState(activeCol?.image ?? "");
  const [imageUploading, setImageUploading] = useState(false);
  const [imageProgress, setImageProgress] = useState(0);
  const imageInputRef = useRef<HTMLInputElement | null>(null);
  const [assignedIds, setAssignedIds] = useState<string[]>(() =>
    activeCol
      ? productCollections
          .filter((pc) => pc.collectionId === activeCol.id)
          .map((pc) => pc.productId)
      : []
  );
  const [saving, setSaving] = useState(false);

  const selectCollection = (col: Collection) => {
    setSelectedColId(col.id);
    setEditName(col.name);
    setEditTagline(col.tagline);
    setEditDesc(col.description);
    setEditImage(col.image ?? "");
    setAssignedIds(
      productCollections
        .filter((pc) => pc.collectionId === col.id)
        .map((pc) => pc.productId)
    );
  };

  const handleCollectionImageFile = async (file: File) => {
    if (!activeCol) return;
    if (!IMAGE_MIME_TYPES.has(file.type)) {
      toast.error("Choose a JPG, PNG, WebP, or AVIF image.");
      return;
    }
    if (file.size > MAX_IMAGE_BYTES) {
      toast.error("Collection image must be 8 MB or smaller.");
      return;
    }

    setImageUploading(true);
    setImageProgress(0);

    try {
      const presignRes = await fetch("/api/admin/collection-image/presign", {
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

      const completeRes = await fetch("/api/admin/collection-image/complete", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key: presign.key, collectionId: activeCol.id }),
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

      setEditImage(completed.url);
      await refresh();
      toast.success(
        removedPrevious
          ? "Collection image uploaded."
          : "Collection image uploaded and set live."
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

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    setCreating(true);
    try {
      const res = await fetch("/api/admin/collections", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, tagline: newTagline }),
      });
      const json = (await res.json()) as {
        collection?: Collection;
        error?: string;
      };
      if (!res.ok || !json.collection) {
        toast.error(json.error || "Failed to create collection.");
        return;
      }
      setNewName("");
      setNewTagline("");
      await refresh();
      selectCollection(json.collection);
      toast.success(`Created collection "${json.collection.name}"`);
    } finally {
      setCreating(false);
    }
  };

  const handleReorder = async (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= collections.length) return;
    const copy = [...collections];
    [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
    const res = await fetch("/api/admin/collections", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ orderedIds: copy.map((c) => c.id) }),
    });
    if (res.ok) {
      await refresh();
      toast.success("Collection order saved");
    }
  };

  const handleSaveCollection = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCol) return;
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/collections/${activeCol.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName,
          tagline: editTagline,
          description: editDesc,
          image: editImage.trim() || null,
          productIds: assignedIds,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save collection.");
        return;
      }
      await refresh();
      toast.success(`Saved "${editName}" and product assignments`);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (col: Collection) => {
    if (
      !window.confirm(
        `Delete collection "${col.name}"? Products inside it will NOT be deleted.`
      )
    ) {
      return;
    }
    const res = await fetch(`/api/admin/collections/${col.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete collection.");
      return;
    }
    await refresh();
    toast.success(`Deleted "${col.name}"`);
  };

  return (
    <div className="space-y-6">
      <div className="border-b border-brand-bg/[0.12] pb-5">
        <h1 className="font-serif text-3xl font-normal text-brand-bg sm:text-4xl">
          Collections
        </h1>
        <p className="mt-1 text-xs text-brand-bg/65">
          Create, rename, reorder, delete collections, and assign products
          directly. Changes reflect live in the storefront navigation and
          collection pages.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Collection List + Create Form */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
            <h2 className="font-serif text-xl text-brand-bg">
              All Collections ({collections.length})
            </h2>
            <ul className="mt-4 divide-y divide-brand-bg/10">
              {collections.map((col, idx) => {
                const count = productCollections.filter(
                  (pc) => pc.collectionId === col.id
                ).length;
                const active = activeCol?.id === col.id;
                return (
                  <li
                    key={col.id}
                    className={`flex items-center justify-between gap-2 py-3 px-2 rounded-lg transition ${
                      active ? "bg-[#F7F3EB]" : ""
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectCollection(col)}
                      className="flex-1 text-left"
                    >
                      <p className="text-sm font-semibold text-brand-bg">
                        {col.name}
                      </p>
                      <p className="text-[11px] text-brand-bg/55">
                        /collections/{col.slug} · {count} product
                        {count === 1 ? "" : "s"}
                      </p>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorder(idx, -1)}
                        aria-label="Move up"
                        className="rounded p-1 text-brand-bg/65 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === collections.length - 1}
                        onClick={() => handleReorder(idx, 1)}
                        aria-label="Move down"
                        className="rounded p-1 text-brand-bg/65 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(col)}
                        aria-label={`Delete ${col.name}`}
                        className="rounded p-1 text-brand-bg/45 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>

          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-brand-bg/[0.12] bg-white p-5 space-y-3"
          >
            <h3 className="font-serif text-xl text-brand-bg">
              Create New Collection
            </h3>
            <div>
              <label className="block text-xs font-semibold">Name *</label>
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. Exclusive Niche"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Tagline</label>
              <input
                type="text"
                value={newTagline}
                onChange={(e) => setNewTagline(e.target.value)}
                placeholder="e.g. Rare · Extrait · Reserve"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 px-3 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-bg px-4 text-xs font-semibold text-brand-text hover:bg-brand-bg"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? "Creating..." : "Add Collection"}</span>
            </button>
          </form>
        </div>

        {/* Right: Edit Selected Collection + Assign Products */}
        <div className="lg:col-span-7">
          {activeCol ? (
            <form
              onSubmit={handleSaveCollection}
              className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-brand-bg">
                  Edit &ldquo;{activeCol.name}&rdquo;
                </h2>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-bg px-4 text-xs font-semibold text-brand-text hover:bg-brand-bg"
                >
                  <Check className="h-3.5 w-3.5" />
                  <span>{saving ? "Saving..." : "Save Collection"}</span>
                </button>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-semibold">
                    Collection Name
                  </label>
                  <input
                    type="text"
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Tagline</label>
                  <input
                    type="text"
                    value={editTagline}
                    onChange={(e) => setEditTagline(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={(e) => setEditDesc(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-brand-bg/20 px-3 py-2 text-xs"
                />
              </div>

              {/* Product Assignments (PRD §4.4) */}
              <div className="border-t border-brand-bg/10 pt-4">
                <p className="text-xs font-semibold text-brand-bg">
                  Assigned Products ({assignedIds.length} of {products.length})
                </p>
                <div className="mt-3 grid max-h-96 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {products.map((p) => {
                    const checked = assignedIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-xs transition ${
                          checked
                            ? "border-brand-bg bg-brand-bg/5"
                            : "border-brand-bg/[0.12] bg-white hover:border-brand-accent"
                        }`}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setAssignedIds((prev) =>
                              checked
                                ? prev.filter((id) => id !== p.id)
                                : [...prev, p.id]
                            )
                          }
                          className="h-4 w-4 accent-brand-bg"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-brand-bg">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-brand-accent-dark">{p.brand}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Collection Image */}
              <div className="border-t border-brand-bg/10 pt-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p className="text-xs font-semibold text-brand-bg">
                      Collection Image
                    </p>
                    <p className="mt-0.5 text-[11px] text-brand-bg/60">
                      JPG, PNG, WebP, or AVIF. Max 8 MB. Shown on the homepage
                      collections grid and collection header.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {editImage && (
                      <button
                        type="button"
                        disabled={imageUploading}
                        onClick={() => setEditImage("")}
                        className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-brand-bg/20 px-3 text-xs font-semibold text-brand-bg hover:bg-[#F7F3EB] disabled:opacity-50"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Reset to placeholder</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={imageUploading}
                      onClick={() => imageInputRef.current?.click()}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-brand-bg px-4 text-xs font-semibold text-brand-text hover:bg-brand-bg disabled:opacity-50"
                    >
                      {imageUploading ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <Upload className="h-3.5 w-3.5" />
                      )}
                      <span>
                        {imageUploading
                          ? `Uploading ${imageProgress}%`
                          : editImage
                            ? "Replace Image"
                            : "Upload Image"}
                      </span>
                    </button>
                  </div>
                </div>
                <input
                  ref={imageInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleCollectionImageFile(file);
                  }}
                />
                <div className="mt-3 flex flex-wrap items-start gap-4">
                  <div className="h-28 w-24 overflow-hidden rounded-xl border border-brand-bg/10 bg-[#EAE2D2]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={editImage || "/images/product-placeholder.svg"}
                      alt={`${activeCol.name} collection image`}
                      className="h-full w-full object-cover"
                    />
                  </div>
                  <p className="max-w-md text-[11px] leading-relaxed text-brand-bg/60">
                    Upload sets the image live immediately. Resetting to the
                    placeholder removes the custom image when you save.
                  </p>
                </div>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-8 text-center text-sm text-brand-bg/60">
              Select a collection on the left to edit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
