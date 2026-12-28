import type {
  Database,
  Offer,
  OfferDiscountType,
  OfferScope,
  OfferSizePrice,
} from "@/types/store";

export interface OfferInput {
  scope: OfferScope;
  targetId: string | null;
  discountType: OfferDiscountType;
  percentage: number | null;
  prices: OfferSizePrice[];
}

const SCOPES: OfferScope[] = ["product", "collection", "store"];

function isValidPercentage(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= 99
  );
}

/**
 * Validates and normalises an offer payload from the admin UI.
 * Returns a string error, or the sanitised offer fields.
 */
export function validateOfferInput(
  body: unknown,
  db: Database
): { error: string } | { input: OfferInput } {
  if (!body || typeof body !== "object") {
    return { error: "Invalid offer payload." };
  }

  const raw = body as Record<string, unknown>;
  const scope = raw.scope as OfferScope;
  if (!SCOPES.includes(scope)) {
    return { error: "Choose a valid offer scope." };
  }

  let targetId: string | null = null;
  if (scope !== "store") {
    if (typeof raw.targetId !== "string" || !raw.targetId) {
      return { error: "Choose a target for this offer." };
    }
    targetId = raw.targetId;
    if (
      scope === "product" &&
      !db.products.some((product) => product.id === targetId)
    ) {
      return { error: "The selected product no longer exists." };
    }
    if (
      scope === "collection" &&
      !db.collections.some((collection) => collection.id === targetId)
    ) {
      return { error: "The selected collection no longer exists." };
    }
  }

  // Store and collection offers are percentage-only.
  if (scope !== "product") {
    if (!isValidPercentage(raw.percentage)) {
      return { error: "Percentage must be a whole number from 0 to 99." };
    }
    return {
      input: {
        scope,
        targetId,
        discountType: "percentage",
        percentage: raw.percentage,
        prices: [],
      },
    };
  }

  const discountType = raw.discountType as OfferDiscountType;
  if (discountType !== "percentage" && discountType !== "price") {
    return { error: "Choose Percentage or Price." };
  }

  if (discountType === "percentage") {
    if (!isValidPercentage(raw.percentage)) {
      return { error: "Percentage must be a whole number from 0 to 99." };
    }
    return {
      input: {
        scope,
        targetId,
        discountType,
        percentage: raw.percentage,
        prices: [],
      },
    };
  }

  const product = db.products.find((item) => item.id === targetId);
  if (!product) {
    return { error: "The selected product no longer exists." };
  }

  if (!Array.isArray(raw.prices)) {
    return { error: "Provide at least one size price." };
  }

  const prices: OfferSizePrice[] = [];
  for (const entry of raw.prices) {
    if (!entry || typeof entry !== "object") {
      return { error: "Invalid size price." };
    }
    const candidate = entry as { size?: unknown; price?: unknown };
    const size =
      typeof candidate.size === "string" ? candidate.size.trim() : "";
    if (!size) {
      return { error: "Invalid size in the offer." };
    }
    if (prices.some((price) => price.size === size)) {
      return { error: "Each size can only appear once." };
    }
    const price = Number(candidate.price);
    if (!Number.isInteger(price) || price <= 0) {
      return { error: "Sale prices must be whole numbers above 0." };
    }
    const variant = product.variants.find((item) => item.size === size);
    if (!variant) {
      return { error: `No "${size}" variant exists for this product.` };
    }
    if (price > variant.price) {
      return {
        error: `The "${size}" sale price cannot exceed its normal price.`,
      };
    }
    prices.push({ size, price });
  }

  const order = new Map(
    product.variants.map((variant, index) => [variant.size, index])
  );
  return {
    input: {
      scope,
      targetId,
      discountType,
      percentage: null,
      prices: prices.sort(
        (a, b) =>
          (order.get(a.size) ?? Number.MAX_SAFE_INTEGER) -
          (order.get(b.size) ?? Number.MAX_SAFE_INTEGER)
      ),
    },
  };
}

/** Strip a stored offer down to the fields accepted from the admin UI. */
export function toOfferInput(offer: Offer): OfferInput {
  return {
    scope: offer.scope,
    targetId: offer.targetId,
    discountType: offer.discountType,
    percentage: offer.percentage,
    prices: offer.prices,
  };
}

export function nextOfferSortOrder(db: Database, scope: OfferScope): number {
  const orders = db.offers
    .filter((offer) => offer.scope === scope)
    .map((offer) => offer.sortOrder);
  return orders.length === 0 ? 0 : Math.max(...orders) + 1;
}

/** Re-number offers of one scope from 0 in their current order. */
export function normalizeOfferOrder(db: Database, scope: OfferScope): void {
  db.offers
    .filter((offer) => offer.scope === scope)
    .sort((a, b) => a.sortOrder - b.sortOrder)
    .forEach((offer, index) => {
      offer.sortOrder = index;
    });
}
