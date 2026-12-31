import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  allocateOrderIdentity,
  invalidateStorefrontCache,
  insertOrderRow,
  loadOrderPricingContext,
  withOrderTransaction,
} from "@/lib/db";
import { getEffectivePrice, resolveOfferForProduct } from "@/lib/offers";
import type {
  VariantSize,
  DeliveryArea,
  Order,
  OrderItem,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  PaymentStatus,
} from "@/types/store";

interface AdminCreateOrderBody {
  customerName?: string;
  phone?: string;
  deliveryArea?: DeliveryArea;
  address?: string;
  note?: string;
  source?: OrderSource;
  paymentMethod?: PaymentMethod;
  paymentStatus?: PaymentStatus;
  bkashTxnId?: string | null;
  bkashSenderNumber?: string | null;
  status?: OrderStatus;
  deliveryChargeOverride?: number | null;
  discount?: number;
  items?: {
    productId: string;
    size: VariantSize;
    quantity: number;
    unitPrice?: number;
  }[];
}

export async function POST(req: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: AdminCreateOrderBody;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  const customerName = (body.customerName ?? "").trim();
  const phone = (body.phone ?? "").trim();
  const address = (body.address ?? "").trim();
  const lines = Array.isArray(body.items) ? body.items : [];

  if (!customerName || !phone || !address) {
    return NextResponse.json(
      { error: "Customer name, phone number, and address are required." },
      { status: 400 }
    );
  }
  if (lines.length === 0) {
    return NextResponse.json(
      { error: "Add at least one product item to the order." },
      { status: 400 }
    );
  }

  try {
    const productIds = lines
      .map((line) => line?.productId)
      .filter((id): id is string => typeof id === "string" && id.length > 0);

    const order = await withOrderTransaction(async (client) => {
      const pricing = await loadOrderPricingContext(client, productIds);
      const productsById = new Map(
        pricing.products.map((product) => [product.id, product])
      );

      const now = new Date();
      const nowIso = now.toISOString();
      const orderItems: OrderItem[] = [];

      for (let i = 0; i < lines.length; i++) {
        const line = lines[i];
        const product = productsById.get(line.productId);
        if (!product) {
          throw new Error("Selected product not found.");
        }
        const variant =
          product.variants.find((v) => v.size === line.size) ??
          product.variants[0];
        const qty = Math.max(1, Math.min(50, Math.floor(Number(line.quantity) || 1)));
        const collectionIds = pricing.productCollections
          .filter((pc) => pc.productId === product.id)
          .map((pc) => pc.collectionId);
        const offer = resolveOfferForProduct(
          product.id,
          collectionIds,
          pricing.offers
        );
        const defaultUnit = getEffectivePrice(variant, offer);
        const unitPrice =
          typeof line.unitPrice === "number" && line.unitPrice >= 0
            ? Math.round(line.unitPrice)
            : defaultUnit;

        // PRD §4.7: Cost snapshot preserved on the order item when created
        orderItems.push({
          id: `oi-${Date.now()}-${i + 1}`,
          productId: product.id,
          productName: product.name,
          brand: product.brand,
          image: product.images[0] ?? null,
          size: variant.size,
          listUnitPrice: variant.price,
          unitPrice,
          costPrice: variant.costPrice ?? 0,
          quantity: qty,
        });
      }

      const identity = await allocateOrderIdentity(client, now);
      const subtotal = orderItems.reduce(
        (sum, it) => sum + it.unitPrice * it.quantity,
        0
      );
      const discount = Math.max(0, Math.round(Number(body.discount) || 0));
      const deliveryArea: DeliveryArea =
        body.deliveryArea === "outside_dhaka" ? "outside_dhaka" : "inside_dhaka";
      const defaultDelivery =
        deliveryArea === "inside_dhaka"
          ? pricing.settings.deliveryInsideDhaka
          : pricing.settings.deliveryOutsideDhaka;
      const deliveryCharge =
        body.deliveryChargeOverride !== null &&
        body.deliveryChargeOverride !== undefined &&
        Number.isFinite(Number(body.deliveryChargeOverride))
          ? Math.max(0, Math.round(Number(body.deliveryChargeOverride)))
          : defaultDelivery;

      const total = Math.max(0, subtotal - discount + deliveryCharge);
      const status: OrderStatus = body.status ?? "confirmed";
      const paymentMethod: PaymentMethod = body.paymentMethod ?? "cod";
      const paymentStatus: PaymentStatus =
        body.paymentStatus ??
        (paymentMethod === "bkash" ? "awaiting_verification" : "unpaid");

      const created: Order = {
        id: identity.id,
        orderNumber: identity.orderNumber,
        customerName,
        phone,
        deliveryArea,
        address,
        note: (body.note ?? "").trim(),
        paymentMethod,
        bkashTxnId:
          paymentMethod === "bkash"
            ? body.bkashTxnId?.trim().toUpperCase() || null
            : null,
        bkashSenderNumber:
          paymentMethod === "bkash"
            ? body.bkashSenderNumber?.trim() || null
            : null,
        status,
        paymentStatus,
        source: body.source ?? "facebook",
        createdBy: "admin",
        items: orderItems,
        subtotal,
        discount,
        deliveryCharge,
        total,
        createdAt: nowIso,
        updatedAt: nowIso,
        seenByAdmin: true,
        statusHistory: [{ status, at: nowIso, note: "Created by admin" }],
      };

      await insertOrderRow(client, created, 0);
      return created;
    });

    if (order.status === "delivered") {
      await invalidateStorefrontCache();
    }
    return NextResponse.json({ order }, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create order.";
    return NextResponse.json({ error: message }, { status: 400 });
  }
}
