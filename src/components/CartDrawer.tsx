"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  ArrowRight,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from "lucide-react";
import { useCart } from "@/context/CartContext";
import { formatBDT, MAX_ITEM_QUANTITY, sanitizeQuantity } from "@/lib/utils";
import { DECANT_SIZES, type DecantSize } from "@/types/store";

export function CartDrawer() {
  const {
    items,
    itemCount,
    isDrawerOpen,
    closeDrawer,
    removeItem,
    updateQuantity,
    updateItemSize,
    hasOutOfStockItems,
    deliveryArea,
    subtotal,
    totalSavings,
    deliveryFee,
    grandTotal,
  } = useCart();

  const [capNoticeKey, setCapNoticeKey] = useState<string | null>(null);
  const [draftQty, setDraftQty] = useState<Record<string, string>>({});

  return (
    <AnimatePresence>
      {isDrawerOpen && (
        <>
          <motion.div
            key="cart-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeDrawer}
            aria-hidden="true"
            className="fixed inset-0 z-50 bg-[#031412]/70 backdrop-blur-sm"
          />

          <motion.aside
            key="cart-panel"
            role="dialog"
            aria-modal="true"
            aria-label="Shopping Bag"
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 320, damping: 34 }}
            className="fixed inset-y-0 right-0 z-50 flex w-full max-w-md flex-col bg-[#F7F3EB] text-[#072E2B] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#072E2B]/12 px-6 py-5">
              <div className="flex items-center gap-2.5">
                <ShoppingBag className="h-5 w-5 text-[#072E2B]" strokeWidth={1.6} />
                <h2 className="font-serif text-2xl font-normal text-[#072E2B]">
                  Your Bag
                </h2>
                <span className="rounded-full bg-[#072E2B]/8 px-2.5 py-0.5 text-xs font-medium tabular-nums text-[#072E2B]">
                  {itemCount}
                </span>
              </div>
              <button
                type="button"
                onClick={closeDrawer}
                aria-label="Close shopping bag"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-[#072E2B]/70 transition hover:bg-[#072E2B]/8 hover:text-[#072E2B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {hasOutOfStockItems && (
              <div className="flex items-start gap-2.5 border-b border-amber-800/20 bg-amber-50 px-6 py-3 text-xs text-amber-950">
                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <p>
                  One or more items in your bag are out of stock. Remove them to
                  proceed to checkout.
                </p>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-6 py-5">
              {items.length === 0 ? (
                <div className="flex h-full flex-col items-center justify-center py-14 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[#072E2B]/8 text-[#072E2B]">
                    <ShoppingBag className="h-6 w-6" strokeWidth={1.5} />
                  </div>
                  <p className="mt-4 font-serif text-2xl text-[#072E2B]">
                    Your fragrance bag is empty
                  </p>
                  <p className="mt-1.5 max-w-xs text-sm text-[#072E2B]/65">
                    Explore authentic 5 ml to 30 ml luxury decants crafted for
                    every season.
                  </p>
                  <Link
                    href="/shop"
                    onClick={closeDrawer}
                    className="mt-6 inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[var(--brand-bg)] px-6 text-xs font-semibold tracking-[0.14em] text-brand-text transition hover:bg-[var(--brand-bg)]"
                  >
                    <span>Continue shopping</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              ) : (
                <ul className="divide-y divide-[#072E2B]/10">
                  {items.map((row) => {
                    const hasDisc = row.unitPrice < row.unitOriginalPrice;
                    return (
                      <li
                        key={`${row.item.productId}-${row.item.size}`}
                        className="flex gap-4 py-4 first:pt-0"
                      >
                        <Link
                          href={`/product/${row.product.slug}`}
                          onClick={closeDrawer}
                          className="h-24 w-20 shrink-0 overflow-hidden rounded-lg bg-[#EAE2D2]"
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={row.product.images[0]}
                            alt={`${row.product.brand} ${row.product.name}`}
                            className="h-full w-full object-cover"
                          />
                        </Link>

                        <div className="flex min-w-0 flex-1 flex-col justify-between">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <p className="text-[11px] font-medium text-[#8C6D2E]">
                                {row.product.brand}
                              </p>
                              <Link
                                href={`/product/${row.product.slug}`}
                                onClick={closeDrawer}
                                className="block truncate font-serif text-lg leading-snug text-[#072E2B] hover:underline"
                              >
                                {row.product.name}
                              </Link>
                              {!row.inStock && (
                                <span className="mt-1 inline-block rounded bg-red-100 px-2 py-0.5 text-[10px] font-semibold text-red-800">
                                  Out of Stock — Remove
                                </span>
                              )}
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                removeItem(row.item.productId, row.item.size)
                              }
                              aria-label={`Remove ${row.product.name}`}
                              className="p-1 text-[#072E2B]/45 transition hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>

                          <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <select
                                aria-label="Change decant size"
                                value={row.item.size}
                                onChange={(e) =>
                                  updateItemSize(
                                    row.item.productId,
                                    row.item.size,
                                    Number(e.target.value) as DecantSize
                                  )
                                }
                                className="h-8 rounded-md border border-[#072E2B]/20 bg-white px-2 text-xs font-medium text-[#072E2B] focus:border-[#C8A253] focus:outline-none"
                              >
                                {DECANT_SIZES.map((s) => (
                                  <option key={s} value={s}>
                                    {s} ml
                                  </option>
                                ))}
                              </select>

                              <div className="inline-flex min-h-[44px] items-center rounded-md border border-[#072E2B]/20 bg-white">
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
                                  className="inline-flex h-11 min-w-[36px] items-center justify-center px-2 text-[#072E2B]/70 hover:text-[#072E2B]"
                                >
                                  <Minus className="h-3 w-3" />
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
                                  className="h-11 w-9 bg-transparent text-center text-xs font-semibold tabular-nums text-[#072E2B] focus:outline-none"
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
                                  className="inline-flex h-11 min-w-[36px] items-center justify-center px-2 text-[#072E2B]/70 hover:text-[#072E2B]"
                                >
                                  <Plus className="h-3 w-3" />
                                </button>
                              </div>
                            </div>

                            <div className="text-right tabular-nums">
                              <p className="text-sm font-semibold text-[#072E2B]">
                                {formatBDT(row.lineTotal)}
                              </p>
                              {hasDisc && (
                                <p className="text-[11px] text-[#072E2B]/45 line-through">
                                  {formatBDT(row.lineOriginalTotal)}
                                </p>
                              )}
                            </div>
                          </div>
                          {capNoticeKey === `${row.item.productId}-${row.item.size}` && (
                            <p className="mt-1.5 text-[11px] font-medium text-amber-800">
                              Max {MAX_ITEM_QUANTITY} units per item.
                            </p>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            {items.length === 0 ? (
              <div className="border-t border-[#072E2B]/12 bg-white/85 px-6 py-4 backdrop-blur-sm">
                <button
                  type="button"
                  disabled
                  aria-disabled="true"
                  className="h-12 w-full cursor-not-allowed rounded-full bg-[#072E2B]/25 text-xs font-semibold tracking-[0.16em] text-white"
                >
                  Proceed to Checkout
                </button>
              </div>
            ) : (
              <div className="border-t border-[#072E2B]/12 bg-white/85 px-6 py-5 backdrop-blur-sm">
                <div className="space-y-1.5 text-xs tabular-nums">
                  <div className="flex justify-between text-[#072E2B]/75">
                    <span>Subtotal</span>
                    <span>{formatBDT(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-[#072E2B]/75">
                    <span>
                      Delivery (
                      {deliveryArea === "inside_dhaka"
                        ? "Inside Dhaka"
                        : "Outside Dhaka"}
                      )
                    </span>
                    <span>{formatBDT(deliveryFee)}</span>
                  </div>
                  {totalSavings > 0 && (
                    <div className="flex justify-between font-medium text-[#8C6D2E]">
                      <span>Total Savings</span>
                      <span>{formatBDT(totalSavings)}</span>
                    </div>
                  )}
                  <div className="flex justify-between border-t border-[#072E2B]/12 pt-2.5 text-base font-semibold text-[#072E2B]">
                    <span>Grand Total</span>
                    <span>{formatBDT(grandTotal)}</span>
                  </div>
                </div>

                <div className="mt-4 flex flex-col gap-2">
                  {hasOutOfStockItems ? (
                    <button
                      type="button"
                      disabled
                      className="h-12 w-full cursor-not-allowed rounded-full bg-[#072E2B]/30 text-xs font-semibold tracking-[0.14em] text-white"
                    >
                      Remove Out-of-Stock Items to Checkout
                    </button>
                  ) : (
                    <Link
                      href="/checkout"
                      onClick={closeDrawer}
                      className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--brand-bg)] text-xs font-semibold tracking-[0.16em] text-brand-text transition hover:bg-[var(--brand-bg)]"
                    >
                      <span>Proceed to Checkout</span>
                      <ArrowRight className="h-4 w-4" />
                    </Link>
                  )}

                  <Link
                    href="/cart"
                    onClick={closeDrawer}
                    className="flex h-10 w-full items-center justify-center rounded-full border border-[#072E2B]/20 text-xs font-medium text-[#072E2B] transition hover:border-[#072E2B]"
                  >
                    View Full Bag
                  </Link>
                </div>
              </div>
            )}
          </motion.aside>
        </>
      )}
    </AnimatePresence>
  );
}
