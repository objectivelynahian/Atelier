"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Plus,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import type {
  Collection,
  Product,
  ProductCategory,
  ProductCollection,
  ProductEdition,
} from "@/types/store";

const ENABLE_AUTO_DECANT_PRICING = false;

interface ProductEditorModalProps {
  product: Product | null; // null = create mode
  collections: Collection[];
  productCollections: ProductCollection[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface VariantDraft {
  size: string;
  price: string;
  costPrice: string;
}

export function ProductEditorModal({
  product,
  collections,
  productCollections,
  onClose,
  onSaved,
}: ProductEditorModalProps) {
  const isEdit = Boolean(product);

  const [name, setName] = useState(product?.name ?? "");
  const [brand, setBrand] = useState(product?.brand ?? "");
  const [material, setMaterial] = useState(
    product?.material ?? ""
  );
  const [tagline, setTagline] = useState(product?.tagline ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [category, setCategory] = useState<ProductCategory | "">(
    product?.category ?? "Signature"
  );
  const [edition, setEdition] = useState<ProductEdition | "">(
    product?.edition ?? "Core"
  );
  const [primaryAttrs, setPrimaryAttrs] = useState(
    product?.attributes?.primary.join(", ") ?? ""
  );
  const [secondaryAttrs, setSecondaryAttrs] = useState(
    product?.attributes?.secondary.join(", ") ?? ""
  );
  const [detailAttrs, setDetailAttrs] = useState(
    product?.attributes?.details.join(", ") ?? ""
  );

  const [inStock, setInStock] = useState(product?.inStock ?? true);
  const [isFeatured, setIsFeatured] = useState(product?.isFeatured ?? false);
  const [isBestSeller, setIsBestSeller] = useState(
    product?.isBestSeller ?? false
  );

  const [selectedCollections, setSelectedCollections] = useState<string[]>(() =>
    product
      ? productCollections
          .filter((pc) => pc.productId === product.id)
          .map((pc) => pc.collectionId)
      : []
  );

  const [images, setImages] = useState<string[]>(
    product?.images?.length ? [...product.images] : []
  );
  const [imageUrlInput, setImageUrlInput] = useState("");
  const [uploading, setUploading] = useState(false);

  const [variants, setVariants] = useState<VariantDraft[]>(() => {
    if (product?.variants?.length) {
      return product.variants.map((variant) => ({
        size: variant.size,
        price: String(variant.price),
        costPrice:
          variant.costPrice !== null && variant.costPrice !== undefined
            ? String(variant.costPrice)
            : "",
      }));
    }
    return ["", "", "", ""].map((size) => ({
      size,
      price: "",
      costPrice: "",
    }));
  });

  const [saving, setSaving] = useState(false);

  // Automatic decant pricing: bottle cost + volume → per-size prices (+20% profit).
  const [autoPricing, setAutoPricing] = useState(false);
  const [bottleCost, setBottleCost] = useState("");
  const [bottleVolume, setBottleVolume] = useState("");

  const applyAutoPricing = (costRaw: string, volumeRaw: string) => {
    const cost = Number(costRaw);
    const volume = Number(volumeRaw);
    if (
      !costRaw.trim() ||
      !volumeRaw.trim() ||
      !Number.isFinite(cost) ||
      !Number.isFinite(volume) ||
      cost <= 0 ||
      volume <= 0
    ) {
      return;
    }

    const costPerMl = cost / volume;
    setVariants((prev) =>
      prev.map((draft) => {
        const sizeValue = Number(draft.size);
        const decantCost = costPerMl * (Number.isFinite(sizeValue) ? sizeValue : 0);
        return {
          ...draft,
          price: String(Math.ceil(decantCost * 1.2)),
          costPrice: String(Math.ceil(decantCost)),
        };
      })
    );
  };

  const toggleAutoPricing = () => {
    const next = !autoPricing;
    setAutoPricing(next);
    if (next) applyAutoPricing(bottleCost, bottleVolume);
  };

  const handleBottleCostChange = (value: string) => {
    setBottleCost(value);
    applyAutoPricing(value, bottleVolume);
  };

  const handleBottleVolumeChange = (value: string) => {
    setBottleVolume(value);
    applyAutoPricing(bottleCost, value);
  };

  const addVariant = () => {
    setVariants((prev) => [
      ...prev,
      { size: "", price: "", costPrice: "" },
    ]);
  };

  const removeVariant = (index: number) => {
    setVariants((prev) =>
      prev.length <= 1 ? prev : prev.filter((_, i) => i !== index)
    );
  };

  const toggleCollection = (cid: string) => {
    setSelectedCollections((prev) =>
      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
    );
  };

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      const fd = new FormData();
      Array.from(files).forEach((f) => fd.append("files", f));
      const res = await fetch("/api/admin/upload", {
        method: "POST",
        body: fd,
      });
      const json = (await res.json()) as {
        uploaded?: { url: string }[];
        error?: string;
      };
      if (!res.ok || !json.uploaded) {
        toast.error(json.error || "Image upload failed.");
        return;
      }
      setImages((prev) => [...prev, ...json.uploaded!.map((u) => u.url)]);
      toast.success(`Uploaded ${json.uploaded.length} image(s)`);
    } finally {
      setUploading(false);
    }
  };

  const handleAddImageUrl = () => {
    const trimmed = imageUrlInput.trim();
    if (!trimmed) return;
    setImages((prev) => [...prev, trimmed]);
    setImageUrlInput("");
  };

  const moveImage = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= images.length) return;
    setImages((prev) => {
      const copy = [...prev];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return copy;
    });
  };

  const setPrimaryImage = (idx: number) => {
    if (idx === 0) return;
    setImages((prev) => {
      const copy = [...prev];
      const [picked] = copy.splice(idx, 1);
      return [picked, ...copy];
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !brand.trim()) {
      toast.error("Product name and brand are required.");
      return;
    }
    if (variants.length === 0) {
      toast.error("Add at least one size.");
      return;
    }
    const seenSizes = new Set<string>();
    for (const v of variants) {
      const sizeName = v.size.trim();
      if (!sizeName) {
        toast.error("Each size needs a name.");
        return;
      }
      if (seenSizes.has(sizeName)) {
        toast.error(`Duplicate size name "${sizeName}".`);
        return;
      }
      seenSizes.add(sizeName);
      if (!v.price || Number(v.price) <= 0) {
        toast.error(`Please enter a valid price for "${sizeName}".`);
        return;
      }
    }

    const parseList = (raw: string) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const hasAttrs =
      primaryAttrs.trim() || secondaryAttrs.trim() || detailAttrs.trim();
    const payload = {
      name: name.trim(),
      brand: brand.trim(),
      material: material.trim() || null,
      tagline: tagline.trim() || null,
      description: description.trim(),
      category: category || null,
      edition: edition || null,
      attributes: hasAttrs
        ? {
            primary: parseList(primaryAttrs),
            secondary: parseList(secondaryAttrs),
            details: parseList(detailAttrs),
          }
        : null,
      inStock,
      isFeatured,
      isBestSeller,
      images,
      collectionIds: selectedCollections,
      variants: variants.map((v) => ({
        size: v.size.trim(),
        price: Number(v.price),
        costPrice: v.costPrice.trim() ? Number(v.costPrice) : null,
      })),
    };

    setSaving(true);
    try {
      const url = isEdit
        ? `/api/admin/products/${product!.id}`
        : "/api/admin/products";
      const res = await fetch(url, {
        method: isEdit ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(json.error || "Failed to save product.");
        return;
      }
      await onSaved();
      toast.success(isEdit ? "Product updated" : "Product added to catalog");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-[#F7F3EB] text-brand-bg shadow-2xl">
        <div className="flex items-center justify-between border-b border-brand-bg/[0.12] bg-white px-6 py-4">
          <h2 className="font-serif text-2xl text-brand-bg">
            {isEdit ? `Edit ${product!.brand} ${product!.name}` : "Add New Product"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-brand-bg/60 hover:bg-brand-bg/[0.08]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Basic Details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Product Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Ceramic Vessel 01"
                className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Brand *</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Atelier Studio"
                className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold">Material / Spec</label>
              <input
                type="text"
                value={material}
                onChange={(e) => setMaterial(e.target.value)}
                placeholder="e.g. Stoneware Ceramic"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Category</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory | "")}
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-xs"
              >
                <option value="">None</option>
                <option value="Essential">Essential</option>
                <option value="Signature">Signature</option>
                <option value="Limited">Limited</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Edition</label>
              <select
                value={edition}
                onChange={(e) => setEdition(e.target.value as ProductEdition | "")}
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-xs"
              >
                <option value="">None</option>
                <option value="Core">Core</option>
                <option value="Seasonal">Seasonal</option>
                <option value="All-Season">All-Season</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold">Short Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Minimalist matte stoneware"
              className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-brand-bg/20 bg-white px-3 py-2 text-xs"
            />
          </div>

          {/* Product Attributes */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold">
                Primary Attributes (comma-separated)
              </label>
              <input
                type="text"
                value={primaryAttrs}
                onChange={(e) => setPrimaryAttrs(e.target.value)}
                placeholder="Stoneware, Matte Glaze"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold">
                Secondary Attributes
              </label>
              <input
                type="text"
                value={secondaryAttrs}
                onChange={(e) => setSecondaryAttrs(e.target.value)}
                placeholder="Hand-finished, Kiln-fired"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold">Details</label>
              <input
                type="text"
                value={detailAttrs}
                onChange={(e) => setDetailAttrs(e.target.value)}
                placeholder="Indoor use, Wipe clean"
                className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-xs"
              />
            </div>
          </div>

          {ENABLE_AUTO_DECANT_PRICING && (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-semibold text-brand-bg">
                  Automatic Decant Pricing
                </p>
                <p className="mt-0.5 text-[11px] text-brand-bg/55">
                  Enter the original bottle cost and volume to fill every size
                  price at +20% profit. You can still override any size
                  manually.
                </p>
              </div>
              <button
                type="button"
                onClick={toggleAutoPricing}
                aria-pressed={autoPricing}
                className={`h-9 shrink-0 rounded-lg px-4 text-xs font-semibold transition ${
                  autoPricing
                    ? "bg-brand-bg text-brand-text shadow-md"
                    : "border border-brand-bg/25 bg-white text-brand-bg hover:border-brand-bg"
                }`}
              >
                Full Bottle
              </button>
            </div>
          )}

          {/* Product Sizes & Pricing */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h3 className="text-xs font-semibold text-brand-bg">
                  Sizes &amp; Pricing
                </h3>
                <p className="mt-0.5 text-[11px] text-brand-bg/55">
                  Add as many sizes as you need. Size names are free-form
                  labels; cost price is admin-only and never sent to the
                  storefront. Sale prices are managed on the Offers page.
                </p>
              </div>
              <button
                type="button"
                onClick={addVariant}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 rounded-lg border border-brand-bg px-3 text-xs font-semibold text-brand-bg transition hover:bg-brand-bg hover:text-brand-text"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Add Size</span>
              </button>
            </div>

            {ENABLE_AUTO_DECANT_PRICING && autoPricing && (
              <div className="mt-3 grid gap-3 rounded-lg border border-brand-accent/40 bg-[#F7F3EB]/60 p-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="bottle-cost"
                    className="block text-[11px] font-semibold text-brand-bg"
                  >
                    Original Bottle Cost (৳)
                  </label>
                  <input
                    id="bottle-cost"
                    type="number"
                    min={0}
                    step="any"
                    value={bottleCost}
                    onChange={(e) => handleBottleCostChange(e.target.value)}
                    placeholder="e.g. 1000"
                    className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bottle-volume"
                    className="block text-[11px] font-semibold text-brand-bg"
                  >
                    Original Bottle Volume (mL)
                  </label>
                  <input
                    id="bottle-volume"
                    type="number"
                    min={0}
                    step="any"
                    value={bottleVolume}
                    onChange={(e) => handleBottleVolumeChange(e.target.value)}
                    placeholder="e.g. 100"
                    className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-xs tabular-nums"
                  />
                </div>
                <p className="text-[10px] text-brand-bg/55 sm:col-span-2">
                  Size price = (bottle cost ÷ bottle volume) × size × 1.20.
                  Admin cost price = (bottle cost ÷ bottle volume) × size. Both
                  are rounded up to the next whole taka.
                </p>
              </div>
            )}

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-brand-bg/10 text-brand-bg/60">
                    <th className="py-2 pr-2">Size Name *</th>
                    <th className="py-2 pr-2">Price (৳) *</th>
                    <th className="py-2 pr-2">Cost Price (৳, Admin)</th>
                    <th className="py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-bg/[0.08]">
                  {variants.map((v, idx) => (
                    <tr key={idx}>
                      <td className="py-2 pr-2">
                        <input
                          type="text"
                          required
                          value={v.size}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, size: e.target.value } : x
                              )
                            )
                          }
                          placeholder={`size${idx + 1}`}
                          className="h-8 w-36 rounded border border-brand-bg/20 px-2 text-xs"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={1}
                          required
                          value={v.price}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((x, i) =>
                                i === idx ? { ...x, price: e.target.value } : x
                              )
                            )
                          }
                          className="h-8 w-24 rounded border border-brand-bg/20 px-2 text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-2 pr-2">
                        <input
                          type="number"
                          min={0}
                          value={v.costPrice}
                          onChange={(e) =>
                            setVariants((prev) =>
                              prev.map((x, i) =>
                                i === idx
                                  ? { ...x, costPrice: e.target.value }
                                  : x
                              )
                            )
                          }
                          className="h-8 w-24 rounded border border-brand-accent/50 bg-[#F7F3EB]/40 px-2 text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-2">
                        <button
                          type="button"
                          disabled={variants.length <= 1}
                          onClick={() => removeVariant(idx)}
                          aria-label={`Delete size ${v.size || idx + 1}`}
                          title="Delete size"
                          className="rounded p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-30"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Collections & Flags */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4">
              <p className="text-xs font-semibold">Collections</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {collections.map((c) => {
                  const active = selectedCollections.includes(c.id);
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => toggleCollection(c.id)}
                      className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                        active
                          ? "bg-brand-bg text-brand-text"
                          : "border border-brand-bg/20 bg-[#F7F3EB]/50 text-brand-bg"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4 space-y-2.5 text-xs">
              <p className="font-semibold">Visibility &amp; Stock</p>
              <label className="flex cursor-pointer items-center justify-between">
                <span>In Stock</span>
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                  className="h-4 w-4 accent-brand-bg"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Featured Product</span>
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-4 w-4 accent-brand-bg"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Best Seller (Manual Flag)</span>
                <input
                  type="checkbox"
                  checked={isBestSeller}
                  onChange={(e) => setIsBestSeller(e.target.checked)}
                  className="h-4 w-4 accent-brand-bg"
                />
              </label>
            </div>
          </div>

          {/* Multi-Image Manager (Device Upload + URL + Reorder + Primary) */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                Product Images (Index #1 is Primary)
              </p>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-brand-bg px-3 py-1.5 text-xs font-semibold text-brand-bg transition hover:bg-brand-bg hover:text-brand-text">
                <ImagePlus className="h-3.5 w-3.5" />
                <span>{uploading ? "Uploading..." : "Upload From Device"}</span>
                <input
                  type="file"
                  accept="image/*"
                  multiple
                  disabled={uploading}
                  onChange={(e) => handleUploadFiles(e.target.files)}
                  className="hidden"
                />
              </label>
            </div>

            <div className="flex gap-2">
              <div className="relative flex-1">
                <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-bg/45" />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste an accessible image URL (https://... or /images/...)"
                  className="h-9 w-full rounded-lg border border-brand-bg/20 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="h-9 rounded-lg border border-brand-bg/25 px-3 text-xs font-semibold text-brand-bg hover:border-brand-bg"
              >
                Add URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="space-y-2 pt-1">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-brand-bg/10 bg-[#F7F3EB]/50 p-2"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={url}
                        alt=""
                        className="h-12 w-10 shrink-0 rounded object-cover"
                      />
                      <div className="min-w-0">
                        {idx === 0 && (
                          <span className="inline-block rounded bg-brand-bg px-1.5 py-0.5 text-[9px] font-semibold text-brand-text">
                            Primary
                          </span>
                        )}
                        <p className="truncate text-[11px] text-brand-bg/70">
                          {url}
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      {idx > 0 && (
                        <button
                          type="button"
                          onClick={() => setPrimaryImage(idx)}
                          title="Set as Primary"
                          className="rounded p-1.5 text-brand-accent-dark hover:bg-white"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        aria-label="Move image up"
                        className="rounded p-1.5 text-brand-bg/70 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        aria-label="Move image down"
                        className="rounded p-1.5 text-brand-bg/70 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setImages((prev) => prev.filter((_, i) => i !== idx))
                        }
                        aria-label="Remove image"
                        className="rounded p-1.5 text-red-700 hover:bg-white"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 border-t border-brand-bg/[0.12] pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-brand-bg/25 px-5 text-xs font-semibold text-brand-bg"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-brand-bg px-6 text-xs font-semibold text-brand-text transition hover:bg-brand-bg disabled:opacity-50"
            >
              {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Product"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
