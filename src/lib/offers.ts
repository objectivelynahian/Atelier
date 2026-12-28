import type {
  VariantSize,
  Offer,
  ProductVariant,
} from "@/types/store";

/** Sort offers from highest to lowest priority within a scope. */
export function sortOffers(offers: Offer[]): Offer[] {
  return [...offers].sort((a, b) => a.sortOrder - b.sortOrder);
}

/**
 * Resolve the single offer that governs a product.
 *
 * Precedence is Product > Collection > Store. The first matching offer in a
 * scope wins (sortOrder ascending). A product-level match always overrides
 * lower scopes, even when it produces no discount for a given size.
 */
export function resolveOfferForProduct(
  productId: string,
  collectionIds: string[],
  offers: Offer[]
): Offer | null {
  const sorted = sortOffers(offers);

  const productOffer = sorted.find(
    (offer) => offer.scope === "product" && offer.targetId === productId
  );
  if (productOffer) return productOffer;

  const collectionOffer = sorted.find(
    (offer) =>
      offer.scope === "collection" &&
      offer.targetId !== null &&
      collectionIds.includes(offer.targetId)
  );
  if (collectionOffer) return collectionOffer;

  return (
    sorted.find((offer) => offer.scope === "store" && offer.targetId === null) ??
    null
  );
}

/**
 * Sale price for one variant under an offer, or null when the variant has no
 * effective discount (no offer, empty size, 0%, or sale price >= normal price).
 */
export function getOfferSalePrice(
  offer: Offer | null | undefined,
  variant: Pick<ProductVariant, "size" | "price">
): number | null {
  if (!offer || !Number.isFinite(variant.price) || variant.price <= 0) {
    return null;
  }

  if (offer.discountType === "percentage") {
    const pct = offer.percentage;
    if (pct === null || !Number.isInteger(pct) || pct <= 0 || pct >= 100) {
      return null;
    }
    const sale = Math.ceil((variant.price * (100 - pct)) / 100);
    return sale > 0 && sale < variant.price ? sale : null;
  }

  const entry = offer.prices.find((price) => price.size === variant.size);
  if (!entry || !Number.isFinite(entry.price)) return null;

  const sale = Math.ceil(entry.price);
  return sale > 0 && sale < variant.price ? sale : null;
}

export function getEffectivePrice(
  variant: Pick<ProductVariant, "size" | "price">,
  offer: Offer | null | undefined
): number {
  return getOfferSalePrice(offer, variant) ?? variant.price;
}

/** Percentage badge value. Always rounded up; 0 means no discount. */
export function getDiscountPercent(
  variant: Pick<ProductVariant, "size" | "price">,
  offer: Offer | null | undefined
): number {
  const sale = getOfferSalePrice(offer, variant);
  if (sale === null || variant.price <= 0) return 0;
  const pct = Math.ceil(((variant.price - sale) / variant.price) * 100);
  return Math.min(99, Math.max(1, pct));
}

/** Cheapest variant after the offer, used for “from ৳…” displays. */
export function getStartingVariant<
  T extends Pick<ProductVariant, "size" | "price">
>(product: { variants: T[] }, offer: Offer | null | undefined): T {
  return product.variants.reduce((lowest, current) =>
    getEffectivePrice(current, offer) < getEffectivePrice(lowest, offer)
      ? current
      : lowest
  );
}

export function productHasDiscount(
  product: { variants: Pick<ProductVariant, "size" | "price">[] },
  offer: Offer | null | undefined
): boolean {
  return product.variants.some((variant) => getOfferSalePrice(offer, variant) !== null);
}

export function getMaxDiscountPercent(
  product: { variants: Pick<ProductVariant, "size" | "price">[] },
  offer: Offer | null | undefined
): number {
  return Math.max(
    0,
    ...product.variants.map((variant) => getDiscountPercent(variant, offer))
  );
}

export function offerHasSizePrice(offer: Offer, size: VariantSize): boolean {
  return offer.prices.some((entry) => entry.size === size);
}
