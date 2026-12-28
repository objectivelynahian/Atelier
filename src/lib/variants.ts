import type { ProductVariant } from "@/types/store";

export const MAX_VARIANTS_PER_PRODUCT = 100;

export interface ProductVariantInput {
  size?: unknown;
  price?: unknown;
  costPrice?: unknown;
}

/**
 * Validate and normalise admin/CSV product variants. Size labels are
 * free-form non-empty strings; order is preserved.
 */
export function parseProductVariants(
  raw: unknown
): { variants: ProductVariant[] } | { error: string } {
  if (!Array.isArray(raw)) {
    return { error: "Provide at least one size." };
  }
  if (raw.length === 0) {
    return { error: "Add at least one size." };
  }
  if (raw.length > MAX_VARIANTS_PER_PRODUCT) {
    return {
      error: `A product can have at most ${MAX_VARIANTS_PER_PRODUCT} sizes.`,
    };
  }

  const variants: ProductVariant[] = [];
  const seenSizes = new Set<string>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") {
      return { error: "Invalid size entry." };
    }
    const candidate = entry as ProductVariantInput;
    const size =
      typeof candidate.size === "string" ? candidate.size.trim() : "";
    if (!size) {
      return { error: "Each size needs a name." };
    }
    if (seenSizes.has(size)) {
      return { error: `Duplicate size name "${size}".` };
    }
    seenSizes.add(size);

    const priceRaw = Number(candidate.price);
    const price = Math.round(priceRaw);
    if (
      candidate.price === "" ||
      candidate.price === null ||
      candidate.price === undefined ||
      !Number.isFinite(priceRaw) ||
      price <= 0
    ) {
      return { error: `Enter a valid price for "${size}".` };
    }

    const costRaw = candidate.costPrice;
    let costPrice: number | null = null;
    if (costRaw !== null && costRaw !== undefined && String(costRaw).trim() !== "") {
      const costNumber = Number(costRaw);
      if (!Number.isFinite(costNumber) || costNumber < 0) {
        return { error: `Enter a valid cost price for "${size}".` };
      }
      costPrice = Math.round(costNumber);
    }

    variants.push({ size, price, costPrice });
  }

  return { variants };
}
