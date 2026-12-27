"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { useStorefront } from "@/context/StorefrontContext";
import { formatBDT, MAX_ITEM_QUANTITY, sanitizeQuantity } from "@/lib/utils";
import { DECANT_SIZES, type DecantSize } from "@/types/store";

export default function CartPage() {
  const { settings } = useStorefront();
  const [capNoticeKey, setCapNoticeKey] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});
  const {
    items,
    itemCount,
    removeItem,
    updateQuantity,
    updateItemSize,
    hasOutOfStockItems,
    deliveryArea,
    setDeliveryArea,
    originalSubtotal,
    subtotal,
    totalSavings,
    deliveryFee,
    grandTotal,
  } = useCart();

  return (
    <div className="bg-[#F7F3EB] text-[#072E2B]">
      <section className="border-b border-[#C8A253]/20 bg-[var(--brand-bg)] text-brand-text">
        <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8 lg:px-10">
          <h1 className="font-serif text-4xl font-light sm:text-5xl">
            Shopping Bag
          </h1>
          <p className="mt-2 text-sm text-brand-text/70">
            {itemCount === 0
              ? "Your bag is currently empty."
              : `${itemCount} decant${itemCount === 1 ? "" : "s"} selected`}
          </p>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-5 py-12 sm:px-8 lg:px-10">
        {items.length === 0 ? (
          <div className="mx-auto max-w-md rounded-2xl border border-[#072E2B]/12 bg-white/80 px-8 py-16 text-center">
            <ShoppingBag
              className="mx-auto h-9 w-9 text-[#072E2B]/55"
              strokeWidth={1.4}
            />
            <h2 className="mt-4 font-serif text-3xl text-[#072E2B]">
              Nothing in your bag yet
            </h2>
            <p className="mt-2 text-sm text-[#072E2B]/65">
              Start with a 5 ml discovery vial or explore our best sellers.
            </p>
            <Link
              href="/shop"
              className="mt-6 inline-flex h-12 items-center gap-2 rounded-full bg-[var(--brand-bg)] px-7 text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-[var(--brand-bg)]"
            >
              <span>Continue shopping</span>
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        ) : (
          <div className="grid gap-10 lg:grid-cols-12">
            <div className="lg:col-span-8">
              {hasOutOfStockItems && (
                <div className="mb-6 flex items-start gap-3 rounded-xl border border-amber-800/20 bg-amber-50 p-4 text-sm text-amber-950">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                  <p>
                    One or more items in your bag are out of stock. Remove
                    flagged items before proceeding to checkout.
                  </p>
                </div>
              )}

              <div className="divide-y divide-[#072E2B]/12 rounded-2xl border border-[#072E2B]/12 bg-white/85 px-6">
                {items.map((row) => {
                  const hasDisc = row.unitPrice < row.unitOriginalPrice;
                  return (
                    <div
                      key={`${row.item.productId}-${row.item.size}`}
                      className="flex flex-col gap-5 py-6 sm:flex-row sm:items-center"
                    >
                      <Link
                        href={`/product/${row.product.slug}`}
                        className="h-28 w-24 shrink-0 overflow-hidden rounded-xl bg-[#EAE2D2]"
                      >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={row.product.images[0]}
                          alt={`${row.product.brand} ${row.product.name}`}
                          className="h-full w-full object-cover"
                        />
                      </Link>

                      <div className="flex flex-1 flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <div>
                          <p className="text-[11px] font-semibold tracking-[0.12em] text-[#8C6D2E]">
                            {row.product.brand}
                          </p>
                          <Link
                            href={`/product/${row.product.slug}`}
                            className="font-serif text-2xl text-[#072E2B] hover:underline"
                          >
                            {row.product.name}
                          </Link>
                          <div className="mt-1 flex items-center gap-2 text-xs tabular-nums">
                            <span className="font-medium text-[#072E2B]">
                              {formatBDT(row.unitPrice)} / vial
                            </span>
                            {hasDisc && (
                              <span className="text-[#072E2B]/40 line-through">
                                {formatBDT(row.unitOriginalPrice)}
                              </span>
                            )}
                          </div>
                          {!row.inStock && (
                            <span className="mt-2 inline-block rounded bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
                              Out of Stock — Remove to Checkout
                            </span>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-3">
                          <select
                            aria-label="Select decant size"
                            value={row.item.size}
                            onChange={(e) =>
                              updateItemSize(
                                row.item.productId,
                                row.item.size,
                                Number(e.target.value) as DecantSize
                              )
                            }
                            className="h-10 rounded-lg border border-[#072E2B]/20 bg-white px-3 text-xs font-semibold text-[#072E2B] focus:border-[#072E2B] focus:outline-none"
                          >
                            {DECANT_SIZES.map((s) => (
                              <option key={s} value={s}>
                                {s} ml
                              </option>
                            ))}
                          </select>

                          <div className="inline-flex min-h-[44px] items-center rounded-lg border border-[#072E2B]/20 bg-white">
                            <button
                              type="button"
                              onClick={() => {
                                setCapNoticeKey(null);
                                updateQuantity(
                                  row.item.productId,
                                  row.item.size,
                                  row.item.quantity - 1
                                );
                              }}
                              aria-label="Decrease quantity"
                              className="inline-flex h-11 min-w-[44px] items-center justify-center px-3 text-[#072E2B]/70 hover:text-[#072E2B]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <input
                              type="text"
                              inputMode="numeric"
                              aria-label={`Quantity for ${row.product.name}`}
                              value={
                                draftQty[`${row.item.productId}-${row.item.size}`] ??
                                String(row.item.quantity)
                              }
                              onChange={(e) => {
                                const key = `${row.item.productId}-${row.item.size}`;
                                const val = e.target.value;
                                setDraftQty((prev) => ({ ...prev, [key]: val }));
                                if (val.trim() === "") return;
                                const res = sanitizeQuantity(val, MAX_ITEM_QUANTITY);
                                if (!res.valid) return;
                                if (res.capped) setCapNoticeKey(key);
                                else setCapNoticeKey(null);
                                updateQuantity(
                                  row.item.productId,
                                  row.item.size,
                                  res.quantity
                                );
                              }}
                              onBlur={() => {
                                const key = `${row.item.productId}-${row.item.size}`;
                                const raw = draftQty[key];
                                if (raw !== undefined) {
                                  const res = sanitizeQuantity(raw, MAX_ITEM_QUANTITY);
                                  if (res.valid) {
                                    updateQuantity(
                                      row.item.productId,
                                      row.item.size,
                                      res.quantity
                                    );
                                    if (res.capped) setCapNoticeKey(key);
                                  }
                                  setDraftQty((prev) => {
                                    const next = { ...prev };
                                    delete next[key];
                                    return next;
                                  });
                                }
                              }}
                              className="h-11 w-10 bg-transparent text-center text-sm font-semibold tabular-nums text-[#072E2B] focus:outline-none"
                            />
                            <button
                              type="button"
                              onClick={() => {
                                const key = `${row.item.productId}-${row.item.size}`;
                                if (row.item.quantity >= MAX_ITEM_QUANTITY) {
                                  setCapNoticeKey(key);
                                }
                                updateQuantity(
                                  row.item.productId,
                                  row.item.size,
                                  row.item.quantity + 1
                                );
                              }}
                              aria-label="Increase quantity"
                              className="inline-flex h-11 min-w-[44px] items-center justify-center px-3 text-[#072E2B]/70 hover:text-[#072E2B]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="min-w-[84px] text-right tabular-nums">
                            <p className="text-base font-semibold text-[#072E2B]">
                              {formatBDT(row.lineTotal)}
                            </p>
                            {hasDisc && (
                              <p className="text-xs text-[#072E2B]/40 line-through">
                                {formatBDT(row.lineOriginalTotal)}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() =>
                              removeItem(row.item.productId, row.item.size)
                            }
                            aria-label={`Remove ${row.product.name}`}
                            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center p-2 text-[#072E2B]/45 transition hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                        {capNoticeKey === `${row.item.productId}-${row.item.size}` && (
                          <p className="mt-1 text-xs font-medium text-amber-800">
                            Maximum {MAX_ITEM_QUANTITY} units per item.
                          </p>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <aside className="lg:col-span-4">
              <div className="sticky top-24 rounded-2xl border border-[#072E2B]/12 bg-white/90 p-6 shadow-sm">
                <h2 className="font-serif text-2xl text-[#072E2B]">
                  Order Summary
                </h2>

                <div className="mt-5">
                  <p className="text-xs font-semibold text-[#072E2B]">
                    Delivery Area
                  </p>
                  <div className="mt-2 grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setDeliveryArea("inside_dhaka")}
                      className={`rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                        deliveryArea === "inside_dhaka"
                          ? "border-[#072E2B] bg-[var(--brand-bg)] text-brand-text"
                          : "border-[#072E2B]/15 bg-white text-[#072E2B]"
                      }`}
                    >
                      <span className="block font-semibold">Inside Dhaka</span>
                      <span className="opacity-80">
                        {formatBDT(settings.deliveryInsideDhaka)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeliveryArea("outside_dhaka")}
                      className={`rounded-lg border px-3 py-2.5 text-left text-xs transition ${
                        deliveryArea === "outside_dhaka"
                          ? "border-[#072E2B] bg-[var(--brand-bg)] text-brand-text"
                          : "border-[#072E2B]/15 bg-white text-[#072E2B]"
                      }`}
                    >
                      <span className="block font-semibold">Outside Dhaka</span>
                      <span className="opacity-80">
                        {formatBDT(settings.deliveryOutsideDhaka)}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="mt-5 space-y-2 border-t border-[#072E2B]/10 pt-5 text-sm tabular-nums">
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-xs text-[#072E2B]/55">
                      <span>Original Price</span>
                      <span className="line-through">
                        {formatBDT(originalSubtotal)}
                      </span>
                    </div>
                  )}
                  <div className="flex justify-between text-[#072E2B]/80">
                    <span>Subtotal</span>
                    <span>{formatBDT(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#072E2B]/80">
                    <span>Delivery Charge</span>
                    <span>{formatBDT(deliveryFee)}</span>
                  </div>
                  {totalSavings > 0 && (
                    <div className="flex justify-between text-xs font-semibold text-[#8C6D2E]">
                      <span>Total Savings</span>
                      <span>{formatBDT(totalSavings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#072E2B]/15 pt-3 text-lg font-semibold text-[#072E2B]">
                    <span>Grand Total</span>
                    <span>{formatBDT(grandTotal)}</span>
                  </div>
                </div>

                {hasOutOfStockItems ? (
                  <button
                    type="button"
                    disabled
                    className="mt-6 h-12 w-full cursor-not-allowed rounded-full bg-[#072E2B]/30 text-xs font-semibold text-white"
                  >
                    Remove Out-of-Stock Items First
                  </button>
                ) : (
                  <Link
                    href="/checkout"
                    className="gold-shimmer-btn mt-6 flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-bg)] text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-[var(--brand-bg)]"
                  >
                    <span>Proceed to Guest Checkout</span>
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                )}
              </div>
            </aside>
          </div>
        )}
      </div>
    </div>
  );
}
