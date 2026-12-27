"use client";

import { useState } from "react";
import { ArrowDown, ArrowUp, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { BannerMessage } from "@/types/store";

export default function AdminRibbonPage() {
  const { state, refresh } = useAdmin();

  const [enabled, setEnabled] = useState(state!.settings.ribbonEnabled);
  const [bgColor, setBgColor] = useState(state!.settings.ribbonBackground);
  const [textColor, setTextColor] = useState(state!.settings.ribbonTextColor);
  const [banners, setBanners] = useState<BannerMessage[]>(state!.banners);
  const [saving, setSaving] = useState(false);

  const addMessage = () => {
    setBanners((prev) => [
      ...prev,
      {
        id: `bn-${Date.now()}`,
        text: "New Atelier Announcement",
        link: "/shop",
        active: true,
        sortOrder: prev.length + 1,
      },
    ]);
  };

  const move = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= banners.length) return;
    setBanners((prev) => {
      const copy = [...prev];
      [copy[idx], copy[nextIdx]] = [copy[nextIdx], copy[idx]];
      return copy;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/ribbon", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ribbonEnabled: enabled,
          ribbonBackground: bgColor,
          ribbonTextColor: textColor,
          banners,
        }),
      });
      if (!res.ok) {
        toast.error("Failed to save ribbon configuration.");
        return;
      }
      await refresh();
      toast.success("Announcement ribbon updated live");
    } finally {
      setSaving(false);
    }
  };

  const activePreview = banners.filter((b) => b.active && b.text.trim());

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Announcement Ribbon
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Configure the top scrolling offers bar across all storefront pages
            (PRD §3.1).
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Ribbon"}</span>
        </button>
      </div>

      {/* Live Preview */}
      <div className="overflow-hidden rounded-xl border border-[#072E2B]/15 bg-white">
        <p className="border-b border-[#072E2B]/10 px-4 py-2 text-[11px] font-semibold text-[#072E2B]/60">
          Live Preview
        </p>
        {enabled && activePreview.length > 0 ? (
          <div
            style={{ backgroundColor: bgColor, color: textColor }}
            className="flex h-10 items-center justify-center gap-6 overflow-hidden px-4 text-[11px] font-medium tracking-[0.14em]"
          >
            {activePreview.map((b) => (
              <span key={b.id} className="whitespace-nowrap">
                {b.text}
              </span>
            ))}
          </div>
        ) : (
          <div className="flex h-10 items-center justify-center bg-stone-100 text-xs text-stone-500">
            Ribbon is currently hidden
          </div>
        )}
      </div>

      {/* Appearance & Master Toggle */}
      <div className="grid gap-4 rounded-xl border border-[#072E2B]/12 bg-white p-6 sm:grid-cols-3">
        <label className="flex cursor-pointer items-center justify-between rounded-lg border border-[#072E2B]/15 bg-[#F7F3EB]/40 px-4 py-3 text-xs font-semibold">
          <span>Show Announcement Ribbon</span>
          <input
            type="checkbox"
            checked={enabled}
            onChange={(e) => setEnabled(e.target.checked)}
            className="h-4 w-4 accent-[#072E2B]"
          />
        </label>

        <div className="flex items-center justify-between rounded-lg border border-[#072E2B]/15 px-4 py-2.5 text-xs">
          <span className="font-semibold">Background Color</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={bgColor}
              onChange={(e) => setBgColor(e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border-0"
            />
            <span className="font-mono text-[11px]">{bgColor}</span>
          </div>
        </div>

        <div className="flex items-center justify-between rounded-lg border border-[#072E2B]/15 px-4 py-2.5 text-xs">
          <span className="font-semibold">Text Color</span>
          <div className="flex items-center gap-2">
            <input
              type="color"
              value={textColor}
              onChange={(e) => setTextColor(e.target.value)}
              className="h-7 w-9 cursor-pointer rounded border-0"
            />
            <span className="font-mono text-[11px]">{textColor}</span>
          </div>
        </div>
      </div>

      {/* Messages List */}
      <div className="rounded-xl border border-[#072E2B]/12 bg-white p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-2xl text-[#072E2B]">
            Messages ({banners.length})
          </h2>
          <button
            type="button"
            onClick={addMessage}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[#072E2B] px-3.5 text-xs font-semibold text-[#072E2B] hover:bg-[var(--brand-bg)] hover:text-brand-text"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Message</span>
          </button>
        </div>

        <div className="space-y-3">
          {banners.map((msg, idx) => (
            <div
              key={msg.id}
              className="grid items-center gap-3 rounded-lg border border-[#072E2B]/12 bg-[#F7F3EB]/45 p-3 sm:grid-cols-12"
            >
              <div className="sm:col-span-6">
                <label className="block text-[10px] font-semibold text-[#072E2B]/60">
                  Message Text
                </label>
                <input
                  type="text"
                  value={msg.text}
                  onChange={(e) =>
                    setBanners((prev) =>
                      prev.map((b, i) =>
                        i === idx ? { ...b, text: e.target.value } : b
                      )
                    )
                  }
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>

              <div className="sm:col-span-3">
                <label className="block text-[10px] font-semibold text-[#072E2B]/60">
                  Optional Link
                </label>
                <input
                  type="text"
                  value={msg.link ?? ""}
                  onChange={(e) =>
                    setBanners((prev) =>
                      prev.map((b, i) =>
                        i === idx ? { ...b, link: e.target.value || null } : b
                      )
                    )
                  }
                  placeholder="/shop"
                  className="mt-1 h-9 w-full rounded border border-[#072E2B]/20 bg-white px-2.5 text-xs"
                />
              </div>

              <div className="flex items-center justify-between gap-2 pt-3 sm:col-span-3 sm:justify-end">
                <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs">
                  <input
                    type="checkbox"
                    checked={msg.active}
                    onChange={(e) =>
                      setBanners((prev) =>
                        prev.map((b, i) =>
                          i === idx ? { ...b, active: e.target.checked } : b
                        )
                      )
                    }
                    className="h-4 w-4 accent-[#072E2B]"
                  />
                  <span>Active</span>
                </label>

                <button
                  type="button"
                  disabled={idx === 0}
                  onClick={() => move(idx, -1)}
                  aria-label="Move up"
                  className="rounded p-1.5 text-[#072E2B]/65 hover:bg-white disabled:opacity-30"
                >
                  <ArrowUp className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={idx === banners.length - 1}
                  onClick={() => move(idx, 1)}
                  aria-label="Move down"
                  className="rounded p-1.5 text-[#072E2B]/65 hover:bg-white disabled:opacity-30"
                >
                  <ArrowDown className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setBanners((prev) => prev.filter((_, i) => i !== idx))
                  }
                  aria-label="Delete message"
                  className="rounded p-1.5 text-red-700 hover:bg-white"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </form>
  );
}
