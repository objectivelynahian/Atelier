"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { zodResolver } from "@hookform/resolvers/zod";
import { AnimatePresence, motion } from "framer-motion";
import {
  AlertTriangle,
  Banknote,
  Check,
  Copy,
  Lock,
  Smartphone,
} from "lucide-react";
import { useForm, type FieldErrors } from "react-hook-form";
import { toast } from "sonner";
import { useCart } from "@/context/CartContext";
import { useStorefront } from "@/context/StorefrontContext";
import {
  checkoutFormSchema,
  type CheckoutFormValues,
} from "@/lib/checkoutValidation";
import type { PublicOrder } from "@/lib/orderService";
import {
  formatBDT,
  getEffectivePrice,
  MAX_ITEM_QUANTITY,
} from "@/lib/utils";
import type { VariantSize } from "@/types/store";

const DRAFT_STORAGE_KEY = "atelier_checkout_draft_v1";
const LAST_ORDER_STORAGE_KEY = "atelier_last_order_number";

function generateIdempotencyKey(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== "undefined" && typeof crypto.getRandomValues === "function") {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join(
    ""
  );
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

const FIELD_ORDER: (keyof CheckoutFormValues)[] = [
  "fullName",
  "phone",
  "email",
  "areaDistrict",
  "address",
  "bkashSenderNumber",
  "bkashTxnId",
];

function CheckoutInner() {
  const router = useRouter();
  const params = useSearchParams();
  const { products, settings } = useStorefront();
  const {
    items: cartItems,
    hydrated: cartHydrated,
    hasOutOfStockItems: cartHasOos,
    deliveryArea,
    setDeliveryArea,
    clearCart,
  } = useCart();

  // Support PRD §3.5 Buy Now (skips cart & goes straight to checkout with one item)
  const buyNowProductId = params.get("buyNow");
  const buyNowSize = params.get("size")?.trim() ?? "";
  const buyNowQty = Math.max(
    1,
    Math.min(MAX_ITEM_QUANTITY, Math.floor(Number(params.get("qty")) || 1))
  );

  const buyNowLine = useMemo(() => {
    if (!buyNowProductId) return null;
    const product = products.find((p) => p.id === buyNowProductId);
    if (!product) return null;
    const variant =
      product.variants.find((v) => v.size === buyNowSize) ??
      product.variants[0];
    const unitPrice = getEffectivePrice(variant, product.offer);
    return {
      product,
      size: variant.size,
      quantity: buyNowQty,
      unitOriginalPrice: variant.price,
      unitPrice,
      lineOriginalTotal: variant.price * buyNowQty,
      lineTotal: unitPrice * buyNowQty,
      inStock: product.inStock,
    };
  }, [buyNowProductId, buyNowSize, buyNowQty, products]);

  const isBuyNow = Boolean(buyNowLine);
  const checkoutLines = useMemo(() => {
    if (buyNowLine) return [buyNowLine];
    return cartItems.map((c) => ({
      product: c.product,
      size: c.item.size,
      quantity: c.item.quantity,
      unitOriginalPrice: c.unitOriginalPrice,
      unitPrice: c.unitPrice,
      lineOriginalTotal: c.lineOriginalTotal,
      lineTotal: c.lineTotal,
      inStock: c.inStock,
    }));
  }, [buyNowLine, cartItems]);

  const hasOutOfStock = isBuyNow ? !buyNowLine!.inStock : cartHasOos;
  const originalSubtotal = checkoutLines.reduce(
    (s, l) => s + l.lineOriginalTotal,
    0
  );
  const subtotal = checkoutLines.reduce((s, l) => s + l.lineTotal, 0);
  const totalSavings = Math.max(0, originalSubtotal - subtotal);
  const deliveryFee =
    checkoutLines.length === 0
      ? 0
      : deliveryArea === "inside_dhaka"
      ? settings.deliveryInsideDhaka
      : settings.deliveryOutsideDhaka;
  const grandTotal = subtotal + deliveryFee;

  const [copiedBkash, setCopiedBkash] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitAttempted, setSubmitAttempted] = useState(false);
  const [draftLoaded, setDraftLoaded] = useState(false);
  const submittingRef = useRef(false);
  const idempotencyKeyRef = useRef<string>(generateIdempotencyKey());
  const redirectingRef = useRef(false);

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    setFocus,
    reset,
    formState: { errors },
  } = useForm<CheckoutFormValues>({
    resolver: zodResolver(checkoutFormSchema),
    mode: "onBlur",
    reValidateMode: "onChange",
    shouldFocusError: true,
    defaultValues: {
      fullName: "",
      phone: "",
      email: "",
      areaDistrict: "",
      address: "",
      note: "",
      deliveryArea,
      paymentMethod: "cod",
      bkashSenderNumber: "",
      bkashTxnId: "",
    },
  });

  const watchedValues = watch();
  const paymentMethod = watchedValues.paymentMethod;

  // Redirect if cart is empty after hydration (and prevent Back button from re-opening checkout)
  useEffect(() => {
    if (!cartHydrated || isBuyNow || redirectingRef.current) return;
    if (checkoutLines.length === 0) {
      redirectingRef.current = true;
      try {
        const lastOrder = window.sessionStorage.getItem(LAST_ORDER_STORAGE_KEY);
        if (lastOrder) {
          const parsedLast = JSON.parse(lastOrder) as {
            orderNumber?: string;
            token?: string;
          };
          if (parsedLast.orderNumber && parsedLast.token) {
            router.replace(
              `/order-confirmed?order=${encodeURIComponent(parsedLast.orderNumber)}&token=${encodeURIComponent(parsedLast.token)}`
            );
            return;
          }
        }
      } catch {
        // ignore storage errors
      }
      router.replace("/cart?empty=1");
    }
  }, [cartHydrated, isBuyNow, checkoutLines.length, router]);

  // Restore non-sensitive form draft from sessionStorage on mount
  useEffect(() => {
    try {
      const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<CheckoutFormValues>;
        const restoredArea =
          parsed.deliveryArea === "outside_dhaka"
            ? "outside_dhaka"
            : "inside_dhaka";
        if (parsed.deliveryArea) {
          setDeliveryArea(restoredArea);
        }
        reset({
          fullName: typeof parsed.fullName === "string" ? parsed.fullName : "",
          phone: typeof parsed.phone === "string" ? parsed.phone : "",
          email: typeof parsed.email === "string" ? parsed.email : "",
          areaDistrict:
            typeof parsed.areaDistrict === "string" ? parsed.areaDistrict : "",
          address: typeof parsed.address === "string" ? parsed.address : "",
          note: typeof parsed.note === "string" ? parsed.note : "",
          deliveryArea: restoredArea,
          paymentMethod: parsed.paymentMethod === "bkash" ? "bkash" : "cod",
          bkashSenderNumber:
            typeof parsed.bkashSenderNumber === "string"
              ? parsed.bkashSenderNumber
              : "",
          bkashTxnId: "", // Never persist sensitive TrxID
        });
      }
    } catch {
      // ignore storage errors
    } finally {
      setDraftLoaded(true);
    }
  }, [reset, setDeliveryArea]);

  // Persist non-sensitive form draft to sessionStorage (explicitly excluding bkashTxnId)
  useEffect(() => {
    if (!draftLoaded || redirectingRef.current) return;
    try {
      const safeDraft = {
        fullName: watchedValues.fullName ?? "",
        phone: watchedValues.phone ?? "",
        email: watchedValues.email ?? "",
        areaDistrict: watchedValues.areaDistrict ?? "",
        address: watchedValues.address ?? "",
        note: watchedValues.note ?? "",
        deliveryArea: watchedValues.deliveryArea ?? deliveryArea,
        paymentMethod: watchedValues.paymentMethod ?? "cod",
        bkashSenderNumber: watchedValues.bkashSenderNumber ?? "",
      };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(safeDraft));
    } catch {
      // ignore storage errors
    }
  }, [
    draftLoaded,
    watchedValues.fullName,
    watchedValues.phone,
    watchedValues.email,
    watchedValues.areaDistrict,
    watchedValues.address,
    watchedValues.note,
    watchedValues.deliveryArea,
    watchedValues.paymentMethod,
    watchedValues.bkashSenderNumber,
    deliveryArea,
  ]);

  const handleCopyBkash = async () => {
    try {
      await navigator.clipboard.writeText(
        settings.bkashNumber.replace(/-/g, "")
      );
      setCopiedBkash(true);
      toast.success("bKash number copied");
      setTimeout(() => setCopiedBkash(false), 2000);
    } catch {
      toast.message(`bKash Number: ${settings.bkashNumber}`);
    }
  };

  const onInvalid = (fieldErrors: FieldErrors<CheckoutFormValues>) => {
    setSubmitAttempted(true);
    const firstInvalid = FIELD_ORDER.find((key) => Boolean(fieldErrors[key]));
    if (firstInvalid) {
      setFocus(firstInvalid);
    }
    toast.error("Please check the highlighted fields.");
  };

  const onValidSubmit = async (values: CheckoutFormValues) => {
    if (submittingRef.current) return;
    if (checkoutLines.length === 0 || hasOutOfStock) return;

    submittingRef.current = true;
    setSubmitting(true);
    setSubmitAttempted(false);

    try {
      const parsed = checkoutFormSchema.parse(values);
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "Idempotency-Key": idempotencyKeyRef.current,
        },
        body: JSON.stringify({
          idempotencyKey: idempotencyKeyRef.current,
          customerName: parsed.fullName,
          phone: parsed.phone,
          email: parsed.email,
          areaDistrict: parsed.areaDistrict,
          deliveryArea: parsed.deliveryArea,
          address: parsed.address,
          note: parsed.note,
          paymentMethod: parsed.paymentMethod,
          bkashSenderNumber:
            parsed.paymentMethod === "bkash"
              ? parsed.bkashSenderNumber
              : undefined,
          bkashTxnId:
            parsed.paymentMethod === "bkash" ? parsed.bkashTxnId : undefined,
          items: checkoutLines.map((l) => ({
            productId: l.product.id,
            size: l.size,
            quantity: l.quantity,
          })),
        }),
      });

      const data = (await res.json()) as {
        order?: PublicOrder;
        accessToken?: string;
        error?: string;
      };
      if (!res.ok || !data.order || !data.accessToken) {
        toast.error(data.error || "Could not place order. Please try again.");
        submittingRef.current = false;
        setSubmitting(false);
        return;
      }

      redirectingRef.current = true;
      try {
        window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
        window.sessionStorage.setItem(
          LAST_ORDER_STORAGE_KEY,
          JSON.stringify({
            orderNumber: data.order.orderNumber,
            token: data.accessToken,
          })
        );
      } catch {
        // ignore storage errors
      }

      if (!isBuyNow) {
        clearCart();
      }

      toast.success(`Order ${data.order.orderNumber} placed!`);
      router.replace(
        `/order-confirmed?order=${encodeURIComponent(data.order.orderNumber)}`
      );
    } catch {
      toast.error("Network error while placing your order.");
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const errorEntries = FIELD_ORDER.filter((k) => Boolean(errors[k])).map(
    (k) => ({
      field: k,
      message: errors[k]?.message ?? "Invalid value",
    })
  );

  if (!cartHydrated || (!isBuyNow && checkoutLines.length === 0)) {
    return (
      <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-brand-bg">
        Preparing checkout...
      </div>
    );
  }

  return (
    <div className="overflow-x-hidden bg-[#F7F3EB] text-brand-bg">
      <section className="border-b border-brand-accent/20 bg-brand-bg text-brand-text">
        <div className="mx-auto flex max-w-[1400px] items-center justify-between px-4 py-8 sm:px-8 lg:px-10 lg:py-10">
          <div>
            <h1 className="font-serif text-3xl font-light sm:text-5xl">
              Guest Checkout
            </h1>
            <p className="mt-1.5 text-sm text-brand-text/70">
              No account required · Cash on Delivery &amp; manual bKash across
              Bangladesh.
            </p>
          </div>
          <div className="hidden items-center gap-2 text-xs text-brand-text sm:flex">
            <Lock className="h-4 w-4" />
            <span>Direct Order · Under 2 Minutes</span>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1400px] px-4 py-8 sm:px-8 lg:px-10 lg:py-12">
        <form
          onSubmit={handleSubmit(onValidSubmit, onInvalid)}
          onKeyDown={(e) => {
            if (
              submittingRef.current &&
              e.key === "Enter" &&
              (e.target as HTMLElement).tagName !== "TEXTAREA"
            ) {
              e.preventDefault();
            }
          }}
          noValidate
          className="grid gap-8 lg:grid-cols-12 lg:gap-10"
        >
          <div className="min-w-0 space-y-6 lg:col-span-7 lg:space-y-8">
            {hasOutOfStock && (
              <div
                role="alert"
                className="flex items-start gap-3 rounded-xl border border-amber-800/20 bg-amber-50 p-4 text-sm text-amber-950"
              >
                <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
                <div>
                  <p className="font-semibold">Out-of-stock item in order</p>
                  <p className="mt-0.5 text-xs">
                    Please{" "}
                    <Link href="/cart" className="underline">
                      return to your bag
                    </Link>{" "}
                    and remove unavailable items before placing your order.
                  </p>
                </div>
              </div>
            )}

            {submitAttempted && errorEntries.length > 0 && (
              <div
                role="alert"
                aria-live="assertive"
                className="rounded-xl border border-red-800/25 bg-red-50 p-4 text-xs text-red-900"
              >
                <p className="font-semibold">
                  Please fix {errorEntries.length}{" "}
                  {errorEntries.length === 1 ? "error" : "errors"} before
                  placing your order:
                </p>
                <ul className="mt-1.5 list-disc space-y-0.5 pl-4">
                  {errorEntries.map((err) => (
                    <li key={err.field}>{err.message}</li>
                  ))}
                </ul>
              </div>
            )}

            {/* 1. Delivery Information */}
            <div className="rounded-2xl border border-brand-bg/[0.12] bg-white p-5 sm:p-8">
              <h2 className="font-serif text-2xl text-brand-bg">
                1. Delivery Details
              </h2>

              <div className="mt-5 grid gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="full-name"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Full Name *
                  </label>
                  <input
                    id="full-name"
                    type="text"
                    autoComplete="name"
                    aria-invalid={Boolean(errors.fullName)}
                    aria-describedby={
                      errors.fullName ? "full-name-error" : undefined
                    }
                    placeholder="e.g. Rafiqul Islam"
                    {...register("fullName")}
                    className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-[#F7F3EB]/40 px-3.5 text-sm text-brand-bg focus:bg-white focus:outline-none ${
                      errors.fullName
                        ? "border-red-600 focus:border-red-700"
                        : "border-brand-bg/20 focus:border-brand-bg"
                    }`}
                  />
                  {errors.fullName && (
                    <p
                      id="full-name-error"
                      role="alert"
                      className="mt-1 text-xs text-red-700"
                    >
                      {errors.fullName.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="phone"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Phone Number (Bangladesh) *
                  </label>
                  <input
                    id="phone"
                    type="tel"
                    inputMode="tel"
                    autoComplete="tel"
                    aria-invalid={Boolean(errors.phone)}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                    placeholder="017XXXXXXXX or +88017XXXXXXXX"
                    {...register("phone")}
                    className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-[#F7F3EB]/40 px-3.5 text-sm text-brand-bg focus:bg-white focus:outline-none ${
                      errors.phone
                        ? "border-red-600 focus:border-red-700"
                        : "border-brand-bg/20 focus:border-brand-bg"
                    }`}
                  />
                  {errors.phone && (
                    <p
                      id="phone-error"
                      role="alert"
                      className="mt-1 text-xs text-red-700"
                    >
                      {errors.phone.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="email"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Email Address (Optional)
                  </label>
                  <input
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    aria-invalid={Boolean(errors.email)}
                    aria-describedby={errors.email ? "email-error" : undefined}
                    placeholder="you@example.com"
                    {...register("email")}
                    className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-[#F7F3EB]/40 px-3.5 text-sm text-brand-bg focus:bg-white focus:outline-none ${
                      errors.email
                        ? "border-red-600 focus:border-red-700"
                        : "border-brand-bg/20 focus:border-brand-bg"
                    }`}
                  />
                  {errors.email && (
                    <p
                      id="email-error"
                      role="alert"
                      className="mt-1 text-xs text-red-700"
                    >
                      {errors.email.message}
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="area-district"
                    className="block text-xs font-semibold text-brand-bg"
                  >
                    Area / District *
                  </label>
                  <input
                    id="area-district"
                    type="text"
                    autoComplete="address-level2"
                    aria-invalid={Boolean(errors.areaDistrict)}
                    aria-describedby={
                      errors.areaDistrict ? "area-district-error" : undefined
                    }
                    placeholder="e.g. Banani, Dhaka or Chattogram"
                    {...register("areaDistrict")}
                    className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-[#F7F3EB]/40 px-3.5 text-sm text-brand-bg focus:bg-white focus:outline-none ${
                      errors.areaDistrict
                        ? "border-red-600 focus:border-red-700"
                        : "border-brand-bg/20 focus:border-brand-bg"
                    }`}
                  />
                  {errors.areaDistrict && (
                    <p
                      id="area-district-error"
                      role="alert"
                      className="mt-1 text-xs text-red-700"
                    >
                      {errors.areaDistrict.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="mt-5">
                <p className="text-xs font-semibold text-brand-bg">
                  Delivery Zone *
                </p>
                <div className="mt-2 grid gap-3 sm:grid-cols-2">
                  <label
                    className={`flex min-h-[56px] cursor-pointer items-center justify-between rounded-xl border p-4 transition ${
                      deliveryArea === "inside_dhaka"
                        ? "border-brand-bg bg-brand-bg/5 ring-1 ring-brand-bg"
                        : "border-brand-bg/[0.18] bg-white hover:border-brand-accent"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="deliveryAreaRadio"
                        checked={deliveryArea === "inside_dhaka"}
                        onChange={() => {
                          setDeliveryArea("inside_dhaka");
                          setValue("deliveryArea", "inside_dhaka");
                        }}
                        className="h-4 w-4 accent-brand-bg"
                      />
                      <div>
                        <p className="text-sm font-semibold text-brand-bg">
                          Inside Dhaka
                        </p>
                        <p className="text-[11px] text-brand-bg/60">
                          24 – 48 hours delivery
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-brand-bg">
                      {formatBDT(settings.deliveryInsideDhaka)}
                    </span>
                  </label>

                  <label
                    className={`flex min-h-[56px] cursor-pointer items-center justify-between rounded-xl border p-4 transition ${
                      deliveryArea === "outside_dhaka"
                        ? "border-brand-bg bg-brand-bg/5 ring-1 ring-brand-bg"
                        : "border-brand-bg/[0.18] bg-white hover:border-brand-accent"
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <input
                        type="radio"
                        name="deliveryAreaRadio"
                        checked={deliveryArea === "outside_dhaka"}
                        onChange={() => {
                          setDeliveryArea("outside_dhaka");
                          setValue("deliveryArea", "outside_dhaka");
                        }}
                        className="h-4 w-4 accent-brand-bg"
                      />
                      <div>
                        <p className="text-sm font-semibold text-brand-bg">
                          Outside Dhaka
                        </p>
                        <p className="text-[11px] text-brand-bg/60">
                          2 – 4 days nationwide
                        </p>
                      </div>
                    </div>
                    <span className="text-sm font-semibold tabular-nums text-brand-bg">
                      {formatBDT(settings.deliveryOutsideDhaka)}
                    </span>
                  </label>
                </div>
              </div>

              <div className="mt-5">
                <label
                  htmlFor="address"
                  className="block text-xs font-semibold text-brand-bg"
                >
                  Street / Full Delivery Address *
                </label>
                <textarea
                  id="address"
                  rows={3}
                  autoComplete="street-address"
                  aria-invalid={Boolean(errors.address)}
                  aria-describedby={errors.address ? "address-error" : undefined}
                  placeholder="House, Road, Block/Sector, Landmark..."
                  {...register("address")}
                  className={`mt-1.5 w-full rounded-lg border bg-[#F7F3EB]/40 px-3.5 py-2.5 text-sm text-brand-bg focus:bg-white focus:outline-none ${
                    errors.address
                      ? "border-red-600 focus:border-red-700"
                      : "border-brand-bg/20 focus:border-brand-bg"
                  }`}
                />
                {errors.address && (
                  <p
                    id="address-error"
                    role="alert"
                    className="mt-1 text-xs text-red-700"
                  >
                    {errors.address.message}
                  </p>
                )}
              </div>

              <div className="mt-4">
                <label
                  htmlFor="order-note"
                  className="block text-xs font-semibold text-brand-bg"
                >
                  Order Note (Optional)
                </label>
                <input
                  id="order-note"
                  type="text"
                  placeholder="Preferred delivery window or gift note..."
                  {...register("note")}
                  className="mt-1.5 min-h-[44px] w-full rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/40 px-3.5 text-sm text-brand-bg focus:border-brand-bg focus:bg-white focus:outline-none"
                />
              </div>
            </div>

            {/* 2. Payment Method */}
            <div className="rounded-2xl border border-brand-bg/[0.12] bg-white p-5 sm:p-8">
              <h2 className="font-serif text-2xl text-brand-bg">
                2. Payment Method
              </h2>

              <div className="mt-5 space-y-3">
                <label
                  className={`flex min-h-[56px] cursor-pointer items-start gap-3.5 rounded-xl border p-4 transition ${
                    paymentMethod === "cod"
                      ? "border-brand-bg bg-brand-bg/5 ring-1 ring-brand-bg"
                      : "border-brand-bg/[0.18] bg-white hover:border-brand-accent"
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentMethodRadio"
                    checked={paymentMethod === "cod"}
                    onChange={() => setValue("paymentMethod", "cod")}
                    className="mt-1 h-4 w-4 accent-brand-bg"
                  />
                  <div className="flex-1">
                    <div className="flex items-center gap-2">
                      <Banknote className="h-4 w-4 text-brand-accent-dark" />
                      <span className="text-sm font-semibold text-brand-bg">
                        Cash on Delivery (COD)
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-brand-bg/65">
                      Pay in cash when your {settings.storeName} order arrives.
                    </p>
                  </div>
                </label>

                <div
                  className={`rounded-xl border transition ${
                    paymentMethod === "bkash"
                      ? "border-brand-bg bg-brand-bg/[0.03] ring-1 ring-brand-bg"
                      : "border-brand-bg/[0.18] bg-white hover:border-brand-accent"
                  }`}
                >
                  <label className="flex min-h-[56px] cursor-pointer items-start gap-3.5 p-4">
                    <input
                      type="radio"
                      name="paymentMethodRadio"
                      checked={paymentMethod === "bkash"}
                      onChange={() => setValue("paymentMethod", "bkash")}
                      className="mt-1 h-4 w-4 accent-brand-bg"
                    />
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <Smartphone className="h-4 w-4 text-[#D12053]" />
                        <span className="text-sm font-semibold text-brand-bg">
                          bKash (Manual Transfer)
                        </span>
                      </div>
                    </div>
                  </label>

                  <AnimatePresence initial={false}>
                    {paymentMethod === "bkash" && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={{ duration: 0.25 }}
                        className="overflow-hidden"
                      >
                        <div className="border-t border-brand-bg/[0.12] px-4 pb-5 pt-4 sm:px-5">
                          <div className="rounded-xl bg-brand-bg p-4 text-brand-text">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                              <div>
                                <p className="text-[11px] text-brand-text/80">
                                  {settings.storeName} bKash (Personal · Send
                                  Money)
                                </p>
                                <p className="mt-0.5 font-mono text-lg font-semibold tracking-wider text-brand-text">
                                  {settings.bkashNumber}
                                </p>
                              </div>
                              <button
                                type="button"
                                onClick={handleCopyBkash}
                                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-brand-accent/40 bg-white/10 px-4 text-xs font-medium text-brand-text transition hover:bg-white/15"
                              >
                                {copiedBkash ? (
                                  <>
                                    <Check className="h-3.5 w-3.5" />
                                    <span>Copied</span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    <span>Copy Number</span>
                                  </>
                                )}
                              </button>
                            </div>

                            <div className="mt-3 flex items-center justify-between border-t border-brand-accent/20 pt-3 text-xs">
                              <span className="text-brand-text/75">
                                Exact Amount to Send:
                              </span>
                              <span className="text-base font-semibold tabular-nums text-brand-text">
                                {formatBDT(grandTotal)}
                              </span>
                            </div>

                            <ol className="mt-3 space-y-1 text-[11px] text-brand-text/75">
                              <li>
                                1. Open your bKash app and select{" "}
                                <strong className="text-brand-text">
                                  Send Money
                                </strong>
                                .
                              </li>
                              <li>
                                2. Send exactly{" "}
                                <strong className="text-brand-text">
                                  {formatBDT(grandTotal)}
                                </strong>{" "}
                                to{" "}
                                <strong className="text-brand-text">
                                  {settings.bkashNumber}
                                </strong>
                                .
                              </li>
                              <li>
                                3. Enter your bKash number and Transaction ID
                                (TrxID) below.
                              </li>
                            </ol>
                          </div>

                          <div className="mt-4 grid gap-4 sm:grid-cols-2">
                            <div>
                              <label
                                htmlFor="bkash-sender"
                                className="block text-xs font-semibold text-brand-bg"
                              >
                                Your bKash Phone Number *
                              </label>
                              <input
                                id="bkash-sender"
                                type="tel"
                                inputMode="tel"
                                aria-invalid={Boolean(errors.bkashSenderNumber)}
                                aria-describedby={
                                  errors.bkashSenderNumber
                                    ? "bkash-sender-error"
                                    : undefined
                                }
                                placeholder="01XXXXXXXXX"
                                {...register("bkashSenderNumber")}
                                className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-white px-3.5 text-sm text-brand-bg focus:outline-none ${
                                  errors.bkashSenderNumber
                                    ? "border-red-600 focus:border-red-700"
                                    : "border-brand-bg/[0.22] focus:border-brand-bg"
                                }`}
                              />
                              {errors.bkashSenderNumber && (
                                <p
                                  id="bkash-sender-error"
                                  role="alert"
                                  className="mt-1 text-xs text-red-700"
                                >
                                  {errors.bkashSenderNumber.message}
                                </p>
                              )}
                            </div>

                            <div>
                              <label
                                htmlFor="bkash-trx"
                                className="block text-xs font-semibold text-brand-bg"
                              >
                                bKash Transaction ID (TrxID) *
                              </label>
                              <input
                                id="bkash-trx"
                                type="text"
                                autoCapitalize="characters"
                                aria-invalid={Boolean(errors.bkashTxnId)}
                                aria-describedby={
                                  errors.bkashTxnId
                                    ? "bkash-trx-error"
                                    : undefined
                                }
                                placeholder="e.g. BKX9A42LM1"
                                {...register("bkashTxnId")}
                                className={`mt-1.5 min-h-[44px] w-full rounded-lg border bg-white px-3.5 font-mono text-sm uppercase text-brand-bg focus:outline-none ${
                                  errors.bkashTxnId
                                    ? "border-red-600 focus:border-red-700"
                                    : "border-brand-bg/[0.22] focus:border-brand-bg"
                                }`}
                              />
                              {errors.bkashTxnId && (
                                <p
                                  id="bkash-trx-error"
                                  role="alert"
                                  className="mt-1 text-xs text-red-700"
                                >
                                  {errors.bkashTxnId.message}
                                </p>
                              )}
                            </div>
                          </div>

                          <p className="mt-3 text-[11px] text-brand-bg/60">
                            Your order will be saved as{" "}
                            <strong>
                              &ldquo;Payment pending verification&rdquo;
                            </strong>{" "}
                            until confirmed.
                          </p>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </div>

              <p className="mt-6 border-t border-brand-bg/10 pt-4 text-[11px] leading-relaxed text-brand-bg/60 sm:text-xs">
                By placing your order, you agree to our{" "}
                <Link
                  href="/policies#returns-refunds"
                  className="font-medium text-brand-accent-dark underline decoration-brand-accent/60 underline-offset-2 transition hover:text-brand-bg"
                >
                  Returns &amp; Refunds
                </Link>
                ,{" "}
                <Link
                  href="/policies#privacy-policy"
                  className="font-medium text-brand-accent-dark underline decoration-brand-accent/60 underline-offset-2 transition hover:text-brand-bg"
                >
                  Privacy Policy
                </Link>
                , and{" "}
                <Link
                  href="/policies#terms-of-service"
                  className="font-medium text-brand-accent-dark underline decoration-brand-accent/60 underline-offset-2 transition hover:text-brand-bg"
                >
                  Terms of Service
                </Link>
                .
              </p>
            </div>
          </div>

          {/* Right: Summary (sticky on desktop only so mobile never hides content) */}
          <aside className="min-w-0 lg:col-span-5">
            <div className="rounded-2xl border border-brand-bg/[0.12] bg-white p-5 shadow-sm sm:p-7 lg:sticky lg:top-24">
              <div className="flex items-center justify-between">
                <h2 className="font-serif text-2xl text-brand-bg">
                  Order Summary
                </h2>
                {isBuyNow && (
                  <span className="rounded-full bg-brand-accent/20 px-2.5 py-0.5 text-[10px] font-semibold text-brand-accent-dark">
                    Express Buy Now
                  </span>
                )}
              </div>

              <ul className="mt-4 max-h-72 divide-y divide-brand-bg/10 overflow-y-auto pr-1">
                {checkoutLines.map((row) => (
                  <li
                    key={`${row.product.id}-${row.size}`}
                    className="flex items-center gap-3.5 py-3"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={row.product.images[0]}
                      alt={row.product.name}
                      className="h-16 w-14 shrink-0 rounded-lg object-cover"
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[11px] text-brand-accent-dark">
                        {row.product.brand}
                      </p>
                      <p className="truncate font-serif text-lg text-brand-bg">
                        {row.product.name}
                      </p>
                      <p className="text-xs text-brand-bg/60">
                        Size {row.size} × {row.quantity}
                      </p>
                    </div>
                    <span className="shrink-0 text-sm font-semibold tabular-nums">
                      {formatBDT(row.lineTotal)}
                    </span>
                  </li>
                ))}
              </ul>

              <div className="mt-5 space-y-2 border-t border-brand-bg/10 pt-4 text-sm tabular-nums">
                <div className="flex justify-between text-brand-bg/75">
                  <span>Subtotal</span>
                  <span>{formatBDT(subtotal)}</span>
                </div>
                <div className="flex justify-between text-brand-bg/75">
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
                  <div className="flex justify-between text-xs font-semibold text-brand-accent-dark">
                    <span>Total Savings</span>
                    <span>{formatBDT(totalSavings)}</span>
                  </div>
                )}
                <div className="flex justify-between border-t border-brand-bg/15 pt-3 text-xl font-semibold text-brand-bg">
                  <span>Grand Total</span>
                  <span>{formatBDT(grandTotal)}</span>
                </div>
              </div>

              <button
                type="submit"
                disabled={hasOutOfStock || submitting}
                aria-busy={submitting}
                className={`gold-shimmer-btn mt-6 min-h-[48px] w-full rounded-full px-4 text-xs font-semibold tracking-[0.16em] transition ${
                  hasOutOfStock || submitting
                    ? "cursor-not-allowed bg-brand-bg/25 text-white"
                    : "bg-brand-bg text-brand-text hover:bg-brand-bg"
                }`}
              >
                {submitting
                  ? "Placing Order..."
                  : paymentMethod === "bkash"
                  ? `Confirm bKash Order · ${formatBDT(grandTotal)}`
                  : `Place Order (COD) · ${formatBDT(grandTotal)}`}
              </button>
            </div>
          </aside>
        </form>
      </div>
    </div>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense
      fallback={
        <div className="mx-auto max-w-[1400px] px-5 py-24 text-center font-serif text-2xl text-brand-bg">
          Loading checkout...
        </div>
      }
    >
      <CheckoutInner />
    </Suspense>
  );
}
