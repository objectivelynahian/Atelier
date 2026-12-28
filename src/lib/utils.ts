import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import { resolveOfferForProduct } from "@/lib/offers";
import type {
  Collection,
  Offer,
  Product,
  ProductCollection,
  PublicProduct,
  PublicVariant,
} from "@/types/store";

export {
  getDiscountPercent,
  getEffectivePrice,
  getMaxDiscountPercent,
  getOfferSalePrice,
  getStartingVariant,
  productHasDiscount,
  resolveOfferForProduct,
  sortOffers,
} from "@/lib/offers";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);
}

export function formatBDT(amount: number): string {
  const rounded = Math.round(amount);
  const sign = rounded < 0 ? "-" : "";
  return `${sign}৳${Math.abs(rounded).toLocaleString("en-IN")}`;
}

export const MAX_ITEM_QUANTITY = 10;

/**
 * Substitute the configured store name into editable/static content. Supports
 * an explicit {storeName} token and legacy "Atelier" literals.
 */
export function applyStoreName(
  text: string,
  storeName: string | null | undefined
): string {
  const name = storeName?.trim() || "Atelier";
  return text
    .replace(/\{storeName\}/g, () => name)
    .replace(/\bAtelier\b/g, () => name);
}

export function sanitizeQuantity(
  raw: unknown,
  max: number = MAX_ITEM_QUANTITY
): { quantity: number; capped: boolean; valid: boolean } {
  const safeMax = Math.max(1, Math.floor(max));
  if (typeof raw === "string") {
    const trimmed = raw.trim();
    if (!trimmed || !/^\d+(\.\d+)?$/.test(trimmed)) {
      return { quantity: 1, capped: false, valid: false };
    }
    const parsed = Math.floor(Number(trimmed));
    if (!Number.isFinite(parsed) || parsed < 1) {
      return { quantity: 1, capped: false, valid: false };
    }
    if (parsed > safeMax) {
      return { quantity: safeMax, capped: true, valid: true };
    }
    return { quantity: parsed, capped: false, valid: true };
  }
  if (typeof raw !== "number" || !Number.isFinite(raw)) {
    return { quantity: 1, capped: false, valid: false };
  }
  const parsed = Math.floor(raw);
  if (parsed < 1) {
    return { quantity: 1, capped: false, valid: false };
  }
  if (parsed > safeMax) {
    return { quantity: safeMax, capped: true, valid: true };
  }
  return { quantity: parsed, capped: false, valid: true };
}

export function validateBDPhone(phone: string): boolean {
  const cleaned = phone.replace(/[\s\-()]/g, "");
  return /^(\+?880|0)1[3-9]\d{8}$/.test(cleaned);
}

/**
 * Strips admin-only `costPrice` from variants before exposing products to the
 * public storefront (PRD §5 & §7) and attaches the resolved offer.
 */
export function toPublicProduct(
  product: Product,
  productCollections: ProductCollection[],
  offers: Offer[]
): PublicProduct {
  const publicVariants: PublicVariant[] = product.variants.map(
    ({ costPrice: _omitted, ...rest }) => rest
  );
  const collectionIds = productCollections
    .filter((pc) => pc.productId === product.id)
    .map((pc) => pc.collectionId);

  return {
    ...product,
    variants: publicVariants,
    collectionIds,
    offer: resolveOfferForProduct(product.id, collectionIds, offers),
  };
}

export function getRelatedProducts(
  target: PublicProduct,
  allProducts: PublicProduct[],
  deliveredCounts: Record<string, number>,
  count = 4
): PublicProduct[] {
  const scored = allProducts
    .filter((p) => p.id !== target.id)
    .map((p) => {
      let score = 0;
      if (p.brand.toLowerCase() === target.brand.toLowerCase()) score += 4;
      for (const cid of p.collectionIds) {
        if (target.collectionIds.includes(cid)) score += 2.5;
      }
      if (p.inStock) score += 1;
      score += Math.min(2, (deliveredCounts[p.id] ?? 0) * 0.25);
      return { product: p, score };
    });

  scored.sort(
    (a, b) =>
      b.score - a.score ||
      b.product.createdAt.localeCompare(a.product.createdAt)
  );
  return scored.slice(0, count).map((s) => s.product);
}

export function getCollectionProductCount(
  collection: Collection,
  productCollections: ProductCollection[]
): number {
  return productCollections.filter((pc) => pc.collectionId === collection.id)
    .length;
}
