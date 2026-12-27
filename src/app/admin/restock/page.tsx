"use client";

import { useState } from "react";
import Link from "next/link";
import { Inbox, Mail, PackageCheck, Phone, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import type { RestockStatus } from "@/types/store";

const STATUS_OPTIONS: { value: RestockStatus; label: string }[] = [
  { value: null, label: "-" },
  { value: "restocked", label: "Restocked" },
  { value: "not_restocked", label: "Not restocked" },
];

function formatRequestedAt(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function AdminRestockPage() {
  const { state, refresh } = useAdmin();
  const [pendingStatuses, setPendingStatuses] = useState<
    Record<string, { status: RestockStatus }>
  >({});
  const [clearing, setClearing] = useState(false);

  const requests = state?.restockRequests ?? [];
  const products = state?.products ?? [];

  const statusFor = (requestId: string, current: RestockStatus): RestockStatus =>
    pendingStatuses[requestId]
      ? pendingStatuses[requestId].status
      : current;

  const pendingCount = requests.filter(
    (r) => statusFor(r.id, r.status) === null
  ).length;
  const restockedCount = requests.filter(
    (r) => statusFor(r.id, r.status) === "restocked"
  ).length;
  const notRestockedCount = requests.filter(
    (r) => statusFor(r.id, r.status) === "not_restocked"
  ).length;

  const clearPending = (id: string) =>
    setPendingStatuses((prev) => {
      if (!prev[id]) return prev;
      const next = { ...prev };
      delete next[id];
      return next;
    });

  const updateStatus = async (id: string, status: RestockStatus) => {
    setPendingStatuses((prev) => ({ ...prev, [id]: { status } }));
    try {
      const res = await fetch(`/api/admin/restock-requests/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Failed to update the request.");
        return;
      }
      await refresh();
      toast.success("Restock request updated.");
    } catch {
      toast.error("Could not reach the server. Try again.");
    } finally {
      clearPending(id);
    }
  };

  const clearAll = async () => {
    if (requests.length === 0 || clearing) return;
    if (
      !window.confirm(
        "Delete all restock requests? This removes them from the website and the database and cannot be undone."
      )
    ) {
      return;
    }

    setClearing(true);
    try {
      const res = await fetch("/api/admin/restock-requests", {
        method: "DELETE",
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        toast.error(json.error || "Failed to clear restock requests.");
        return;
      }
      const json = (await res.json()) as { count?: number };
      const cleared = json.count ?? requests.length;
      await refresh();
      toast.success(
        `Cleared ${cleared} restock request${cleared === 1 ? "" : "s"}.`
      );
    } catch {
      toast.error("Could not reach the server. Try again.");
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-bg/[0.12] pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-brand-bg sm:text-4xl">
            Restock Requests
          </h1>
          <p className="mt-1 text-xs text-brand-bg/65">
            Customers asking to be notified when an out-of-stock fragrance
            returns.
          </p>
        </div>

        <div className="mb-1 flex flex-wrap items-center gap-2 text-[11px] font-semibold">
          <span className="rounded-full border border-brand-bg/15 bg-white px-3 py-1.5 text-brand-bg/70">
            {requests.length} total
          </span>
          <span className="rounded-full border border-brand-accent/40 bg-[#F7F3EB] px-3 py-1.5 text-brand-accent-dark">
            {pendingCount} pending
          </span>
          <span className="rounded-full border border-emerald-700/20 bg-emerald-50 px-3 py-1.5 text-emerald-800">
            {restockedCount} restocked
          </span>
          <span className="rounded-full border border-red-700/20 bg-red-50 px-3 py-1.5 text-red-700">
            {notRestockedCount} not restocked
          </span>
          <button
            type="button"
            onClick={() => void clearAll()}
            disabled={requests.length === 0 || clearing}
            aria-label="Clear all restock requests"
            className="inline-flex h-7 items-center gap-1 rounded-full bg-red-600 px-2.5 text-[10px] font-bold tracking-[0.06em] text-white transition hover:bg-red-700 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Trash2 className="h-3 w-3" />
            <span>{clearing ? "Clearing..." : "Clear"}</span>
          </button>
        </div>
      </div>

      {requests.length === 0 ? (
        <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-10 text-center">
          <Inbox className="mx-auto h-8 w-8 text-brand-bg/30" />
          <p className="mt-3 font-serif text-2xl text-brand-bg">
            No restock requests yet
          </p>
          <p className="mt-1 text-xs text-brand-bg/60">
            Requests submitted from out-of-stock product pages will appear here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((request) => {
            const product = products.find((p) => p.id === request.productId);
            const effectiveStatus = statusFor(request.id, request.status);
            const tint =
              effectiveStatus === "restocked"
                ? "border-emerald-700/25 bg-emerald-50/80"
                : effectiveStatus === "not_restocked"
                  ? "border-red-700/25 bg-red-50/80"
                  : "border-brand-bg/[0.12] bg-white";

            return (
              <div
                key={request.id}
                className={`rounded-xl border p-5 transition-colors ${tint}`}
              >
                <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 space-y-3">
                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-brand-accent-dark">
                        Requested fragrance
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {effectiveStatus === null && (
                          <span className="rounded bg-red-600 px-1.5 py-0.5 text-[9px] font-bold uppercase tracking-wide text-white">
                            New
                          </span>
                        )}
                        {product ? (
                          <Link
                            href={`/product/${product.slug}`}
                            target="_blank"
                            className="inline-flex items-center gap-1.5 font-serif text-xl text-brand-bg transition hover:text-brand-accent-dark"
                          >
                            {request.productName}
                          </Link>
                        ) : (
                          <p className="font-serif text-xl text-brand-bg">
                            {request.productName}
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-sm text-brand-bg/80">
                      <span className="font-medium text-brand-bg">
                        {request.customerName}
                      </span>
                      <a
                        href={`tel:${request.phone}`}
                        className="inline-flex items-center gap-1.5 transition hover:text-brand-bg"
                      >
                        <Phone className="h-3.5 w-3.5 text-brand-accent-dark" />
                        {request.phone}
                      </a>
                      {request.email && (
                        <a
                          href={`mailto:${request.email}`}
                          className="inline-flex min-w-0 items-center gap-1.5 transition hover:text-brand-bg"
                        >
                          <Mail className="h-3.5 w-3.5 shrink-0 text-brand-accent-dark" />
                          <span className="truncate">{request.email}</span>
                        </a>
                      )}
                    </div>

                    <p className="text-[11px] text-brand-bg/50">
                      Requested {formatRequestedAt(request.createdAt)}
                    </p>
                  </div>

                  <div className="w-full shrink-0 lg:w-52">
                    <label
                      htmlFor={`restock-status-${request.id}`}
                      className="block text-xs font-semibold text-brand-bg"
                    >
                      Restock Status
                    </label>
                    <select
                      id={`restock-status-${request.id}`}
                      value={
                        pendingStatuses[request.id]
                          ? pendingStatuses[request.id].status ?? ""
                          : request.status ?? ""
                      }
                      disabled={Boolean(pendingStatuses[request.id])}
                      onChange={(e) => {
                        const value = e.target.value;
                        void updateStatus(
                          request.id,
                          value === "restocked"
                            ? "restocked"
                            : value === "not_restocked"
                              ? "not_restocked"
                              : null
                        );
                      }}
                      className="mt-1.5 h-10 w-full rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/60 px-3 text-sm font-medium text-brand-bg focus:border-brand-bg focus:outline-none disabled:opacity-50"
                    >
                      {STATUS_OPTIONS.map((option) => (
                        <option key={option.label} value={option.value ?? ""}>
                          {option.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 inline-flex items-center gap-1 text-[10px] text-brand-bg/50">
                      <PackageCheck className="h-3 w-3" />
                      Mark restocked once it is back in stock.
                    </p>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
