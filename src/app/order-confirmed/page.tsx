"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  Download,
  Loader2,
  RefreshCw,
  ShoppingBag,
} from "lucide-react";
import type { PublicOrder } from "@/lib/orderService";
import { useStorefront } from "@/context/StorefrontContext";
import { formatBDT } from "@/lib/utils";

const LAST_ORDER_STORAGE_KEY = "atelier_last_order_number";

function OrderConfirmedInner() {
  const params = useSearchParams();
  const { settings } = useStorefront();
  const storeName = settings.storeName?.trim() || "Atelier";
  const orderNumber = params.get("order")?.trim() ?? "";

  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [order, setOrder] = useState<PublicOrder | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [receiptState, setReceiptState] = useState<
    "idle" | "creating" | "ready" | "error"
  >("idle");
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  const [receiptAttempt, setReceiptAttempt] = useState(0);

  useEffect(() => {
    let token = "";
    try {
      const raw = window.sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          orderNumber?: string;
          token?: string;
        };
        if (parsed.orderNumber === orderNumber && parsed.token) {
          token = parsed.token;
        }
      }
    } catch {
      // ignore storage errors
    }
    setAccessToken(token);
  }, [orderNumber]);

  useEffect(() => {
    if (accessToken === null) return;
    if (!orderNumber || !accessToken) {
      setLoading(false);
      setNotFound(true);
      return;
    }

    let cancelled = false;
    setLoading(true);
    setNotFound(false);
    fetch(`/api/orders/${encodeURIComponent(orderNumber)}`, {
      headers: { "x-order-token": accessToken },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error("Order not found");
        const data = (await res.json()) as { order?: PublicOrder };
        if (!cancelled && data.order) {
          setOrder(data.order);
          setNotFound(false);
        } else if (!cancelled) {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled) setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [orderNumber, accessToken]);

  // Build the PDF in the background as soon as the order is known so the
  // customer sees a ready "Download Receipt" button without waiting.
  useEffect(() => {
    if (!order || !accessToken) return;

    let cancelled = false;
    let objectUrl: string | null = null;
    setReceiptState("creating");
    setReceiptUrl(null);

    fetch(`/api/orders/${encodeURIComponent(order.orderNumber)}/receipt`, {
      headers: { "x-order-token": accessToken },
    })
      .then(async (res) => {
        if (!res.ok) throw new Error(`Receipt request failed (${res.status})`);
        return res.blob();
      })
      .then((blob) => {
        if (cancelled) return;
        objectUrl = URL.createObjectURL(blob);
        setReceiptUrl(objectUrl);
        setReceiptState("ready");
      })
      .catch(() => {
        if (!cancelled) setReceiptState("error");
      });

    return () => {
      cancelled = true;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [order, accessToken, receiptAttempt]);

  if (loading) {
    return (
      <div className="bg-[#F7F3EB] py-20 text-center text-brand-bg">
        <Loader2 className="mx-auto h-7 w-7 animate-spin text-brand-accent-dark" />
        <p className="mt-3 font-serif text-2xl">Creating your receipt...</p>
      </div>
    );
  }

  if (notFound || !order) {
    return (
      <div className="bg-[#F7F3EB] py-16 text-brand-bg sm:py-24">
        <div className="mx-auto max-w-md px-5 text-center">
          <ShoppingBag className="mx-auto h-9 w-9 text-brand-bg/50" />
          <h1 className="mt-4 font-serif text-3xl text-brand-bg">
            Order receipt not found
          </h1>
          <p className="mt-2 text-sm text-brand-bg/65">
            We couldn&apos;t locate that order number. You can continue browsing
            our products below.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <Link
              href="/shop"
              className="inline-flex min-h-[44px] items-center rounded-full bg-brand-bg px-7 text-xs font-semibold tracking-[0.14em] text-brand-text"
            >
              Continue shopping
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-full border border-brand-bg/25 px-6 text-xs font-medium text-brand-bg"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-[#F7F3EB] py-12 text-brand-bg sm:py-20">
      <div className="mx-auto max-w-2xl px-4 sm:px-8">
        <div className="rounded-2xl border border-brand-bg/[0.12] bg-white p-6 shadow-sm sm:p-10">
          <div className="flex flex-col items-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-brand-bg text-brand-text">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="mt-4 text-xs font-semibold tracking-[0.16em] text-brand-accent-dark">
              Order Confirmed
            </p>
            <h1 className="mt-1 font-serif text-3xl font-light text-brand-bg sm:text-4xl">
              Thank You, {order.customerName}
            </h1>
            <p className="mt-2 text-sm text-brand-bg/70">
              Your order number is{" "}
              <span className="font-mono font-semibold text-brand-bg">
                {order.orderNumber}
              </span>
              .
            </p>
            <span
              className={`mt-4 inline-flex rounded-full px-4 py-1 text-xs font-semibold ${
                order.paymentMethod === "bkash"
                  ? "bg-amber-100 text-amber-900"
                  : "bg-brand-bg/10 text-brand-bg"
              }`}
            >
              {order.paymentMethod === "bkash"
                ? "Payment pending verification (bKash)"
                : "Cash on Delivery · Order Received"}
            </span>
          </div>

          <div className="mt-8 grid gap-4 border-y border-brand-bg/[0.12] py-6 text-xs sm:grid-cols-2">
            <div>
              <p className="font-semibold text-brand-accent-dark">Delivery Details</p>
              <p className="mt-1.5 font-medium text-brand-bg">
                {order.customerName} · {order.phone}
              </p>
              {order.email && (
                <p className="mt-0.5 text-brand-bg/70">{order.email}</p>
              )}
              <p className="mt-1 text-brand-bg/70">{order.address}</p>
              <p className="mt-1 text-brand-bg/60">
                {order.deliveryArea === "inside_dhaka"
                  ? "Inside Dhaka"
                  : "Outside Dhaka"}
              </p>
            </div>
            <div>
              <p className="font-semibold text-brand-accent-dark">Payment</p>
              <p className="mt-1.5 font-medium text-brand-bg">
                {order.paymentMethod === "bkash"
                  ? "bKash (Manual Transfer)"
                  : "Cash on Delivery"}
              </p>
              {order.bkashTxnId && (
                <p className="mt-1 font-mono text-brand-bg/75">
                  TrxID: {order.bkashTxnId}
                </p>
              )}
              {order.bkashSenderNumber && (
                <p className="mt-0.5 text-brand-bg/65">
                  Sender: {order.bkashSenderNumber}
                </p>
              )}
            </div>
          </div>

          <ul className="mt-6 divide-y divide-brand-bg/10">
            {order.items.map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-3 py-3 text-sm"
              >
                <div className="min-w-0">
                  <p className="font-medium text-brand-bg">
                    {item.brand} {item.productName}
                  </p>
                  <p className="text-xs text-brand-bg/60">
                    Size {item.size} × {item.quantity}
                  </p>
                </div>
                <span className="shrink-0 font-semibold tabular-nums">
                  {formatBDT(item.unitPrice * item.quantity)}
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-4 space-y-1.5 border-t border-brand-bg/[0.12] pt-4 text-sm tabular-nums">
            <div className="flex justify-between text-brand-bg/70">
              <span>Subtotal</span>
              <span>{formatBDT(order.subtotal)}</span>
            </div>
            <div className="flex justify-between text-brand-bg/70">
              <span>Delivery</span>
              <span>{formatBDT(order.deliveryCharge)}</span>
            </div>
            <div className="flex justify-between pt-2 text-lg font-semibold text-brand-bg">
              <span>Total</span>
              <span>{formatBDT(order.total)}</span>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
            {receiptState === "creating" && (
              <span className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-brand-bg/15 bg-[#F7F3EB] px-6 text-xs font-medium text-brand-bg/70">
                <Loader2 className="h-4 w-4 animate-spin text-brand-accent-dark" />
                Creating Receipt...
              </span>
            )}

            {receiptState === "ready" && receiptUrl && (
              <a
                href={receiptUrl}
                download={`${storeName.replace(
                  /[^A-Za-z0-9]+/g,
                  "-"
                ).replace(/^-+|-+$/g, "") || "Atelier"}-Receipt-${order.orderNumber.replace(
                  /[^A-Za-z0-9-]/g,
                  ""
                )}.pdf`}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-brand-bg px-7 text-xs font-semibold tracking-[0.14em] text-brand-text transition hover:bg-brand-bg"
              >
                <Download className="h-4 w-4" />
                Download Receipt
              </a>
            )}

            {receiptState === "error" && (
              <button
                type="button"
                onClick={() => setReceiptAttempt((attempt) => attempt + 1)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-brand-bg/25 px-6 text-xs font-medium text-brand-bg transition hover:bg-white"
              >
                <RefreshCw className="h-4 w-4" />
                Retry Receipt
              </button>
            )}

            <Link
              href="/shop"
              className="inline-flex min-h-[44px] items-center rounded-full border border-brand-bg/25 px-7 text-xs font-semibold tracking-[0.14em] text-brand-bg transition hover:bg-white"
            >
              Keep Exploring
            </Link>
            <Link
              href="/"
              className="inline-flex min-h-[44px] items-center rounded-full border border-brand-bg/15 px-6 text-xs font-medium text-brand-bg/70 transition hover:bg-white"
            >
              Back to Home
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function OrderConfirmedPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-brand-bg">
          Loading confirmation...
        </div>
      }
    >
      <OrderConfirmedInner />
    </Suspense>
  );
}
