import crypto from "node:crypto";
import type { PoolClient } from "pg";
import { checkoutFormSchema } from "@/lib/checkoutValidation";
import {
  allocateOrderIdentity,
  findOrderByIdempotencyKey,
  insertOrderRow,
  loadOrderPricingContext,
  withOrderTransaction,
} from "@/lib/db";
import { getEffectivePrice, resolveOfferForProduct } from "@/lib/offers";
import { SESSION_SECRET } from "@/lib/sessionSecret";
import { MAX_ITEM_QUANTITY } from "@/lib/utils";
import type {
  VariantSize,
  DeliveryArea,
  Order,
  OrderItem,
  PaymentMethod,
} from "@/types/store";

export interface PublicOrderInput {
  idempotencyKey?: string;
  customerName?: string;
  phone?: string;
  email?: string;
  areaDistrict?: string;
  deliveryArea?: DeliveryArea;
  address?: string;
  note?: string;
  paymentMethod?: PaymentMethod;
  bkashSenderNumber?: string;
  bkashTxnId?: string;
  items?: { productId: string; size: VariantSize; quantity: number }[];
}

export type PublicOrder = Omit<
  Order,
  "items" | "idempotencyKey" | "accessTokenHash"
> & {
  items: Omit<OrderItem, "costPrice">[];
};

export const MAX_ORDER_ITEMS = 50;
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

/**
 * Deterministic per-order access token. Re-deriving it for an idempotent retry
 * returns the same token without overwriting the stored token hash.
 */
export function generateOrderAccessToken(orderId: string): string {
  return crypto
    .createHmac("sha256", SESSION_SECRET)
    .update(`order-access:${orderId}`)
    .digest("base64url")
    .slice(0, 32);
}

export function hashOrderAccessToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export function verifyOrderAccessToken(
  providedToken: string | null | undefined,
  storedHash: string | null | undefined
): boolean {
  if (!providedToken || !storedHash) return false;
  const trimmed = providedToken.trim();
  if (!trimmed) return false;
  const expectedBuf = Buffer.from(storedHash, "hex");
  const actualBuf = Buffer.from(hashOrderAccessToken(trimmed), "hex");
  if (expectedBuf.length !== actualBuf.length) return false;
  return crypto.timingSafeEqual(expectedBuf, actualBuf);
}

export function toPublicOrder(order: Order): PublicOrder {
  const { idempotencyKey: _k, accessTokenHash: _t, items, ...rest } = order;
  return {
    ...rest,
    items: items.map(({ costPrice: _c, ...itemRest }) => itemRest),
  };
}

export class OrderValidationError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

