"use client";

import { Suspense, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { PlusCircle, Search } from "lucide-react";
import { useAdmin } from "@/context/AdminContext";
import {
  OrderStatusBadge,
  PAYMENT_LABELS,
  PaymentStatusBadge,
  SOURCE_LABELS,
} from "@/components/admin/StatusBadge";
import { formatBDT } from "@/lib/utils";
import type { OrderSource, OrderStatus, PaymentMethod } from "@/types/store";

function OrdersListInner() {
  const { state } = useAdmin();
  const params = useSearchParams();

  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<OrderStatus | "all">(
    (params.get("status") as OrderStatus) || "all"
  );
  const [paymentFilter, setPaymentFilter] = useState<PaymentMethod | "all">("all");
  const [sourceFilter, setSourceFilter] = useState<OrderSource | "all">("all");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const orders = state?.orders ?? [];

  // PRD §4.8: New unseen orders highlighted at the top
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = orders.filter((ord) => {
      if (statusFilter !== "all" && ord.status !== statusFilter) return false;
      if (paymentFilter !== "all" && ord.paymentMethod !== paymentFilter)
        return false;
      if (sourceFilter !== "all" && ord.source !== sourceFilter) return false;
      if (dateFrom && ord.createdAt.slice(0, 10) < dateFrom) return false;
      if (dateTo && ord.createdAt.slice(0, 10) > dateTo) return false;
      if (q) {
        const hay = `${ord.orderNumber} ${ord.customerName} ${ord.phone} ${
          ord.bkashTxnId ?? ""
        } ${ord.items.map((i) => `${i.brand} ${i.productName}`).join(" ")}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    // Sort unseen orders first, then newest first
    return [...list].sort((a, b) => {
      if (a.seenByAdmin !== b.seenByAdmin) return a.seenByAdmin ? 1 : -1;
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [orders, query, statusFilter, paymentFilter, sourceFilter, dateFrom, dateTo]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#072E2B]/12 pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-[#072E2B] sm:text-4xl">
            Orders
          </h1>
          <p className="mt-1 text-xs text-[#072E2B]/65">
            Website, Facebook, Messenger, WhatsApp, and Phone orders in one unified
            queue. Opening a new order clears its alert badge.
          </p>
        </div>

        <Link
          href="/admin/orders/new"
          className="inline-flex h-10 items-center gap-2 rounded-lg bg-[var(--brand-bg)] px-4 text-xs font-semibold text-brand-text transition hover:bg-[var(--brand-bg)]"
        >
          <PlusCircle className="h-4 w-4" />
          <span>Create Order</span>
        </Link>
      </div>

      {/* Filters Bar (PRD §4.6) */}
      <div className="grid gap-3 rounded-xl border border-[#072E2B]/12 bg-white p-4 sm:grid-cols-2 lg:grid-cols-6">
        <div className="relative lg:col-span-2">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#072E2B]/45" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search order #, name, phone, TrxID..."
            className="h-9 w-full rounded-lg border border-[#072E2B]/18 bg-[#F7F3EB]/40 pl-9 pr-3 text-xs focus:border-[#072E2B] focus:bg-white focus:outline-none"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as OrderStatus | "all")}
          className="h-9 rounded-lg border border-[#072E2B]/18 bg-white px-2.5 text-xs text-[#072E2B] focus:border-[#072E2B] focus:outline-none"
        >
          <option value="all">All Statuses</option>
          <option value="pending">Pending</option>
          <option value="confirmed">Confirmed</option>
          <option value="shipped">Shipped</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
          <option value="refunded">Refunded</option>
        </select>

        <select
          aria-label="Filter by payment method"
          value={paymentFilter}
          onChange={(e) =>
            setPaymentFilter(e.target.value as PaymentMethod | "all")
          }
          className="h-9 rounded-lg border border-[#072E2B]/18 bg-white px-2.5 text-xs text-[#072E2B] focus:border-[#072E2B] focus:outline-none"
        >
          <option value="all">All Payments</option>
          <option value="cod">Cash on Delivery</option>
          <option value="bkash">bKash</option>
          <option value="other">Other</option>
        </select>

        <select
          aria-label="Filter by source"
          value={sourceFilter}
          onChange={(e) =>
            setSourceFilter(e.target.value as OrderSource | "all")
          }
          className="h-9 rounded-lg border border-[#072E2B]/18 bg-white px-2.5 text-xs text-[#072E2B] focus:border-[#072E2B] focus:outline-none"
        >
          <option value="all">All Sources</option>
          <option value="website">Website</option>
          <option value="facebook">Facebook</option>
          <option value="messenger">Messenger</option>
          <option value="whatsapp">WhatsApp</option>
          <option value="phone">Phone</option>
          <option value="other">Other</option>
        </select>

        <div className="flex gap-1.5">
          <input
            type="date"
            aria-label="From date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            className="h-9 w-1/2 rounded-lg border border-[#072E2B]/18 bg-white px-2 text-[11px] focus:border-[#072E2B] focus:outline-none"
          />
          <input
            type="date"
            aria-label="To date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            className="h-9 w-1/2 rounded-lg border border-[#072E2B]/18 bg-white px-2 text-[11px] focus:border-[#072E2B] focus:outline-none"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="overflow-hidden rounded-xl border border-[#072E2B]/12 bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-[#072E2B]/12 bg-[#F7F3EB]/70 text-[#072E2B]/65">
                <th className="px-4 py-3 font-semibold">Order</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Customer</th>
                <th className="px-4 py-3 font-semibold">Items</th>
                <th className="px-4 py-3 font-semibold">Source</th>
                <th className="px-4 py-3 font-semibold">Payment</th>
                <th className="px-4 py-3 text-right font-semibold">Total</th>
                <th className="px-4 py-3 font-semibold">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#072E2B]/8">
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="px-4 py-12 text-center text-sm text-[#072E2B]/55"
                  >
                    No orders match your filters.
                  </td>
                </tr>
              ) : (
                filtered.map((ord) => {
                  const isUnseen = !ord.seenByAdmin;
                  return (
                    <tr
                      key={ord.id}
                      className={`transition hover:bg-[#F7F3EB]/80 ${
                        isUnseen ? "bg-amber-50/75" : ""
                      }`}
                    >
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <Link
                          href={`/admin/orders/${ord.id}`}
                          className="inline-flex items-center gap-2 font-mono font-semibold text-[#072E2B] hover:underline"
                        >
                          {isUnseen && (
                            <span className="rounded bg-red-600 px-1.5 py-0.5 font-sans text-[9px] font-bold uppercase text-white">
                              New
                            </span>
                          )}
                          <span>{ord.orderNumber}</span>
                        </Link>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap text-[#072E2B]/65">
                        {new Date(ord.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </td>
                      <td className="px-4 py-3.5">
                        <Link
                          href={`/admin/orders/${ord.id}`}
                          className="block font-medium text-[#072E2B] hover:underline"
                        >
                          {ord.customerName}
                        </Link>
                        <span className="text-[11px] text-[#072E2B]/55">
                          {ord.phone}
                        </span>
                      </td>
                      <td className="max-w-[240px] px-4 py-3.5 text-[#072E2B]/75">
                        <span className="line-clamp-1">
                          {ord.items
                            .map((i) => `${i.productName} ${i.size}ml ×${i.quantity}`)
                            .join(", ")}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <span className="rounded bg-[#072E2B]/8 px-2 py-0.5 text-[11px] font-medium text-[#072E2B]">
                          {SOURCE_LABELS[ord.source]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span className="font-medium text-[#072E2B]">
                            {PAYMENT_LABELS[ord.paymentMethod]}
                          </span>
                          <PaymentStatusBadge status={ord.paymentStatus} />
                        </div>
                      </td>
                      <td className="px-4 py-3.5 text-right font-semibold tabular-nums text-[#072E2B]">
                        {formatBDT(ord.total)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <OrderStatusBadge status={ord.status} />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function AdminOrdersPage() {
  return (
    <Suspense fallback={<div className="py-12 text-sm">Loading orders...</div>}>
      <OrdersListInner />
    </Suspense>
  );
}
