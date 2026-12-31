"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { toast } from "sonner";
import { useStorefront } from "@/context/StorefrontContext";
import { getEffectivePrice, MAX_ITEM_QUANTITY } from "@/lib/utils";
import type {
  CartLine,
  VariantSize,
  DeliveryArea,
  PublicVariant,
  StorefrontProduct,
} from "@/types/store";

const STORAGE_KEY = "atelier_cart_v2";

/**
 * Carts saved before legacy size values changed still contain old entries.
 * Normalise them to the current size (merging duplicates) so old sessions
 * keep working.
 */
function normalizePersistedCartItems(raw: unknown): CartLine[] {
  if (!Array.isArray(raw)) return [];

  const merged = new Map<string, CartLine>();

  for (const entry of raw) {
    if (!entry || typeof entry !== "object") continue;
    const item = entry as Partial<CartLine>;
    if (typeof item.productId !== "string" || !item.productId) continue;

    const rawSize =
      typeof item.size === "string"
        ? item.size.trim()
        : String(item.size ?? "").trim();
    const size = rawSize === "6" ? "5" : rawSize;
    if (!size) continue;

    const rawQty = Number(item.quantity);
    const quantity = Math.max(
      1,
      Math.min(
        MAX_ITEM_QUANTITY,
        Math.floor(Number.isFinite(rawQty) ? rawQty : 1)
      )
    );

    const key = `${item.productId}:${size}`;
    const existing = merged.get(key);
    if (existing) {
      existing.quantity = Math.min(
        MAX_ITEM_QUANTITY,
        existing.quantity + quantity
      );
    } else {
      merged.set(key, { productId: item.productId, size, quantity });
    }
  }

  return [...merged.values()];
}

export interface HydratedCartItem {
  item: CartLine;
  product: StorefrontProduct;
  variant: PublicVariant;
  unitOriginalPrice: number;
  unitPrice: number;
  lineOriginalTotal: number;
  lineTotal: number;
  inStock: boolean;
}

interface PersistedCart {
  items: CartLine[];
  deliveryArea: DeliveryArea;
}

