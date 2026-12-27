"use client";

import { useMemo, useState } from "react";
import {
  FileSpreadsheet,
  Pencil,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import { ProductEditorModal } from "@/components/admin/ProductEditorModal";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { formatBDT, getEffectivePrice, getStartingVariant, productHasDiscount } from "@/lib/utils";
import { resolveOfferForProduct } from "@/lib/offers";
import type { Product } from "@/types/store";

export default function AdminProductsPage() {
  const { state, refresh } = useAdmin();

  const products = state?.products ?? [];
  const collections = state?.collections ?? [];
  const productCollections = state?.productCollections ?? [];
  const offers = state?.offers ?? [];

  const [query, setQuery] = useState("");
  const [collectionFilter, setCollectionFilter] = useState("all");
  const [stockFilter, setStockFilter] = useState<"all" | "in" | "out">("all");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [bulkCollectionId, setBulkCollectionId] = useState("");

  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [csvOpen, setCsvOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return products.filter((p) => {
      if (stockFilter === "in" && !p.inStock) return false;
      if (stockFilter === "out" && p.inStock) return false;
      if (collectionFilter !== "all") {
        const inCol = productCollections.some(
          (pc) => pc.productId === p.id && pc.collectionId === collectionFilter
        );
        if (!inCol) return false;
      }
      if (q) {
        const hay = `${p.brand} ${p.name}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [products, productCollections, query, collectionFilter, stockFilter]);

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (selectedIds.length === filtered.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filtered.map((p) => p.id));
    }
  };

  // Quick inline In Stock / Out of Stock toggle (PRD §4.3)
  const handleQuickStockToggle = async (p: Product) => {
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inStock: !p.inStock }),
    });
    if (!res.ok) {
      toast.error("Failed to update stock status.");
      return;
    }
    await refresh();
    toast.success(`${p.name} marked ${!p.inStock ? "In Stock" : "Out of Stock"}`);
  };

  const handleDelete = async (p: Product) => {
    if (!window.confirm(`Delete "${p.brand} ${p.name}"?`)) return;
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      toast.error("Failed to delete perfume.");
      return;
    }
    setSelectedIds((prev) => prev.filter((id) => id !== p.id));
    await refresh();
    toast.success(`Deleted ${p.name}`);
  };

  const runBulkAction = async (
    action: "bulk_stock" | "bulk_collection" | "bulk_delete",
    extra?: { inStock?: boolean; collectionId?: string }
  ) => {
    if (selectedIds.length === 0) return;
    if (
      action === "bulk_delete" &&
      !window.confirm(`Delete ${selectedIds.length} selected product(s)?`)
    ) {
      return;
    }
    const res = await fetch("/api/admin/products", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action,
        productIds: selectedIds,
        ...extra,
      }),
    });
    if (!res.ok) {
      toast.error("Bulk action failed.");
      return;
    }
    setSelectedIds([]);
    await refresh();
    toast.success("Bulk update completed");
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Products ({products.length})
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Manage perfumes, 4 decant size prices, admin-only cost prices,
            discounts, images, and quick in-stock toggles.
          </p>
        </div>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={() => setCsvOpen(true)}
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-[#072E2B] bg-white px-4 text-xs font-semibold text-[#072E2B] transition hover:bg-[var(--brand-bg)] hover:text-brand-text"
          >
            <FileSpreadsheet className="h-4 w-4" />
            <span>Bulk CSV Import</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setEditingProduct(null);
              setEditorOpen(true);
            }}
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-4 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)]"
          >
            <Plus className="h-4 w-4" />
            <span>Add Perfume</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid gap-3 rounded-xl border border-[#072E2B]/12 bg-white p-4 sm:grid-cols-3">
        <div className="relative">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#072E2B]/45" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search perfume or brand..."
            className="h-9 w-full rounded-lg border border-[#072E2B]/18 bg-[#F7F3EB]/40 pl-9 pr-3 text-xs focus:border-[#072E2B] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by collection"
          value={collectionFilter}
          onChange={(e) => setCollectionFilter(e.target.value)}
          className="h-9 rounded-lg border border-[#072E2B]/18 bg-white px-3 text-xs"
        >
          <option value="all">All Collections</option>
          {collections.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by stock status"
          value={stockFilter}
          onChange={(e) =>
            setStockFilter(e.target.value as "all" | "in" | "out")
          }
          className="h-9 rounded-lg border border-[#072E2B]/18 bg-white px-3 text-xs"
        >
          <option value="all">All Stock Statuses</option>
          <option value="in">In Stock Only</option>
          <option value="out">Out of Stock Only</option>
        </select>
      </div>

      {/* Bulk Actions Bar (PRD §4.3) */}
      {selectedIds.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#C8A253]/50 bg-[var(--brand-bg)] px-4 py-3 text-xs text-brand-text">
          <span className="font-semibold text-brand-text">
            {selectedIds.length} selected
          </span>
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={bulkCollectionId}
              onChange={(e) => setBulkCollectionId(e.target.value)}
              className="h-8 rounded border border-white/20 bg-[var(--brand-bg)] px-2.5 text-xs text-brand-text"
            >
              <option value="">Assign collection...</option>
              {collections.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {bulkCollectionId && (
              <button
                type="button"
                onClick={() =>
                  runBulkAction("bulk_collection", {
                    collectionId: bulkCollectionId,
                  })
                }
                className="h-8 rounded bg-[#C8A253] px-3 font-semibold text-[#04211E]"
              >
                Assign
              </button>
            )}
            <button
              type="button"
              onClick={() => runBulkAction("bulk_stock", { inStock: true })}
              className="h-8 rounded border border-white/25 px-3 hover:bg-white/10"
            >
              Mark In Stock
            </button>
            <button
              type="button"
              onClick={() => runBulkAction("bulk_stock", { inStock: false })}
              className="h-8 rounded border border-white/25 px-3 hover:bg-white/10"
            >
              Mark Out of Stock
            </button>
            <button
              type="button"
              onClick={() => runBulkAction("bulk_delete")}
              className="h-8 rounded bg-red-700 px-3 font-semibold text-white hover:bg-red-800"
            >
              Delete
            </button>
          </div>
        </div>
      )}

      {/* Product Table */}
      <div className="overflow-hidden rounded-xl border border-[#072E2B]/12 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#072E2B]/12 bg-[#F7F3EB]/70 text-[#072E2B]/65">
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    checked={
                      filtered.length > 0 &&
                      selectedIds.length === filtered.length
                    }
                    onChange={toggleSelectAll}
                    aria-label="Select all products"
                    className="h-4 w-4 accent-[#072E2B]"
                  />
                </th>
                <th className="px-3 py-3 font-semibold">Perfume</th>
                <th className="px-3 py-3 font-semibold">Collections</th>
                <th className="px-3 py-3 text-right font-semibold">
                  5ml – 30ml
                </th>
                <th className="px-3 py-3 font-semibold">Flags</th>
                <th className="px-3 py-3 font-semibold">Stock Switch</th>
                <th className="px-4 py-3 text-right font-semibold">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#072E2B]/8">
              {filtered.map((p) => {
                const productCollectionIds = productCollections
                  .filter((pc) => pc.productId === p.id)
                  .map((pc) => pc.collectionId);
                const offer = resolveOfferForProduct(
                  p.id,
                  productCollectionIds,
                  offers
                );
                const startVar = getStartingVariant(p, offer);
                const maxVar = p.variants[p.variants.length - 1];
                const colNames = productCollections
                  .filter((pc) => pc.productId === p.id)
                  .map(
                    (pc) =>
                      collections.find((c) => c.id === pc.collectionId)?.name
                  )
                  .filter(Boolean);
                const onSale = productHasDiscount(p, offer);

                return (
                  <tr key={p.id} className="hover:bg-[#F7F3EB]/50">
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={selectedIds.includes(p.id)}
                        onChange={() => toggleSelect(p.id)}
                        aria-label={`Select ${p.name}`}
                        className="h-4 w-4 accent-[#072E2B]"
                      />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex items-center gap-3">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={p.images[0]}
                          alt=""
                          className="h-12 w-10 shrink-0 rounded object-cover"
                        />
                        <div>
                          <p className="font-medium text-[#072E2B]">{p.name}</p>
                          <p className="text-[11px] text-[#8C6D2E]">{p.brand}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {colNames.length === 0 ? (
                          <span className="text-[#072E2B]/40">—</span>
                        ) : (
                          colNames.map((n) => (
                            <span
                              key={n}
                              className="rounded bg-[#072E2B]/8 px-2 py-0.5 text-[10px] font-medium text-[#072E2B]"
                            >
                              {n}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-right tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-[#072E2B]">
                        {formatBDT(getEffectivePrice(startVar, offer))}
                      </span>{" "}
                      –{" "}
                      <span className="text-[#072E2B]/70">
                        {formatBDT(getEffectivePrice(maxVar, offer))}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap gap-1">
                        {p.isFeatured && (
                          <span className="rounded bg-[#C8A253]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#7A5B1F]">
                            Featured
                          </span>
                        )}
                        {p.isBestSeller && (
                          <span className="rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-900">
                            Best
                          </span>
                        )}
                        {onSale && (
                          <span className="rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-900">
                            Sale
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={p.inStock}
                        onClick={() => handleQuickStockToggle(p)}
                        className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-[11px] font-semibold transition ${
                          p.inStock
                            ? "bg-emerald-100 text-emerald-900 hover:bg-emerald-200"
                            : "bg-stone-200 text-stone-700 hover:bg-stone-300"
                        }`}
                      >
                        <span
                          className={`h-2 w-2 rounded-full ${
                            p.inStock ? "bg-emerald-600" : "bg-stone-500"
                          }`}
                        />
                        {p.inStock ? "In Stock" : "Out of Stock"}
                      </button>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingProduct(p);
                          setEditorOpen(true);
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#072E2B]/20 px-2.5 py-1 text-[11px] font-semibold text-[#072E2B] hover:border-[#072E2B]"
                      >
                        <Pencil className="h-3 w-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(p)}
                        aria-label={`Delete ${p.name}`}
                        className="ml-1.5 rounded-md p-1.5 text-[#072E2B]/50 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {editorOpen && (
        <ProductEditorModal
          product={editingProduct}
          collections={collections}
          productCollections={productCollections}
          onClose={() => setEditorOpen(false)}
          onSaved={refresh}
        />
      )}

      {csvOpen && (
        <CsvImportModal
          onClose={() => setCsvOpen(false)}
          onImported={refresh}
        />
      )}
    </div>
  );
}
