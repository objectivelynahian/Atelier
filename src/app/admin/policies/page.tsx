"use client";

import { useState } from "react";
import { Save } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { PolicyKey } from "@/lib/policies";

const FIELDS: {
  key: PolicyKey;
  label: string;
  description: string;
}[] = [
  {
    key: "privacyPolicy",
    label: "Privacy Policy",
    description:
      "What customer information Atelier collects, how it is used, and the choices customers have.",
  },
  {
    key: "termsOfService",
    label: "Terms of Service",
    description:
      "The rules that apply when someone browses the store or places an order.",
  },
  {
    key: "returnsRefunds",
    label: "Returns & Refunds",
    description:
      "Eligibility, reporting windows, exchanges, and refund timelines for fragrance orders.",
  },
];

export default function AdminPoliciesPage() {
  const { state, refresh } = useAdmin();

  const [values, setValues] = useState<Record<PolicyKey, string>>({
    privacyPolicy: state!.policies.privacyPolicy,
    termsOfService: state!.policies.termsOfService,
    returnsRefunds: state!.policies.returnsRefunds,
  });
  const [saving, setSaving] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch("/api/admin/policies", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(values),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Failed to save policies.");
        return;
      }
      await refresh();
      toast.success("Policies updated live on the storefront");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Policies
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Edit the legal copy shown on the public{" "}
            <span className="font-mono">/policies</span> page. Changes go live
            immediately after saving.
          </p>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-5 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)] disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? "Saving..." : "Save Policies"}</span>
        </button>
      </div>

      <div className="rounded-xl border border-[#C8A253]/30 bg-[#F7F3EB]/60 px-4 py-3 text-xs leading-relaxed text-[#072E2B]/70">
        <span className="font-semibold text-[#072E2B]">Formatting:</span> a blank
        line starts a new paragraph, a line beginning with{" "}
        <span className="font-mono">## </span>
        becomes a subheading, and a line beginning with{" "}
        <span className="font-mono">- </span>
        becomes a bullet point.
      </div>

      {FIELDS.map((field) => (
        <div
          key={field.key}
          className="rounded-xl border border-[#072E2B]/12 bg-white p-6"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h2 className="font-serif text-2xl text-[#072E2B]">
              {field.label}
            </h2>
            <span className="text-[10px] tabular-nums text-[#072E2B]/45">
              {values[field.key].length.toLocaleString()} characters
            </span>
          </div>
          <p className="mt-1 text-xs text-[#072E2B]/60">{field.description}</p>
          <textarea
            value={values[field.key]}
            onChange={(e) =>
              setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
            }
            spellCheck
            className="mt-3 min-h-[340px] w-full resize-y rounded-lg border border-[#072E2B]/20 bg-white px-3.5 py-3 text-sm leading-relaxed text-[#072E2B] outline-none transition focus:border-[#8C6D2E] focus:ring-2 focus:ring-[#C8A253]/25"
          />
        </div>
      ))}
    </form>
  );
}
