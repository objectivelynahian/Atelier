"use client";

import { useState } from "react";
import { Save, X } from "lucide-react";
import { toast } from "sonner";
import { formatBDT } from "@/lib/utils";
import { DECANT_SIZES } from "@/types/store";
import type {
  Collection,
  DecantSize,
  Offer,
  OfferScope,
  Product,
} from "@/types/store";

interface OfferEditorModalProps {
  offer?: Offer | null;
  initialScope?: OfferScope;
  products: Product[];
  collections: Collection[];
  onClose: () => void;
  onSaved: () => Promise<void>;
}

const INPUT_CLASS =
  "mt-1.5 h-10 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3 text-sm text-[#072E2B] outline-none transition focus:border-[#8C6D2E] focus:ring-2 focus:ring-[#C8A253]/25";

export function OfferEditorModal({
  offer,
  initialScope = "product",
  products,
  collections,
  onClose,
  onSaved,
}: OfferEditorModalProps) {
  const isEdit = Boolean(offer);

  const [scope, setScope] = useState<OfferScope>(
    offer?.scope ?? initialScope
  );
  const [targetId, setTargetId] = useState(offer?.targetId ?? "");
  const [discountType, setDiscountType] = useState<"percentage" | "price">(
    offer?.discountType === "price" ? "price" : "percentage"
  );
  const [percentage, setPercentage] = useState(
    offer?.percentage !== null && offer?.percentage !== undefined
      ? String(offer.percentage)
      : ""
  );
  const [prices, setPrices] = useState<Record<DecantSize, string>>(() => {
    const initial = { 5: "", 10: "", 15: "", 30: "" } as Record<
      DecantSize,
      string
    >;
    for (const entry of offer?.prices ?? []) {
      initial[entry.size] = String(entry.price);
    }
    return initial;
  });
  const [saving, setSaving] = useState(false);

  const selectedProduct =
    scope === "product"
      ? products.find((product) => product.id === targetId) ?? null
      : null;

  const handleSave = async (event: React.FormEvent) => {
    event.preventDefault();

    const pctRaw = percentage.trim();
    const pct = Number(pctRaw);
    if (scope !== "product" || discountType === "percentage") {
      if (pctRaw === "" || !Number.isInteger(pct) || pct < 0 || pct > 99) {
        toast.error("Percentage must be a whole number from 0 to 99.");
        return;
      }
    }

    if (scope !== "store" && !targetId) {
      toast.error(
        scope === "product"
          ? "Choose a perfume for this offer."
          : "Choose a collection for this offer."
      );
      return;
    }

    const payload: Record<string, unknown> = {
      scope,
      targetId: scope === "store" ? null : targetId,
      discountType: scope === "product" ? discountType : "percentage",
      percentage: null,
      prices: [],
    };

    if (scope !== "product" || discountType === "percentage") {
      if (!Number.isInteger(pct) || pct < 0 || pct > 99) {
        toast.error("Percentage must be a whole number from 0 to 99.");
        return;
      }
      payload.percentage = pct;
    } else {
      if (!selectedProduct) {
        toast.error("Choose a perfume before setting size prices.");
        return;
      }
      const sizePrices = [];
      for (const size of DECANT_SIZES) {
        const raw = prices[size].trim();
        if (!raw) continue;
        const value = Number(raw);
        const base = selectedProduct.variants.find(
          (variant) => variant.size === size
        );
        if (!Number.isInteger(value) || value <= 0) {
          toast.error(`${size} ml price must be a whole number above 0.`);
          return;
        }
        if (base && value > base.price) {
          toast.error(
            `${size} ml sale price cannot exceed ${formatBDT(base.price)}.`
          );
          return;
        }
        sizePrices.push({ size, price: value });
      }
      payload.discountType = "price";
      payload.prices = sizePrices;
    }

    setSaving(true);
    try {
      const res = await fetch(
        isEdit ? `/api/admin/offers/${offer!.id}` : "/api/admin/offers",
        {
          method: isEdit ? "PATCH" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        toast.error(json.error || "Failed to save the offer.");
        return;
      }
      await onSaved();
      toast.success(isEdit ? "Offer updated." : "Offer created.");
      onClose();
    } catch {
      toast.error("Could not reach the server. Try again.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!saving) onClose();
      }}
    >
      <form
        onSubmit={handleSave}
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-[#F7F3EB] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 bg-[var(--brand-bg)] px-6 py-5 text-brand-text">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-brand-text">
              {isEdit ? "Edit Offer" : "New Offer"}
            </p>
            <h2 className="mt-1 font-serif text-2xl">
              {scope === "store"
                ? "Store-Wide Offer"
                : scope === "collection"
                  ? "Collection Offer"
                  : "Perfume Offer"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close offer editor"
            className="rounded-lg p-1.5 text-brand-text/70 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-5 px-6 py-6">
          <div>
            <label className="block text-xs font-semibold">Scope</label>
            <select
              value={scope}
              onChange={(event) => {
                const next = event.target.value as OfferScope;
                setScope(next);
                setTargetId("");
              }}
              className={INPUT_CLASS}
            >
              <option value="product">Specific Perfume</option>
              <option value="collection">Specific Collection</option>
              <option value="store">Entire Store</option>
            </select>
            <p className="mt-1 text-[11px] text-[#072E2B]/55">
              Product offers override collection offers, which override the
              store-wide offer.
            </p>
          </div>

          {scope === "product" && (
            <div>
              <label className="block text-xs font-semibold">Perfume</label>
              <select
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select a perfume…</option>
                {products.map((product) => (
                  <option key={product.id} value={product.id}>
                    {product.brand} {product.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === "collection" && (
            <div>
              <label className="block text-xs font-semibold">Collection</label>
              <select
                value={targetId}
                onChange={(event) => setTargetId(event.target.value)}
                className={INPUT_CLASS}
              >
                <option value="">Select a collection…</option>
                {collections.map((collection) => (
                  <option key={collection.id} value={collection.id}>
                    {collection.name}
                  </option>
                ))}
              </select>
            </div>
          )}

          {scope === "product" && (
            <div>
              <p className="text-xs font-semibold">Discount Type</p>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setDiscountType("percentage")}
                  className={`h-10 rounded-lg border text-xs font-semibold transition ${
                    discountType === "percentage"
                      ? "border-[#072E2B] bg-[var(--brand-bg)] text-brand-text"
                      : "border-[#072E2B]/20 bg-white text-[#072E2B]"
                  }`}
                >
                  Percentage
                </button>
                <button
                  type="button"
                  onClick={() => setDiscountType("price")}
                  className={`h-10 rounded-lg border text-xs font-semibold transition ${
                    discountType === "price"
                      ? "border-[#072E2B] bg-[var(--brand-bg)] text-brand-text"
                      : "border-[#072E2B]/20 bg-white text-[#072E2B]"
                  }`}
                >
                  Price
                </button>
              </div>
            </div>
          )}

          {(scope !== "product" || discountType === "percentage") && (
            <div>
              <label className="block text-xs font-semibold">
                Discount Percentage
              </label>
              <div className="relative">
                <input
                  type="number"
                  min={0}
                  max={99}
                  step={1}
                  value={percentage}
                  onChange={(event) => setPercentage(event.target.value)}
                  placeholder="e.g. 15"
                  className={`${INPUT_CLASS} pr-8`}
                />
                <span className="pointer-events-none absolute right-3 top-[1.55rem] text-sm text-[#072E2B]/50">
                  %
                </span>
              </div>
              <p className="mt-1 text-[11px] text-[#072E2B]/55">
                0% excludes this target from lower-priority offers. 100% is not
                allowed.
              </p>
            </div>
          )}

          {scope === "product" && discountType === "price" && (
            <div>
              <p className="text-xs font-semibold">Sale Prices</p>
              <p className="mt-1 text-[11px] text-[#072E2B]/55">
                Leave a size blank to keep its normal price. A price equal to
                the normal price also means no discount.
              </p>
              <div className="mt-2 space-y-2 rounded-lg border border-[#072E2B]/10 bg-white p-3">
                {DECANT_SIZES.map((size) => {
                  const base = selectedProduct?.variants.find(
                    (variant) => variant.size === size
                  );
                  return (
                    <div
                      key={size}
                      className="flex items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-xs font-semibold">{size} ml</p>
                        <p className="text-[10px] text-[#072E2B]/50">
                          Normal:{" "}
                          {base ? formatBDT(base.price) : "Select a perfume"}
                        </p>
                      </div>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        value={prices[size]}
                        onChange={(event) =>
                          setPrices((prev) => ({
                            ...prev,
                            [size]: event.target.value,
                          }))
                        }
                        placeholder="No sale"
                        className="h-9 w-28 rounded border border-[#072E2B]/20 px-2 text-xs tabular-nums"
                      />
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-[#072E2B]/10 bg-white px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="h-10 rounded-lg border border-[#072E2B]/20 px-4 text-xs font-semibold text-[#072E2B] transition hover:bg-[#072E2B]/5"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
          >
            <Save className="h-4 w-4" />
            <span>{saving ? "Saving..." : "Save Offer"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
