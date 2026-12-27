"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Phone,
  Printer,
  Smartphone,
  User,
} from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import {
  OrderStatusBadge,
  PAYMENT_LABELS,
  PaymentStatusBadge,
  SOURCE_LABELS,
} from "@/components/admin/StatusBadge";
import { formatBDT } from "@/lib/utils";
import type { OrderStatus, PaymentStatus } from "@/types/store";

const ALL_STATUSES: OrderStatus[] = [
  "pending",
  "confirmed",
  "shipped",
  "delivered",
  "cancelled",
  "refunded",
];

const ALL_PAYMENT_STATUSES: PaymentStatus[] = [
  "unpaid",
  "awaiting_verification",
  "paid",
];

export default function AdminOrderDetailPage() {
  const params = useParams<{ id: string }>();
  const { state, refresh } = useAdmin();
  const order = state?.orders.find((o) => o.id === params.id);

  const [saving, setSaving] = useState(false);

  // PRD §4.8: Opening an order clears its unseen status automatically
  useEffect(() => {
    if (!order || order.seenByAdmin) return;
    fetch(`/api/admin/orders/${order.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ seenByAdmin: true }),
    })
      .then(() => refresh())
      .catch(() => {});
  }, [order, refresh]);

  if (!order) {
    return (
      <div className="space-y-4">
        <Link
          href="/admin/orders"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-bg hover:underline"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Orders
        </Link>
        <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-10 text-center">
          <p className="font-serif text-2xl text-brand-bg">Order not found</p>
        </div>
      </div>
    );
  }

  const updateOrder = async (patch: {
    status?: OrderStatus;
    paymentStatus?: PaymentStatus;
  }) => {
    setSaving(true);
    try {
      const res = await fetch(`/api/admin/orders/${order.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        toast.error("Failed to update order.");
        return;
      }
      await refresh();
      toast.success("Order updated");
    } finally {
      setSaving(false);
    }
  };

  const productRevenue = Math.max(0, order.subtotal - order.discount);
  const totalCost = order.items.reduce(
    (sum, i) => sum + (i.costPrice ?? 0) * i.quantity,
    0
  );
  const estProfit = productRevenue - totalCost;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-brand-bg/[0.12] pb-5">
        <div>
          <Link
            href="/admin/orders"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-bg/65 hover:text-brand-bg"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Back to Orders</span>
          </Link>
          <div className="mt-2 flex flex-wrap items-center gap-3">
            <h1 className="font-serif text-3xl font-normal text-brand-bg">
              {order.orderNumber}
            </h1>
            <OrderStatusBadge status={order.status} />
            <PaymentStatusBadge status={order.paymentStatus} />
          </div>
          <p className="mt-1 text-xs text-brand-bg/60">
            Placed{" "}
            {new Date(order.createdAt).toLocaleString("en-GB", {
              dateStyle: "medium",
              timeStyle: "short",
            })}{" "}
            · Source: <strong>{SOURCE_LABELS[order.source]}</strong> · Created
            by {order.createdBy}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/admin/orders/${order.id}/receipt`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center gap-2 rounded-lg border border-brand-bg/20 bg-white px-4 text-xs font-semibold text-brand-bg transition hover:border-brand-accent hover:bg-[#F7F3EB]"
          >
            <Printer className="h-4 w-4" />
            <span>Print Receipt</span>
          </a>

          {/* One-Click bKash Verification Button (PRD §4.6) */}
          {order.paymentMethod === "bkash" &&
            order.paymentStatus === "awaiting_verification" && (
              <button
                type="button"
                disabled={saving}
                onClick={() =>
                  updateOrder({
                    paymentStatus: "paid",
                    status: order.status === "pending" ? "confirmed" : order.status,
                  })
                }
                className="inline-flex h-10 items-center gap-2 rounded-lg bg-emerald-800 px-4 text-xs font-semibold text-white transition hover:bg-emerald-900 disabled:opacity-60"
              >
                <CheckCircle2 className="h-4 w-4" />
                <span>Verify bKash Payment &amp; Mark Paid</span>
              </button>
            )}
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Items & Pricing */}
        <div className="space-y-6 lg:col-span-8">
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6">
            <h2 className="font-serif text-2xl text-brand-bg">Order Items</h2>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-brand-bg/[0.12] text-brand-bg/55">
                    <th className="py-2.5">Perfume</th>
                    <th className="py-2.5">Size</th>
                    <th className="py-2.5 text-right">Qty</th>
                    <th className="py-2.5 text-right">Unit Price</th>
                    <th className="py-2.5 text-right">Cost Snapshot</th>
                    <th className="py-2.5 text-right">Line Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                  {order.items.map((item) => (
                    <tr key={item.id}>
                      <td className="py-3">
                        <p className="font-medium text-brand-bg">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-brand-accent-dark">{item.brand}</p>
                      </td>
                      <td className="py-3 font-medium">{item.size} ml</td>
                      <td className="py-3 text-right">{item.quantity}</td>
                      <td className="py-3 text-right">
                        {formatBDT(item.unitPrice)}
                      </td>
                      <td className="py-3 text-right text-brand-bg/60">
                        {formatBDT(item.costPrice)}
                      </td>
                      <td className="py-3 text-right font-semibold text-brand-bg">
                        {formatBDT(item.unitPrice * item.quantity)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="mt-5 ml-auto max-w-xs space-y-2 border-t border-brand-bg/[0.12] pt-4 text-xs tabular-nums">
              <div className="flex justify-between text-brand-bg/75">
                <span>Product Subtotal</span>
                <span>{formatBDT(order.subtotal)}</span>
              </div>
              {order.discount > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Order Discount</span>
                  <span>-{formatBDT(order.discount)}</span>
                </div>
              )}
              <div className="flex justify-between text-brand-bg/75">
                <span>Delivery Charge</span>
                <span>{formatBDT(order.deliveryCharge)}</span>
              </div>
              <div className="flex justify-between border-t border-brand-bg/[0.12] pt-2 text-base font-semibold text-brand-bg">
                <span>Customer Total</span>
                <span>{formatBDT(order.total)}</span>
              </div>
              <div className="flex justify-between pt-1 text-[11px] font-semibold text-emerald-800">
                <span>Profit (Product Rev − Cost Snapshot)</span>
                <span>{formatBDT(estProfit)}</span>
              </div>
            </div>
          </div>

          {/* bKash Verification Details */}
          {order.paymentMethod === "bkash" && (
            <div className="rounded-xl border border-brand-accent/40 bg-brand-bg p-6 text-brand-text">
              <div className="flex items-center gap-2 text-brand-text">
                <Smartphone className="h-4 w-4" />
                <h2 className="font-serif text-xl">
                  bKash Manual Transfer Details
                </h2>
              </div>
              <div className="mt-4 grid gap-4 text-xs sm:grid-cols-3">
                <div>
                  <p className="text-brand-text/55">Sender Phone Number</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-brand-text">
                    {order.bkashSenderNumber || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-brand-text/55">Transaction ID (TrxID)</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-brand-text">
                    {order.bkashTxnId || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-brand-text/55">Amount Expected</p>
                  <p className="mt-1 font-mono text-sm font-semibold text-brand-text">
                    {formatBDT(order.total)}
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right: Workflow Controls & Customer Info */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl text-brand-bg">
              Workflow Controls
            </h2>

            <div>
              <label
                htmlFor="order-status-select"
                className="block text-xs font-semibold text-brand-bg"
              >
                Order Status
              </label>
              <select
                id="order-status-select"
                disabled={saving}
                value={order.status}
                onChange={(e) =>
                  updateOrder({ status: e.target.value as OrderStatus })
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/50 px-3 text-sm font-medium text-brand-bg focus:border-brand-bg focus:outline-none"
              >
                {ALL_STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s.charAt(0).toUpperCase() + s.slice(1)}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-[11px] text-brand-bg/55">
                Only orders marked <strong>Delivered</strong> count toward
                revenue and profit analytics.
              </p>
            </div>

            <div>
              <label
                htmlFor="payment-status-select"
                className="block text-xs font-semibold text-brand-bg"
              >
                Payment Status ({PAYMENT_LABELS[order.paymentMethod]})
              </label>
              <select
                id="payment-status-select"
                disabled={saving}
                value={order.paymentStatus}
                onChange={(e) =>
                  updateOrder({
                    paymentStatus: e.target.value as PaymentStatus,
                  })
                }
                className="mt-1.5 h-10 w-full rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/50 px-3 text-sm font-medium text-brand-bg focus:border-brand-bg focus:outline-none"
              >
                {ALL_PAYMENT_STATUSES.map((ps) => (
                  <option key={ps} value={ps}>
                    {ps === "awaiting_verification"
                      ? "Awaiting verification"
                      : ps.charAt(0).toUpperCase() + ps.slice(1)}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-3 text-sm">
            <h2 className="font-serif text-2xl text-brand-bg">Customer</h2>
            <div className="flex items-center gap-2.5 text-brand-bg">
              <User className="h-4 w-4 text-brand-accent-dark" />
              <span className="font-medium">{order.customerName}</span>
            </div>
            <div className="flex items-center gap-2.5 text-brand-bg/80">
              <Phone className="h-4 w-4 text-brand-accent-dark" />
              <span>{order.phone}</span>
            </div>
            <div className="flex items-start gap-2.5 text-brand-bg/80">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-brand-accent-dark" />
              <div>
                <p>{order.address}</p>
                <p className="mt-0.5 text-xs text-brand-accent-dark">
                  {order.deliveryArea === "inside_dhaka"
                    ? "Inside Dhaka"
                    : "Outside Dhaka"}
                </p>
              </div>
            </div>
            {order.note && (
              <div className="rounded-lg bg-[#F7F3EB] p-3 text-xs text-brand-bg/80">
                <span className="font-semibold">Note:</span> {order.note}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
