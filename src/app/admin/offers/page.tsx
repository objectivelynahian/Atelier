"use client";

import { useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  BadgePercent,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import { OfferEditorModal } from "@/components/admin/OfferEditorModal";
import { formatBDT } from "@/lib/utils";
import type {
  Offer,
  OfferScope,
} from "@/types/store";

const SECTIONS: {
  scope: OfferScope;
  title: string;
  description: string;
}[] = [
  {
    scope: "product",
    title: "Perfume Offers",
    description:
      "Highest priority. The first matching perfume offer overrides collection and store offers for that perfume.",
  },
  {
    scope: "collection",
    title: "Collection Offers",
    description:
      "Applied to every perfume in the collection unless a perfume-specific offer is above it. First match wins.",
  },
  {
    scope: "store",
    title: "Store-Wide Offers",
    description:
      "Lowest priority. Applies to every perfume without a matching perfume or collection offer. First match wins.",
  },
];

function sortScoped(offers: Offer[], scope: OfferScope): Offer[] {
  return offers
    .filter((offer) => offer.scope === scope)
    .sort((a, b) => a.sortOrder - b.sortOrder);
}

export default function AdminOffersPage() {
  const { state, refresh } = useAdmin();
  const products = state?.products ?? [];
  const collections = state?.collections ?? [];
  const offers = state?.offers ?? [];

  const [editorOpen, setEditorOpen] = useState(false);
  const [editingOffer, setEditingOffer] = useState<Offer | null>(null);
  const [initialScope, setInitialScope] = useState<OfferScope>("product");
  const [busyScope, setBusyScope] = useState<OfferScope | null>(null);
  const [drag, setDrag] = useState<{ id: string; scope: OfferScope } | null>(
    null
  );

  const openCreate = (scope: OfferScope) => {
    setEditingOffer(null);
    setInitialScope(scope);
    setEditorOpen(true);
  };

  const openEdit = (offer: Offer) => {
    setEditingOffer(offer);
    setInitialScope(offer.scope);
    setEditorOpen(true);
  };

  const persistOrder = async (scope: OfferScope, ids: string[]) => {
    setBusyScope(scope);
    try {
      const res = await fetch("/api/admin/offers/reorder", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ scope, ids }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Could not reorder offers.");
        return;
      }
      await refresh();
    } catch {
      toast.error("Could not reach the server. Try again.");
    } finally {
      setBusyScope(null);
    }
  };

  const move = (scope: OfferScope, index: number, direction: -1 | 1) => {
    const scoped = sortScoped(offers, scope);
    const target = index + direction;
    if (target < 0 || target >= scoped.length) return;
    const ids = scoped.map((offer) => offer.id);
    [ids[index], ids[target]] = [ids[target], ids[index]];
    void persistOrder(scope, ids);
  };

  const handleDrop = (scope: OfferScope, targetId: string) => {
    if (!drag || drag.scope !== scope || drag.id === targetId) {
      setDrag(null);
      return;
    }
    const scoped = sortScoped(offers, scope);
    const ids = scoped.map((offer) => offer.id);
    const from = ids.indexOf(drag.id);
    const to = ids.indexOf(targetId);
    if (from < 0 || to < 0) {
      setDrag(null);
      return;
    }
    ids.splice(from, 1);
    ids.splice(to, 0, drag.id);
    setDrag(null);
    void persistOrder(scope, ids);
  };

  const remove = async (offer: Offer) => {
    if (
      !window.confirm(
        "Delete this offer? Product prices will return to the next matching offer or the normal price."
      )
    ) {
      return;
    }
    setBusyScope(offer.scope);
    try {
      const res = await fetch(`/api/admin/offers/${offer.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Could not delete the offer.");
        return;
      }
      await refresh();
      toast.success("Offer deleted.");
    } catch {
      toast.error("Could not reach the server. Try again.");
    } finally {
      setBusyScope(null);
    }
  };

  const targetLabel = (offer: Offer): string => {
    if (offer.scope === "store") return "Entire store";
    if (offer.scope === "collection") {
      const collection = collections.find(
        (item) => item.id === offer.targetId
      );
      return collection?.name ?? "Missing collection";
    }
    const product = products.find((item) => item.id === offer.targetId);
    return product
      ? `${product.brand} ${product.name}`
      : "Missing perfume";
  };

  const discountLabel = (offer: Offer): string => {
    if (offer.discountType === "percentage") {
      return `${offer.percentage ?? 0}% off all sizes`;
    }
    if (offer.prices.length === 0) {
      return "No sizes discounted (exclusion)";
    }
    return offer.prices
      .map((entry) => `${entry.size} ml ${formatBDT(entry.price)}`)
      .join(" · ");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Offers
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Control store discounts. Perfume offers override collection offers,
            which override store-wide offers. Within each section, higher rows
            win ties.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreate("product")}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)]"
        >
          <Plus className="h-4 w-4" />
          <span>New Offer</span>
        </button>
      </div>

      {SECTIONS.map((section) => {
        const scoped = sortScoped(offers, section.scope);
        const busy = busyScope === section.scope;

        return (
          <div
            key={section.scope}
            className="rounded-xl border border-[#072E2B]/12 bg-white p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <BadgePercent className="h-4 w-4 text-[#8C6D2E]" />
                  <h2 className="font-serif text-2xl text-[#072E2B]">
                    {section.title}
                  </h2>
                  <span className="rounded-full bg-[#F7F3EB] px-2 py-0.5 text-[10px] font-semibold text-[#072E2B]/60">
                    {scoped.length}
                  </span>
                </div>
                <p className="mt-1 max-w-2xl text-xs text-[#072E2B]/60">
                  {section.description}
                </p>
              </div>
            </div>

            {scoped.length === 0 ? (
              <p className="mt-5 rounded-lg border border-dashed border-[#072E2B]/15 bg-[#F7F3EB]/60 px-4 py-5 text-center text-xs text-[#072E2B]/50">
                No {section.title.toLowerCase()} yet.
              </p>
            ) : (
              <div className="mt-4 space-y-2.5">
                {scoped.map((offer, index) => (
                  <div
                    key={offer.id}
                    draggable={!busy}
                    onDragStart={() =>
                      setDrag({ id: offer.id, scope: section.scope })
                    }
                    onDragEnd={() => setDrag(null)}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => handleDrop(section.scope, offer.id)}
                    className={`flex flex-col gap-3 rounded-xl border p-4 transition sm:flex-row sm:items-center ${
                      drag?.id === offer.id
                        ? "border-[#C8A253] bg-[#F7F3EB] opacity-60"
                        : "border-[#072E2B]/10 bg-[#F7F3EB]/45"
                    } ${busy ? "pointer-events-none opacity-60" : ""}`}
                  >
                    <div className="flex items-center gap-2.5">
                      <GripVertical className="h-4 w-4 cursor-grab text-[#072E2B]/30" />
                      <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--brand-bg)] text-[10px] font-bold text-brand-text">
                        {index + 1}
                      </span>
                      <div className="flex flex-col gap-1">
                        <button
                          type="button"
                          onClick={() => move(section.scope, index, -1)}
                          disabled={index === 0 || busy}
                          aria-label="Move offer up"
                          className="rounded p-0.5 text-[#072E2B]/40 transition hover:bg-[#072E2B]/10 hover:text-[#072E2B] disabled:opacity-20"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => move(section.scope, index, 1)}
                          disabled={index === scoped.length - 1 || busy}
                          aria-label="Move offer down"
                          className="rounded p-0.5 text-[#072E2B]/40 transition hover:bg-[#072E2B]/10 hover:text-[#072E2B] disabled:opacity-20"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="min-w-0 flex-1">
                      <p className="font-medium text-[#072E2B]">
                        {targetLabel(offer)}
                      </p>
                      <p className="mt-0.5 text-xs text-[#8C6D2E]">
                        {discountLabel(offer)}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(offer)}
                        aria-label="Edit offer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/70 transition hover:border-[#072E2B]/35 hover:text-[#072E2B]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void remove(offer)}
                        disabled={busy}
                        aria-label="Delete offer"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#072E2B]/15 text-[#072E2B]/60 transition hover:border-red-300 hover:bg-red-50 hover:text-red-700 disabled:opacity-30"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}

      <div className="rounded-xl border border-[#C8A253]/30 bg-[#F7F3EB]/70 px-4 py-3 text-xs leading-relaxed text-[#072E2B]/70">
        <span className="font-semibold text-[#072E2B]">How pricing works:</span>{" "}
        a product-level offer always overrides collection and store offers, even
        if it leaves some sizes at their normal price. Within one section, the
        first matching row wins. Set 0% (or a sale price equal to the normal
        price) to exclude a target from lower-priority offers. Percentage
        results are rounded up; 100% and zero sale prices are not allowed.
      </div>

      {editorOpen && (
        <OfferEditorModal
          offer={editingOffer}
          initialScope={initialScope}
          products={products}
          collections={collections}
          onClose={() => setEditorOpen(false)}
          onSaved={refresh}
        />
      )}
    </div>
  );
}
