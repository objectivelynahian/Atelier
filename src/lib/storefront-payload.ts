import type { PublicStorefrontPayload } from "@/lib/db";
import type {
  ClientStorefrontPayload,
  StorefrontProduct,
} from "@/types/store";

/** Strip server-only detail fields before serializing to the client. */
export function toClientStorefrontPayload(
  payload: PublicStorefrontPayload
): ClientStorefrontPayload {
  const products: StorefrontProduct[] = payload.products.map((product) => {
    const {
      description: _description,
      category: _category,
      edition: _edition,
      material: _material,
      updatedAt: _updatedAt,
      ...lean
    } = product;
    return lean;
  });

  return {
    products,
    collections: payload.collections,
    banners: payload.banners,
    settings: payload.settings,
    homepage: payload.homepage,
    deliveredCounts: payload.deliveredCounts,
  };
}
