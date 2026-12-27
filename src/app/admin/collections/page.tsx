"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Check, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { Collection } from "@/types/store";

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
    setAssignedIds(
      productCollections
        .filter((pc) => pc.collectionId === col.id)
        .map((pc) => pc.productId)
    );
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
      <div className="border-b border-[#072E2B]/12 pb-5">
        <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
          Collections
        </h1>
        <p className="mt-1 text-xs text-[#072E2B]/65">
          Create, rename, reorder, delete collections, and assign perfumes
          directly. Changes reflect live in the storefront navigation and
          collection pages.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Collection List + Create Form */}
        <div className="space-y-5 lg:col-span-5">
          <div className="rounded-xl border border-[#072E2B]/12 bg-white p-5">
            <h2 className="font-serif text-xl text-[#072E2B]">
              All Collections ({collections.length})
            </h2>
            <ul className="mt-4 divide-y divide-[#072E2B]/10">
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
                      <p className="text-sm font-semibold text-[#072E2B]">
                        {col.name}
                      </p>
                      <p className="text-[11px] text-[#072E2B]/55">
                        /collections/{col.slug} · {count} perfume
                        {count === 1 ? "" : "s"}
                      </p>
                    </button>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => handleReorder(idx, -1)}
                        aria-label="Move up"
                        className="rounded p-1 text-[#072E2B]/65 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === collections.length - 1}
                        onClick={() => handleReorder(idx, 1)}
                        aria-label="Move down"
                        className="rounded p-1 text-[#072E2B]/65 hover:bg-white disabled:opacity-30"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(col)}
                        aria-label={`Delete ${col.name}`}
                        className="rounded p-1 text-[#072E2B]/45 hover:bg-red-50 hover:text-red-700"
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
            className="rounded-xl border border-[#072E2B]/12 bg-white p-5 space-y-3"
          >
            <h3 className="font-serif text-xl text-[#072E2B]">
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
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 px-3 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold">Tagline</label>
              <input
                type="text"
                value={newTagline}
                onChange={(e) => setNewTagline(e.target.value)}
                placeholder="e.g. Rare · Extrait · Reserve"
                className="mt-1 h-9 w-full rounded-lg border border-[#072E2B]/20 px-3 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={creating}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-4 text-xs font-semibold text-brand-text hover:bg-[var(--brand-bg)]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{creating ? "Creating..." : "Add Collection"}</span>
            </button>
          </form>
        </div>

        {/* Right: Edit Selected Collection + Assign Perfumes */}
        <div className="lg:col-span-7">
          {activeCol ? (
            <form
              onSubmit={handleSaveCollection}
              className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-[#072E2B]">
                  Edit &ldquo;{activeCol.name}&rdquo;
                </h2>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[var(--brand-bg)] px-4 text-xs font-semibold text-brand-text hover:bg-[var(--brand-bg)]"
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
                    className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold">Tagline</label>
                  <input
                    type="text"
                    value={editTagline}
                    onChange={(e) => setEditTagline(e.target.value)}
                    className="mt-1 h-10 w-full rounded-lg border border-[#072E2B]/20 px-3 text-sm"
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
                  className="mt-1 w-full rounded-lg border border-[#072E2B]/20 px-3 py-2 text-xs"
                />
              </div>

              {/* Product Assignments (PRD §4.4) */}
              <div className="border-t border-[#072E2B]/10 pt-4">
                <p className="text-xs font-semibold text-[#072E2B]">
                  Assigned Perfumes ({assignedIds.length} of {products.length})
                </p>
                <div className="mt-3 grid max-h-96 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                  {products.map((p) => {
                    const checked = assignedIds.includes(p.id);
                    return (
                      <label
                        key={p.id}
                        className={`flex cursor-pointer items-center gap-3 rounded-lg border p-2.5 text-xs transition ${
                          checked
                            ? "border-[#072E2B] bg-[#072E2B]/5"
                            : "border-[#072E2B]/12 bg-white hover:border-[#C8A253]"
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
                          className="h-4 w-4 accent-[#072E2B]"
                        />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-[#072E2B]">
                            {p.name}
                          </p>
                          <p className="text-[11px] text-[#8C6D2E]">{p.brand}</p>
                        </div>
                      </label>
                    );
                  })}
                </div>
              </div>
            </form>
          ) : (
            <div className="rounded-xl border border-[#072E2B]/12 bg-white p-8 text-center text-sm text-[#072E2B]/60">
              Select a collection on the left to edit.
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
