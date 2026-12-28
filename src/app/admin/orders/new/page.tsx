"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus, Search, Trash2, UserCheck } from "lucide-react";
import { toast } from "sonner";
import { useAdmin } from "@/context/AdminContext";
import { formatBDT, getEffectivePrice } from "@/lib/utils";
import { resolveOfferForProduct } from "@/lib/offers";
import type {
  VariantSize,
  DeliveryArea,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/types/store";

interface DraftLine {
  productId: string;
  productName: string;
  brand: string;
  size: VariantSize;
  quantity: number;
  unitPrice: number;
  costPrice: number;
}

export default function AdminCreateOrderPage() {
  const router = useRouter();
  const { state, refresh } = useAdmin();

  const products = state?.products ?? [];
  const orders = state?.orders ?? [];
  const settings = state?.settings;
  const offers = state?.offers ?? [];
  const productCollections = state?.productCollections ?? [];

  const [perfumeQuery, setPerfumeQuery] = useState("");
  const [lines, setLines] = useState<DraftLine[]>([]);

  const [customerSearch, setCustomerSearch] = useState("");
  const [customerName, setCustomerName] = useState("");
  const [phone, setPhone] = useState("");
  const [deliveryArea, setDeliveryArea] =
    useState<DeliveryArea>("inside_dhaka");
  const [address, setAddress] = useState("");
  const [note, setNote] = useState("");

  const [source, setSource] = useState<OrderSource>("facebook");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("cod");
  const [paymentStatus, setPaymentStatus] = useState<PaymentStatus>("unpaid");
  const [bkashSenderNumber, setBkashSenderNumber] = useState("");
  const [bkashTxnId, setBkashTxnId] = useState("");
  const [status, setStatus] = useState<OrderStatus>("confirmed");

  const [discount, setDiscount] = useState<string>("0");
  const [deliveryOverride, setDeliveryOverride] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  // Returning customers lookup by name or phone (PRD §4.7)
  const returningCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    if (!q) return [];
    const seen = new Map<
      string,
      {
        customerName: string;
        phone: string;
        deliveryArea: DeliveryArea;
        address: string;
      }
    >();
    for (const ord of orders) {
      const key = ord.phone.replace(/\D/g, "");
      if (seen.has(key)) continue;
      if (
        ord.customerName.toLowerCase().includes(q) ||
        ord.phone.toLowerCase().includes(q)
      ) {
        seen.set(key, {
          customerName: ord.customerName,
          phone: ord.phone,
          deliveryArea: ord.deliveryArea,
          address: ord.address,
        });
      }
    }
    return [...seen.values()].slice(0, 5);
  }, [customerSearch, orders]);

  const perfumeMatches = useMemo(() => {
    const q = perfumeQuery.trim().toLowerCase();
    if (!q) return products.slice(0, 6);
    return products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.brand.toLowerCase().includes(q)
      )
      .slice(0, 8);
  }, [perfumeQuery, products]);

  const addProductLine = (productId: string, size?: VariantSize) => {
    const prod = products.find((p) => p.id === productId);
    if (!prod || prod.variants.length === 0) return;
    const variant =
      (size ? prod.variants.find((v) => v.size === size) : undefined) ??
      prod.variants[0];
    const offer = resolveOfferForProduct(
      prod.id,
      productCollections
        .filter((pc) => pc.productId === prod.id)
        .map((pc) => pc.collectionId),
      offers
    );
    setLines((prev) => [
      ...prev,
      {
        productId: prod.id,
        productName: prod.name,
        brand: prod.brand,
        size: variant.size,
        quantity: 1,
        unitPrice: getEffectivePrice(variant, offer),
        costPrice: variant.costPrice ?? 0,
      },
    ]);
    setPerfumeQuery("");
  };

  const updateLineSize = (idx: number, nextSize: VariantSize) => {
    setLines((prev) =>
      prev.map((line, i) => {
        if (i !== idx) return line;
        const prod = products.find((p) => p.id === line.productId);
        const variant = prod?.variants.find((v) => v.size === nextSize);
        const offer = prod
          ? resolveOfferForProduct(
              prod.id,
              productCollections
                .filter((pc) => pc.productId === prod.id)
                .map((pc) => pc.collectionId),
              offers
            )
          : null;
        return {
          ...line,
          size: nextSize,
          unitPrice: variant
            ? getEffectivePrice(variant, offer)
            : line.unitPrice,
          costPrice: variant?.costPrice ?? line.costPrice,
        };
      })
    );
  };

  const defaultDelivery =
    deliveryArea === "inside_dhaka"
      ? settings?.deliveryInsideDhaka ?? 80
      : settings?.deliveryOutsideDhaka ?? 130;
  const effectiveDelivery =
    deliveryOverride.trim() !== ""
      ? Math.max(0, Number(deliveryOverride) || 0)
      : defaultDelivery;
  const subtotal = lines.reduce((s, l) => s + l.unitPrice * l.quantity, 0);
  const discountNum = Math.max(0, Number(discount) || 0);
  const total = Math.max(0, subtotal - discountNum + effectiveDelivery);
  const costTotal = lines.reduce((s, l) => s + l.costPrice * l.quantity, 0);
  const estProfit = Math.max(0, subtotal - discountNum) - costTotal;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lines.length === 0) {
      toast.error("Add at least one product to this order.");
      return;
    }
    if (!customerName.trim() || !phone.trim() || !address.trim()) {
      toast.error("Please fill in customer name, phone, and address.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/admin/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          customerName,
          phone,
          deliveryArea,
          address,
          note,
          source,
          paymentMethod,
          paymentStatus,
          bkashSenderNumber:
            paymentMethod === "bkash" ? bkashSenderNumber : null,
          bkashTxnId: paymentMethod === "bkash" ? bkashTxnId : null,
          status,
          discount: discountNum,
          deliveryChargeOverride:
            deliveryOverride.trim() !== "" ? effectiveDelivery : null,
          items: lines.map((l) => ({
            productId: l.productId,
            size: l.size,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
          })),
        }),
      });
      const data = (await res.json()) as { order?: { id: string; orderNumber: string }; error?: string };
      if (!res.ok || !data.order) {
        toast.error(data.error || "Could not create order.");
        return;
      }
      await refresh();
      toast.success(`Created order ${data.order.orderNumber}`);
      router.push(`/admin/orders/${data.order.id}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6">
      <div className="border-b border-brand-bg/[0.12] pb-5">
        <h1 className="font-serif text-3xl font-normal text-brand-bg sm:text-4xl">
          Create Order
        </h1>
        <p className="mt-1 text-xs text-brand-bg/65">
          Log Facebook, Messenger, WhatsApp, or Phone orders directly into the
          single source of truth with chat-adjusted pricing and automatic cost
          snapshots.
        </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Left: Product Lines & Customer Info */}
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Product Picker */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6">
            <h2 className="font-serif text-2xl text-brand-bg">
              1. Products &amp; Sizes
            </h2>

            <div className="relative mt-4">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-brand-bg/45" />
              <input
                type="search"
                value={perfumeQuery}
                onChange={(e) => setPerfumeQuery(e.target.value)}
                placeholder="Search product or brand to add..."
                className="h-10 w-full rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/40 pl-9 pr-3 text-sm focus:border-brand-bg focus:bg-white focus:outline-none"
              />
            </div>

            <div className="mt-3 grid gap-2 sm:grid-cols-2">
              {perfumeMatches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => addProductLine(p.id)}
                  className="flex items-center justify-between rounded-lg border border-brand-bg/10 bg-[#F7F3EB]/50 px-3 py-2 text-left text-xs transition hover:border-brand-accent hover:bg-white"
                >
                  <span className="truncate">
                    <strong className="text-brand-bg">{p.name}</strong>{" "}
                    <span className="text-brand-bg/55">· {p.brand}</span>
                  </span>
                  <Plus className="h-3.5 w-3.5 shrink-0 text-brand-accent-dark" />
                </button>
              ))}
            </div>

            {/* Added Lines Table */}
            {lines.length > 0 && (
              <div className="mt-5 overflow-x-auto border-t border-brand-bg/[0.12] pt-4">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-bg/10 text-brand-bg/55">
                      <th className="py-2">Product</th>
                      <th className="py-2">Size</th>
                      <th className="py-2">Qty</th>
                      <th className="py-2">Unit Price (৳)</th>
                      <th className="py-2 text-right">Line Total</th>
                      <th className="py-2" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-bg/[0.08]">
                    {lines.map((line, idx) => (
                      <tr key={`${line.productId}-${idx}`}>
                        <td className="py-2.5 pr-2">
                          <p className="font-medium text-brand-bg">
                            {line.productName}
                          </p>
                          <p className="text-[10px] text-brand-bg/55">
                            {line.brand} · Cost snapshot {formatBDT(line.costPrice)}
                          </p>
                        </td>
                        <td className="py-2.5 pr-2">
                          <select
                            value={line.size}
                            onChange={(e) =>
                              updateLineSize(idx, e.target.value)
                            }
                            className="h-8 rounded border border-brand-bg/20 bg-white px-2 text-xs"
                          >
                            {products
                              .find((p) => p.id === line.productId)
                              ?.variants.map((variant) => (
                                <option
                                  key={variant.size}
                                  value={variant.size}
                                >
                                  {variant.size}
                                </option>
                              ))}
                          </select>
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="number"
                            min={1}
                            max={50}
                            value={line.quantity}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        quantity: Math.max(
                                          1,
                                          Number(e.target.value) || 1
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="h-8 w-16 rounded border border-brand-bg/20 px-2 text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 pr-2">
                          <input
                            type="number"
                            min={0}
                            value={line.unitPrice}
                            onChange={(e) =>
                              setLines((prev) =>
                                prev.map((x, i) =>
                                  i === idx
                                    ? {
                                        ...x,
                                        unitPrice: Math.max(
                                          0,
                                          Number(e.target.value) || 0
                                        ),
                                      }
                                    : x
                                )
                              )
                            }
                            className="h-8 w-24 rounded border border-brand-bg/20 px-2 text-xs tabular-nums"
                          />
                        </td>
                        <td className="py-2.5 text-right font-semibold tabular-nums">
                          {formatBDT(line.unitPrice * line.quantity)}
                        </td>
                        <td className="py-2.5 pl-2 text-right">
                          <button
                            type="button"
                            onClick={() =>
                              setLines((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 text-brand-bg/45 hover:text-red-700"
                            aria-label="Remove line"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* 2. Customer Details + Returning Customer Autofill */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-serif text-2xl text-brand-bg">
                2. Customer Details
              </h2>
              <div className="relative w-full sm:w-64">
                <UserCheck className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-brand-accent-dark" />
                <input
                  type="search"
                  value={customerSearch}
                  onChange={(e) => setCustomerSearch(e.target.value)}
                  placeholder="Auto-fill returning customer..."
                  className="h-9 w-full rounded-lg border border-brand-accent/50 bg-[#F7F3EB]/50 pl-8 pr-3 text-xs focus:border-brand-bg focus:bg-white focus:outline-none"
                />
                {returningCustomers.length > 0 && (
                  <div className="absolute right-0 top-10 z-20 w-full rounded-lg border border-brand-bg/15 bg-white shadow-xl">
                    {returningCustomers.map((c) => (
                      <button
                        key={c.phone}
                        type="button"
                        onClick={() => {
                          setCustomerName(c.customerName);
                          setPhone(c.phone);
                          setDeliveryArea(c.deliveryArea);
                          setAddress(c.address);
                          setCustomerSearch("");
                          toast.success(`Filled returning customer: ${c.customerName}`);
                        }}
                        className="block w-full border-b border-brand-bg/[0.08] px-3 py-2 text-left text-xs last:border-0 hover:bg-[#F7F3EB]"
                      >
                        <p className="font-semibold text-brand-bg">
                          {c.customerName}
                        </p>
                        <p className="text-[11px] text-brand-bg/60">
                          {c.phone} · {c.address}
                        </p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-semibold">
                  Customer Name *
                </label>
                <input
                  type="text"
                  required
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm focus:border-brand-bg focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="01XXXXXXXXX"
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm focus:border-brand-bg focus:outline-none"
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="block text-xs font-semibold">
                  Delivery Area
                </label>
                <select
                  value={deliveryArea}
                  onChange={(e) =>
                    setDeliveryArea(e.target.value as DeliveryArea)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-sm"
                >
                  <option value="inside_dhaka">
                    Inside Dhaka ({formatBDT(settings?.deliveryInsideDhaka ?? 80)})
                  </option>
                  <option value="outside_dhaka">
                    Outside Dhaka ({formatBDT(settings?.deliveryOutsideDhaka ?? 130)})
                  </option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold">
                  Full Delivery Address *
                </label>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm focus:border-brand-bg focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold">
                Order Note (Optional)
              </label>
              <input
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Chat reference or delivery instructions..."
                className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 px-3 text-sm focus:border-brand-bg focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Right: Channel, Payment & Pricing Overrides */}
        <div className="space-y-6 lg:col-span-4">
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl text-brand-bg">
              3. Channel &amp; Payment
            </h2>

            <div>
              <label className="block text-xs font-semibold">Order Source</label>
              <select
                value={source}
                onChange={(e) => setSource(e.target.value as OrderSource)}
                className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-sm"
              >
                <option value="facebook">Facebook</option>
                <option value="messenger">Messenger</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="phone">Phone</option>
                <option value="website">Website</option>
                <option value="other">Other</option>
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold">Payment</label>
                <select
                  value={paymentMethod}
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as PaymentMethod)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-sm"
                >
                  <option value="cod">Cash on Delivery</option>
                  <option value="bkash">bKash</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Payment Status
                </label>
                <select
                  value={paymentStatus}
                  onChange={(e) =>
                    setPaymentStatus(e.target.value as PaymentStatus)
                  }
                  className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-2.5 text-sm"
                >
                  <option value="unpaid">Unpaid</option>
                  <option value="awaiting_verification">Awaiting</option>
                  <option value="paid">Paid</option>
                </select>
              </div>
            </div>

            {paymentMethod === "bkash" && (
              <div className="grid gap-3 rounded-lg bg-[#F7F3EB] p-3">
                <div>
                  <label className="block text-[11px] font-semibold">
                    bKash Sender Number
                  </label>
                  <input
                    type="tel"
                    value={bkashSenderNumber}
                    onChange={(e) => setBkashSenderNumber(e.target.value)}
                    placeholder="01XXXXXXXXX"
                    className="mt-1 h-9 w-full rounded border border-brand-bg/20 bg-white px-2.5 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold">
                    bKash TrxID
                  </label>
                  <input
                    type="text"
                    value={bkashTxnId}
                    onChange={(e) => setBkashTxnId(e.target.value.toUpperCase())}
                    placeholder="e.g. BK9X22LM1"
                    className="mt-1 h-9 w-full rounded border border-brand-bg/20 bg-white px-2.5 font-mono text-xs uppercase"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold">Initial Status</label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="mt-1 h-10 w-full rounded-lg border border-brand-bg/20 bg-white px-3 text-sm"
              >
                <option value="pending">Pending</option>
                <option value="confirmed">Confirmed</option>
                <option value="shipped">Shipped</option>
                <option value="delivered">Delivered</option>
              </select>
            </div>
          </div>

          {/* Pricing Overrides & Total */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 space-y-4">
            <h2 className="font-serif text-2xl text-brand-bg">4. Pricing</h2>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold">
                  Order Discount (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={discount}
                  onChange={(e) => setDiscount(e.target.value)}
                  className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 px-2.5 text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold">
                  Delivery Override (৳)
                </label>
                <input
                  type="number"
                  min={0}
                  value={deliveryOverride}
                  onChange={(e) => setDeliveryOverride(e.target.value)}
                  placeholder={`Auto (${defaultDelivery})`}
                  className="mt-1 h-9 w-full rounded-lg border border-brand-bg/20 px-2.5 text-xs tabular-nums"
                />
              </div>
            </div>

            <div className="space-y-1.5 border-t border-brand-bg/[0.12] pt-3 text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-brand-bg/70">Subtotal</span>
                <span>{formatBDT(subtotal)}</span>
              </div>
              {discountNum > 0 && (
                <div className="flex justify-between text-emerald-800">
                  <span>Discount</span>
                  <span>-{formatBDT(discountNum)}</span>
                </div>
              )}
              <div className="flex justify-between">
                <span className="text-brand-bg/70">Delivery</span>
                <span>{formatBDT(effectiveDelivery)}</span>
              </div>
              <div className="flex justify-between border-t border-brand-bg/[0.12] pt-2 text-base font-semibold">
                <span>Grand Total</span>
                <span>{formatBDT(total)}</span>
              </div>
              <div className="flex justify-between text-[11px] font-semibold text-emerald-800">
                <span>Projected Profit (cost snapshot)</span>
                <span>{formatBDT(estProfit)}</span>
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting || lines.length === 0}
              className="h-11 w-full rounded-lg bg-brand-bg text-xs font-semibold tracking-[0.14em] text-brand-text transition hover:bg-brand-bg disabled:opacity-50"
            >
              {submitting ? "Saving Order..." : "SAVE ORDER"}
            </button>
          </div>
        </div>
      </div>
    </form>
  );
}