interface CartContextValue {
  items: HydratedCartItem[];
  hydrated: boolean;
  itemCount: number;
  isDrawerOpen: boolean;
  openDrawer: () => void;
  closeDrawer: () => void;
  addItem: (
    productId: string,
    size: VariantSize,
    quantity?: number,
    options?: { openCart?: boolean; silent?: boolean }
  ) => void;
  removeItem: (productId: string, size: VariantSize) => void;
  updateQuantity: (productId: string, size: VariantSize, quantity: number) => void;
  updateItemSize: (
    productId: string,
    oldSize: VariantSize,
    newSize: VariantSize
  ) => void;
  clearCart: () => void;
  hasOutOfStockItems: boolean;
  deliveryArea: DeliveryArea;
  setDeliveryArea: (area: DeliveryArea) => void;
  originalSubtotal: number;
  subtotal: number;
  totalSavings: number;
  deliveryFee: number;
  grandTotal: number;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }) {
  const { products, settings } = useStorefront();
  const [rawItems, setRawItems] = useState<CartLine[]>([]);
  const [deliveryArea, setDeliveryArea] =
    useState<DeliveryArea>("inside_dhaka");
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<PersistedCart>;
        if (Array.isArray(parsed.items)) {
          setRawItems(normalizePersistedCartItems(parsed.items));
        }
        if (
          parsed.deliveryArea === "inside_dhaka" ||
          parsed.deliveryArea === "outside_dhaka"
        ) {
          setDeliveryArea(parsed.deliveryArea);
        }
      }
    } catch {
      // ignore storage errors
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      const payload: PersistedCart = { items: rawItems, deliveryArea };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // ignore quota errors
    }
  }, [rawItems, deliveryArea, hydrated]);

  const items = useMemo<HydratedCartItem[]>(() => {
    return rawItems
      .map((item) => {
        const product = products.find((p) => p.id === item.productId);
        if (!product) return null;
        const variant =
          product.variants.find((v) => v.size === item.size) ??
          product.variants[0];
        const unitPrice = getEffectivePrice(variant, product.offer);
        return {
          item,
          product,
          variant,
          unitOriginalPrice: variant.price,
          unitPrice,
          lineOriginalTotal: variant.price * item.quantity,
          lineTotal: unitPrice * item.quantity,
          inStock: product.inStock,
        };
      })
      .filter((x): x is HydratedCartItem => x !== null);
  }, [rawItems, products]);

  const itemCount = useMemo(
    () => items.reduce((acc, i) => acc + i.item.quantity, 0),
    [items]
  );

  const hasOutOfStockItems = useMemo(
    () => items.some((i) => !i.inStock),
    [items]
  );

  const originalSubtotal = useMemo(
    () => items.reduce((acc, i) => acc + i.lineOriginalTotal, 0),
    [items]
  );

  const subtotal = useMemo(
    () => items.reduce((acc, i) => acc + i.lineTotal, 0),
    [items]
  );

  const totalSavings = Math.max(0, originalSubtotal - subtotal);

  const deliveryFee =
    items.length === 0
      ? 0
      : deliveryArea === "inside_dhaka"
      ? settings.deliveryInsideDhaka
      : settings.deliveryOutsideDhaka;

  const grandTotal = subtotal + deliveryFee;

  const openDrawer = useCallback(() => setIsDrawerOpen(true), []);
  const closeDrawer = useCallback(() => setIsDrawerOpen(false), []);

  const addItem = useCallback(
    (
      productId: string,
      size: VariantSize,
      quantity = 1,
      options?: { openCart?: boolean; silent?: boolean }
    ) => {
      const product = products.find((p) => p.id === productId);
      if (!product) return;
      if (!product.inStock) {
        toast.error(`${product.name} is currently out of stock.`);
        return;
      }

      let hitCap = false;
      setRawItems((prev) => {
        const idx = prev.findIndex(
          (i) => i.productId === productId && i.size === size
        );
        const safeQty = Math.max(1, Math.floor(Number(quantity) || 1));
        if (idx >= 0) {
          const next = [...prev];
          const sum = next[idx].quantity + safeQty;
          if (sum > MAX_ITEM_QUANTITY) hitCap = true;
          next[idx] = {
            ...next[idx],
            quantity: Math.min(MAX_ITEM_QUANTITY, sum),
          };
          return next;
        }
        if (safeQty > MAX_ITEM_QUANTITY) hitCap = true;
        return [
          ...prev,
          { productId, size, quantity: Math.min(MAX_ITEM_QUANTITY, safeQty) },
        ];
      });

      if (hitCap) {
        toast.info(`Maximum ${MAX_ITEM_QUANTITY} units allowed per item.`);
      } else if (!options?.silent) {
        toast.success(`Added ${product.brand} ${product.name} (Size ${size})`);
      }
      if (options?.openCart) {
        setIsDrawerOpen(true);
      }
    },
    [products]
  );

  const removeItem = useCallback((productId: string, size: VariantSize) => {
    setRawItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.size === size))
    );
  }, []);

  const updateQuantity = useCallback(
    (productId: string, size: VariantSize, quantity: number) => {
      if (!Number.isFinite(quantity)) return;
      const floored = Math.floor(quantity);
      if (floored <= 0) {
        removeItem(productId, size);
        return;
      }
      const capped = Math.min(MAX_ITEM_QUANTITY, floored);
      if (floored > MAX_ITEM_QUANTITY) {
        toast.info(`Maximum ${MAX_ITEM_QUANTITY} units allowed per item.`);
      }
      setRawItems((prev) =>
        prev.map((i) =>
          i.productId === productId && i.size === size
            ? { ...i, quantity: capped }
            : i
        )
      );
    },
    [removeItem]
  );

  const updateItemSize = useCallback(
    (productId: string, oldSize: VariantSize, newSize: VariantSize) => {
      if (oldSize === newSize) return;
      setRawItems((prev) => {
        const current = prev.find(
          (i) => i.productId === productId && i.size === oldSize
        );
        if (!current) return prev;

        const existingTarget = prev.find(
          (i) => i.productId === productId && i.size === newSize
        );

        if (existingTarget) {
          return prev
            .filter((i) => !(i.productId === productId && i.size === oldSize))
            .map((i) =>
              i.productId === productId && i.size === newSize
                ? {
                    ...i,
                    quantity: Math.min(
                      MAX_ITEM_QUANTITY,
                      i.quantity + current.quantity
                    ),
                  }
                : i
            );
        }

        return prev.map((i) =>
          i.productId === productId && i.size === oldSize
            ? { ...i, size: newSize }
            : i
        );
      });
    },
    []
  );

  const clearCart = useCallback(() => {
    setRawItems([]);
  }, []);

  const value = useMemo<CartContextValue>(
    () => ({
      items,
      hydrated,
      itemCount,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addItem,
      removeItem,
      updateQuantity,
      updateItemSize,
      clearCart,
      hasOutOfStockItems,
      deliveryArea,
      setDeliveryArea,
      originalSubtotal,
      subtotal,
      totalSavings,
      deliveryFee,
      grandTotal,
    }),
    [
      items,
      hydrated,
      itemCount,
      isDrawerOpen,
      openDrawer,
      closeDrawer,
      addItem,
      removeItem,
      updateQuantity,
      updateItemSize,
      clearCart,
      hasOutOfStockItems,
      deliveryArea,
      originalSubtotal,
      subtotal,
      totalSavings,
      deliveryFee,
      grandTotal,
    ]
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used within CartProvider");
  return ctx;
}
