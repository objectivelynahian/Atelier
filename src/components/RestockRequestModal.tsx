"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Send, X } from "lucide-react";
import { toast } from "sonner";
import { validateBDPhone } from "@/lib/utils";
import type { PublicProduct } from "@/types/store";

interface RestockRequestModalProps {
  product: PublicProduct;
  onClose: () => void;
}

const INPUT_CLASS =
  "mt-1.5 h-11 w-full rounded-lg border border-[#072E2B]/20 bg-white px-3.5 text-sm text-[#072E2B] outline-none transition focus:border-[#8C6D2E] focus:ring-2 focus:ring-[#C8A253]/25";

export function RestockRequestModal({
  product,
  onClose,
}: RestockRequestModalProps) {
  const productLabel = `${product.brand} ${product.name}`;

  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  const canSubmit =
    customerName.trim().length > 0 && phone.trim().length > 0 && !submitting;

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setError("");

    if (!customerName.trim() || !phone.trim()) {
      setError("Please fill in your name and phone number.");
      return;
    }
    if (!validateBDPhone(phone.trim())) {
      setError("Enter a valid Bangladeshi phone number.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/restock-requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          customerName: customerName.trim(),
          phone: phone.trim(),
          email: email.trim(),
        }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error || "Could not submit your request. Try again.");
        return;
      }
      setSubmitted(true);
      toast.success("Restock request submitted.");
    } catch {
      setError("Could not submit your request. Check your connection.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="restock-title"
      onClick={() => {
        if (!submitting) onClose();
      }}
    >
      <div
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-[#F7F3EB] text-[#072E2B] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 bg-[var(--brand-bg)] px-6 py-5 text-brand-text">
          <div>
            <p className="text-[11px] font-medium tracking-[0.16em] text-brand-text">
              Restock Request
            </p>
            <h2 id="restock-title" className="mt-1 font-serif text-2xl">
              {submitted ? "Request Submitted" : "Request a Restock"}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close restock request"
            className="rounded-lg p-1.5 text-brand-text/70 transition hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {submitted ? (
          <div className="px-6 py-8 text-center">
            <CheckCircle2 className="mx-auto h-12 w-12 text-emerald-700" />
            <h3 className="mt-4 font-serif text-2xl">Request Submitted</h3>
            <p className="mt-2 text-sm leading-relaxed text-[#072E2B]/70">
              Thank you, {customerName.trim()}. Our concierge has your request
              for <strong>{productLabel}</strong> and will restock it as soon as
              possible.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 inline-flex h-11 items-center justify-center rounded-full bg-[var(--brand-bg)] px-7 text-xs font-semibold tracking-[0.14em] text-brand-text transition hover:bg-[var(--brand-bg)]"
            >
              Close
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4 px-6 py-6">
            <div>
              <label
                htmlFor="restock-product"
                className="block text-xs font-semibold text-[#072E2B]"
              >
                Product
              </label>
              <input
                id="restock-product"
                type="text"
                value={productLabel}
                readOnly
                aria-readonly="true"
                className="mt-1.5 h-11 w-full cursor-not-allowed rounded-lg border border-[#072E2B]/15 bg-[#072E2B]/5 px-3.5 text-sm text-[#072E2B]/75 outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="restock-name"
                className="block text-xs font-semibold text-[#072E2B]"
              >
                Your Name *
              </label>
              <input
                id="restock-name"
                type="text"
                required
                autoComplete="name"
                value={customerName}
                onChange={(event) => setCustomerName(event.target.value)}
                placeholder="e.g. Tanvir Ahmed"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="restock-phone"
                className="block text-xs font-semibold text-[#072E2B]"
              >
                Phone Number *
              </label>
              <input
                id="restock-phone"
                type="tel"
                inputMode="tel"
                required
                autoComplete="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                placeholder="01XXXXXXXXX"
                className={INPUT_CLASS}
              />
            </div>

            <div>
              <label
                htmlFor="restock-email"
                className="block text-xs font-semibold text-[#072E2B]"
              >
                Email (Optional)
              </label>
              <input
                id="restock-email"
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                className={INPUT_CLASS}
              />
            </div>

            {error && (
              <p role="alert" className="text-xs text-red-700">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={!canSubmit}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[#C8A253] px-6 text-xs font-semibold tracking-[0.16em] text-[#04211E] transition hover:bg-[#D6B36A] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send className="h-4 w-4" />
              <span>{submitting ? "Submitting..." : "Submit Request"}</span>
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