export async function createPublicOrder(
  body: PublicOrderInput,
  headerIdempotencyKey?: string | null,
  client?: PoolClient
): Promise<{ order: PublicOrder; accessToken: string; deduplicated: boolean }> {
  if (
    body.idempotencyKey !== undefined &&
    body.idempotencyKey !== null &&
    typeof body.idempotencyKey !== "string"
  ) {
    throw new OrderValidationError("Invalid idempotency key.", 400);
  }
  if (
    headerIdempotencyKey !== undefined &&
    headerIdempotencyKey !== null &&
    typeof headerIdempotencyKey !== "string"
  ) {
    throw new OrderValidationError("Invalid idempotency key.", 400);
  }
  const bodyKey = (body.idempotencyKey ?? "").trim();
  const headerKey = (headerIdempotencyKey ?? "").trim();
  if (bodyKey && headerKey && bodyKey !== headerKey) {
    throw new OrderValidationError("Invalid idempotency key.", 400);
  }
  const idempotencyKey = bodyKey || headerKey;
  if (idempotencyKey && !UUID_PATTERN.test(idempotencyKey)) {
    throw new OrderValidationError("Invalid idempotency key.", 400);
  }

  const parsed = checkoutFormSchema.safeParse({
    fullName: body.customerName ?? "",
    phone: body.phone ?? "",
    email: body.email ?? "",
    areaDistrict: body.areaDistrict ?? "",
    address: body.address ?? "",
    note: body.note ?? "",
    deliveryArea:
      body.deliveryArea === "outside_dhaka" ? "outside_dhaka" : "inside_dhaka",
    paymentMethod: body.paymentMethod === "bkash" ? "bkash" : "cod",
    bkashSenderNumber: body.bkashSenderNumber ?? "",
    bkashTxnId: body.bkashTxnId ?? "",
  });

  if (!parsed.success) {
    const firstIssue = parsed.error.issues[0];
    throw new OrderValidationError(
      firstIssue?.message || "Please check your checkout details.",
      400
    );
  }

  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (rawItems.length === 0) {
    throw new OrderValidationError("Your cart is empty.", 400);
  }
  if (rawItems.length > MAX_ORDER_ITEMS) {
    throw new OrderValidationError(
      `An order can contain at most ${MAX_ORDER_ITEMS} items.`,
      400
    );
  }

  const data = parsed.data;

  const productIds = rawItems
    .map((line) => line?.productId)
    .filter((id): id is string => typeof id === "string" && id.length > 0);

  const runOrderTransaction = async (tx: PoolClient) => {
    if (idempotencyKey) {
      const existing = await findOrderByIdempotencyKey(tx, idempotencyKey);
      if (existing) {
        // Never overwrite the stored token hash. New orders already use the
        // deterministic token, so retries receive the same valid token.
        const accessToken = generateOrderAccessToken(existing.id);
        const matches =
          existing.accessTokenHash === hashOrderAccessToken(accessToken);
        return {
          order: existing,
          accessToken: matches ? accessToken : "",
          deduplicated: true,
        };
      }
    }

    const pricing = await loadOrderPricingContext(tx, productIds);
    const productsById = new Map(
      pricing.products.map((product) => [product.id, product])
    );

    const now = new Date();
    const nowIso = now.toISOString();
    const orderItems: OrderItem[] = [];

    for (let i = 0; i < rawItems.length; i++) {
      const line = rawItems[i];
      if (!line || typeof line !== "object") {
        throw new OrderValidationError("Invalid order item.", 400);
      }
      const rawQty = Number(line.quantity);
      if (!Number.isFinite(rawQty) || rawQty <= 0) {
        throw new OrderValidationError("Item quantity must be at least 1.", 400);
      }
      const qty = Math.min(MAX_ITEM_QUANTITY, Math.floor(rawQty));

      const product = productsById.get(line.productId);
      if (!product) {
        throw new OrderValidationError(
          "One of the products in your cart is no longer available.",
          400
        );
      }
      if (!product.inStock) {
        throw new OrderValidationError(
          `${product.brand} ${product.name} is out of stock. Please remove it from your cart.`,
          400
        );
      }
      const variant = product.variants.find((v) => v.size === line.size);
      if (!variant) {
        throw new OrderValidationError(
          `Invalid size (${line.size}) for ${product.name}.`,
          400
        );
      }

      const collectionIds = pricing.productCollections
        .filter((pc) => pc.productId === product.id)
        .map((pc) => pc.collectionId);
      const offer = resolveOfferForProduct(
        product.id,
        collectionIds,
        pricing.offers
      );
      const unitPrice = getEffectivePrice(variant, offer);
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

    const identity = await allocateOrderIdentity(tx, now);
    const subtotal = orderItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0
    );
    const deliveryCharge =
      data.deliveryArea === "inside_dhaka"
        ? pricing.settings.deliveryInsideDhaka
        : pricing.settings.deliveryOutsideDhaka;
    const total = subtotal + deliveryCharge;

    const fullAddress = data.areaDistrict
      ? `${data.address}, ${data.areaDistrict}`
      : data.address;

    const accessToken = generateOrderAccessToken(identity.id);
    const order: Order = {
      id: identity.id,
      orderNumber: identity.orderNumber,
      idempotencyKey: idempotencyKey || null,
      accessTokenHash: hashOrderAccessToken(accessToken),
      customerName: data.fullName,
      phone: data.phone,
      email: data.email || undefined,
      areaDistrict: data.areaDistrict,
      deliveryArea: data.deliveryArea,
      address: fullAddress,
      note: data.note,
      paymentMethod: data.paymentMethod,
      bkashTxnId: data.paymentMethod === "bkash" ? data.bkashTxnId : null,
      bkashSenderNumber:
        data.paymentMethod === "bkash" ? data.bkashSenderNumber : null,
      status: "pending",
      paymentStatus:
        data.paymentMethod === "bkash" ? "awaiting_verification" : "unpaid",
      source: "website",
      createdBy: "customer",
      items: orderItems,
      subtotal,
      discount: 0,
      deliveryCharge,
      total,
      createdAt: nowIso,
      updatedAt: nowIso,
      seenByAdmin: false,
      statusHistory: [{ status: "pending", at: nowIso }],
    };

    await insertOrderRow(tx, order, 0);
    return { order, accessToken, deduplicated: false };
  };

  const result = await withOrderTransaction(runOrderTransaction, client);

  return {
    order: toPublicOrder(result.order),
    accessToken: result.accessToken,
    deduplicated: result.deduplicated,
  };
}
