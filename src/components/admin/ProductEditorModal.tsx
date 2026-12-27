"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  ImagePlus,
  Link2,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import {
  DECANT_SIZES,
  type Collection,
  type DecantSize,
  type Gender,
  type Product,
  type ProductCollection,
  type Season,
} from "@/types/store";

interface ProductEditorModalProps {
  product: Product | null; // null = create mode
  collections: Collection[];
  productCollections: ProductCollection[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

interface VariantDraft {
  size: DecantSize;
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
  const [concentration, setConcentration] = useState(
    product?.concentration ?? "Eau de Parfum"
  );
  const [tagline, setTagline] = useState(product?.tagline ?? "");
  const [description, setDescription] = useState(product?.description ?? "");
  const [gender, setGender] = useState<Gender | "">(product?.gender ?? "Unisex");
  const [season, setSeason] = useState<Season | "">(
    product?.season ?? "All-Season"
  );
  const [topNotes, setTopNotes] = useState(
    product?.notes?.top.join(", ") ?? ""
  );
  const [heartNotes, setHeartNotes] = useState(
    product?.notes?.heart.join(", ") ?? ""
  );
  const [baseNotes, setBaseNotes] = useState(
    product?.notes?.base.join(", ") ?? ""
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

  const [variants, setVariants] = useState<VariantDraft[]>(() =>
    DECANT_SIZES.map((size) => {
      const found = product?.variants.find((v) => v.size === size);
      return {
        size,
        price: found ? String(found.price) : "",
        costPrice:
          found?.costPrice !== null && found?.costPrice !== undefined
            ? String(found.costPrice)
            : "",
      };
    })
  );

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
        const decantCost = costPerMl * draft.size;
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
      toast.error("Perfume name and brand are required.");
      return;
    }
    for (const v of variants) {
      if (!v.price || Number(v.price) <= 0) {
        toast.error(`Please enter a valid price for ${v.size} ml.`);
        return;
      }
    }

    const parseList = (raw: string) =>
      raw
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

    const hasNotes = topNotes.trim() || heartNotes.trim() || baseNotes.trim();
    const payload = {
      name: name.trim(),
      brand: brand.trim(),
      concentration: concentration.trim() || null,
      tagline: tagline.trim() || null,
      description: description.trim(),
      gender: gender || null,
      season: season || null,
      notes: hasNotes
        ? {
            top: parseList(topNotes),
            heart: parseList(heartNotes),
            base: parseList(baseNotes),
          }
        : null,
      inStock,
      isFeatured,
      isBestSeller,
      images,
      collectionIds: selectedCollections,
      variants: variants.map((v) => ({
        size: v.size,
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
        toast.error(json.error || "Failed to save perfume.");
        return;
      }
      await onSaved();
      toast.success(isEdit ? "Perfume updated" : "Perfume added to catalog");
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs">
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-xl bg-[#F7F3EB] text-[#072E2B] shadow-2xl">
        <div className="flex items-center justify-between border-b border-[#072E2B]/12 bg-white px-6 py-4">
          <h2 className="font-serif text-2xl text-[#072E2B]">
            {isEdit ? `Edit ${product!.brand} ${product!.name}` : "Add New Perfume"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="rounded-lg p-1.5 text-[#072E2B]/60 hover:bg-[#072E2B]/8"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Basic Details */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-semibold">Perfume Name *</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Aventus"
                className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Brand *</label>
              <input
                type="text"
                required
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. Creed"
                className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm"
              />
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-3">
            <div>
              <label className="block text-xs font-semibold">Concentration</label>
              <input
                type="text"
                value={concentration}
                onChange={(e) => setConcentration(e.target.value)}
                placeholder="Eau de Parfum"
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Gender Tag</label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as Gender | "")}
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              >
                <option value="">None</option>
                <option value="Men">Men</option>
                <option value="Women">Women</option>
                <option value="Unisex">Unisex</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold">Season Tag</label>
              <select
                value={season}
                onChange={(e) => setSeason(e.target.value as Season | "")}
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              >
                <option value="">None</option>
                <option value="Summer">Summer</option>
                <option value="Winter">Winter</option>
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
              placeholder="e.g. Smoked pineapple, birch & royal ambergris"
              className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-xs"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold">Description</label>
            <textarea
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="mt-1 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 py-2 text-xs"
            />
          </div>

          {/* Scent Notes */}
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="block text-[11px] font-semibold">
                Top Notes (comma-separated)
              </label>
              <input
                type="text"
                value={topNotes}
                onChange={(e) => setTopNotes(e.target.value)}
                placeholder="Bergamot, Pineapple"
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold">Heart Notes</label>
              <input
                type="text"
                value={heartNotes}
                onChange={(e) => setHeartNotes(e.target.value)}
                placeholder="Birch, Jasmine"
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold">Base Notes</label>
              <input
                type="text"
                value={baseNotes}
                onChange={(e) => setBaseNotes(e.target.value)}
                placeholder="Oakmoss, Ambergris"
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-2.5 text-xs"
              />
            </div>
          </div>

          {/* Automatic Decant Pricing Toggle */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#072E2B]">
                Automatic Decant Pricing
              </p>
              <p className="mt-0.5 text-[11px] text-[#072E2B]/55">
                Enter the original bottle cost and volume to fill every size
                price at +20% profit. You can still override any size manually.
              </p>
            </div>
            <button
              type="button"
              onClick={toggleAutoPricing}
              aria-pressed={autoPricing}
              className={`h-9 shrink-0 rounded-lg px-4 text-xs font-semibold transition ${
                autoPricing
                  ? "bg-[var(--brand-bg)] text-brand-text shadow-md"
                  : "border border-[#072E2B]/25 bg-white text-[#072E2B] hover:border-[#072E2B]"
              }`}
            >
              Full Bottle
            </button>
          </div>

          {/* Four Fixed Decant Size Prices + Admin-Only Cost + Discounts (PRD §4.3) */}
          <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
            <h3 className="text-xs font-semibold text-[#072E2B]">
              Decant Variants (5 ml, 10 ml, 15 ml, 30 ml)
            </h3>
            <p className="mt-0.5 text-[11px] text-[#072E2B]/55">
              Cost price is admin-only for profit analytics and is never sent to
              the public storefront. Sale prices are managed on the Offers page.
            </p>

            {autoPricing && (
              <div className="mt-3 grid gap-3 rounded-lg border border-[#C8A253]/40 bg-[#F7F3EB]/60 p-3 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="bottle-cost"
                    className="block text-[11px] font-semibold text-[#072E2B]"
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
                    className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label
                    htmlFor="bottle-volume"
                    className="block text-[11px] font-semibold text-[#072E2B]"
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
                    className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-xs tabular-nums"
                  />
                </div>
                <p className="text-[10px] text-[#072E2B]/55 sm:col-span-2">
                  Size price = (bottle cost ÷ bottle volume) × size × 1.20. Admin
                  cost price = (bottle cost ÷ bottle volume) × size. Both are
                  rounded up to the next whole taka.
                </p>
              </div>
            )}

            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-[#072E2B]/10 text-[#072E2B]/60">
                    <th className="py-2 pr-2">Size</th>
                    <th className="py-2 pr-2">Price (৳) *</th>
                    <th className="py-2">Cost Price (৳, Admin)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#072E2B]/8">
                  {variants.map((v, idx) => (
                    <tr key={v.size}>
                      <td className="py-2 pr-2 font-semibold">{v.size} ml</td>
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
                          className="h-8 w-24 rounded border border-[#072E2B]/20 px-2 text-xs tabular-nums"
                        />
                      </td>
                      <td className="py-2">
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
                          placeholder="Admin only"
                          className="h-8 w-24 rounded border border-[#C8A253]/50 bg-[#F7F3EB]/40 px-2 text-xs tabular-nums"
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Collections & Flags */}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4">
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
                          ? "bg-[var(--brand-bg)] text-brand-text"
                          : "border border-[#072E2B]/20 bg-[#F7F3EB]/50 text-[#072E2B]"
                      }`}
                    >
                      {c.name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4 space-y-2.5 text-xs">
              <p className="font-semibold">Visibility &amp; Stock</p>
              <label className="flex cursor-pointer items-center justify-between">
                <span>In Stock</span>
                <input
                  type="checkbox"
                  checked={inStock}
                  onChange={(e) => setInStock(e.target.checked)}
                  className="h-4 w-4 accent-[#072E2B]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Featured Perfume</span>
                <input
                  type="checkbox"
                  checked={isFeatured}
                  onChange={(e) => setIsFeatured(e.target.checked)}
                  className="h-4 w-4 accent-[#072E2B]"
                />
              </label>
              <label className="flex cursor-pointer items-center justify-between">
                <span>Best Seller (Manual Flag)</span>
                <input
                  type="checkbox"
                  checked={isBestSeller}
                  onChange={(e) => setIsBestSeller(e.target.checked)}
                  className="h-4 w-4 accent-[#072E2B]"
                />
              </label>
            </div>
          </div>

          {/* Multi-Image Manager (Device Upload + URL + Reorder + Primary) */}
          <div className="rounded-xl border border-[#072E2B]/12 bg-white p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-semibold">
                Product Images (Index #1 is Primary)
              </p>
              <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#072E2B] px-3 py-1.5 text-xs font-semibold text-[#072E2B] transition hover:bg-[var(--brand-bg)] hover:text-brand-text">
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
                <Link2 className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#072E2B]/45" />
                <input
                  type="url"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="Or paste an accessible image URL (https://... or /images/...)"
                  className="h-9 w-full rounded-lg border border-[#072E2B]/20 pl-8 pr-3 text-xs"
                />
              </div>
              <button
                type="button"
                onClick={handleAddImageUrl}
                className="h-9 rounded-lg border border-[#072E2B]/25 px-3 text-xs font-semibold text-[#072E2B] hover:border-[#072E2B]"
              >
                Add URL
              </button>
            </div>

            {images.length > 0 && (
              <div className="space-y-2 pt-1">
                {images.map((url, idx) => (
                  <div
                    key={`${url}-${idx}`}
                    className="flex items-center justify-between gap-3 rounded-lg border border-[#072E2B]/10 bg-[#F7F3EB]/50 p-2"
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
                          <span className="inline-block rounded bg-[var(--brand-bg)] px-1.5 py-0.5 text-[9px] font-semibold text-brand-text">
                            Primary
                          </span>
                        )}
                        <p className="truncate text-[11px] text-[#072E2B]/70">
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
                          className="rounded p-1.5 text-[#8C6D2E] hover:bg-white"
                        >
                          <Star className="h-3.5 w-3.5" />
                        </button>
                      )}
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveImage(idx, -1)}
                        aria-label="Move image up"
                        className="rounded p-1.5 text-[#072E2B]/70 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === images.length - 1}
                        onClick={() => moveImage(idx, 1)}
                        aria-label="Move image down"
                        className="rounded p-1.5 text-[#072E2B]/70 hover:bg-white disabled:opacity-30"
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

          <div className="flex justify-end gap-3 border-t border-[#072E2B]/12 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="h-10 rounded-lg border border-[#072E2B]/25 px-5 text-xs font-semibold text-[#072E2B]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="h-10 rounded-lg bg-[var(--brand-bg)] px-6 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
            >
              {saving ? "Saving..." : isEdit ? "Save Changes" : "Create Perfume"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
