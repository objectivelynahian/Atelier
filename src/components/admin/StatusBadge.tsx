import type { OrderSource, OrderStatus, PaymentMethod, PaymentStatus } from "@/types/store";

const ORDER_STATUS_STYLES: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: "Pending", cls: "bg-amber-100 text-amber-900 border-amber-200" },
  confirmed: { label: "Confirmed", cls: "bg-sky-100 text-sky-900 border-sky-200" },
  shipped: { label: "Shipped", cls: "bg-indigo-100 text-indigo-900 border-indigo-200" },
  delivered: { label: "Delivered", cls: "bg-emerald-100 text-emerald-900 border-emerald-200" },
  cancelled: { label: "Cancelled", cls: "bg-stone-200 text-stone-700 border-stone-300" },
  refunded: { label: "Refunded", cls: "bg-rose-100 text-rose-900 border-rose-200" },
};

const PAYMENT_STATUS_STYLES: Record<PaymentStatus, { label: string; cls: string }> = {
  unpaid: { label: "Unpaid", cls: "bg-stone-100 text-stone-700 border-stone-200" },
  awaiting_verification: {
    label: "Awaiting verification",
    cls: "bg-amber-100 text-amber-900 border-amber-300",
  },
  paid: { label: "Paid", cls: "bg-emerald-100 text-emerald-900 border-emerald-200" },
};

export const SOURCE_LABELS: Record<OrderSource, string> = {
  website: "Website",
  facebook: "Facebook",
  messenger: "Messenger",
  whatsapp: "WhatsApp",
  phone: "Phone",
  other: "Other",
};

export const PAYMENT_LABELS: Record<PaymentMethod, string> = {
  cod: "Cash on Delivery",
  bkash: "bKash",
  other: "Other",
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const s = ORDER_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}
    >
      {s.label}
    </span>
  );
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const s = PAYMENT_STATUS_STYLES[status];
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-semibold ${s.cls}`}
    >
      {s.label}
    </span>
  );
}
