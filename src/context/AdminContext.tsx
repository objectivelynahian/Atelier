"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import type {
  AboutConfig,
  BannerMessage,
  Collection,
  HomepageConfig,
  Offer,
  Order,
  PoliciesConfig,
  Product,
  ProductCollection,
  RestockRequest,
  Settings,
} from "@/types/store";

export interface AdminStatePayload {
  products: Product[];
  collections: Collection[];
  productCollections: ProductCollection[];
  orders: Order[];
  banners: BannerMessage[];
  restockRequests: RestockRequest[];
  offers: Offer[];
  settings: Settings;
  homepage: HomepageConfig;
  policies: PoliciesConfig;
  about: AboutConfig;
  unseenOrders: number;
  unseenRestockRequests: number;
  adminIdentifier: string;
}

interface AdminContextValue {
  loading: boolean;
  authenticated: boolean;
  state: AdminStatePayload | null;
  unseenOrders: number;
  unseenRestockRequests: number;
  refresh: () => Promise<void>;
  logout: () => Promise<void>;
}

const AdminContext = createContext<AdminContextValue | null>(null);

export function AdminProvider({ children }: { children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();
  const isLoginPage = pathname === "/admin/login";

  const [loading, setLoading] = useState(!isLoginPage);
  const [authenticated, setAuthenticated] = useState(false);
  const [state, setState] = useState<AdminStatePayload | null>(null);
  const [unseenOrders, setUnseenOrders] = useState(0);
  const [unseenRestockRequests, setUnseenRestockRequests] = useState(0);
  const unseenCountsRef = useRef({ orders: 0, restocks: 0 });
  // Guards against out-of-order /api/admin/state responses overwriting newer data.
  const refreshSeqRef = useRef(0);

  const refresh = useCallback(async () => {
    const seq = ++refreshSeqRef.current;
    try {
      const res = await fetch("/api/admin/state", { cache: "no-store" });
      // A newer refresh started while this one was in flight — discard this
      // response so an older snapshot cannot overwrite newer status changes.
      if (seq !== refreshSeqRef.current) return;

      if (res.status === 401) {
        setAuthenticated(false);
        setState(null);
        setUnseenOrders(0);
        setUnseenRestockRequests(0);
        unseenCountsRef.current = { orders: 0, restocks: 0 };
        if (!isLoginPage) {
          router.replace("/admin/login");
        }
        return;
      }
      if (!res.ok) return;
      const json = (await res.json()) as AdminStatePayload;
      if (seq !== refreshSeqRef.current) return;

      setAuthenticated(true);
      setState(json);
      setUnseenOrders(json.unseenOrders);
      setUnseenRestockRequests(json.unseenRestockRequests ?? 0);
      unseenCountsRef.current = {
        orders: json.unseenOrders,
        restocks: json.unseenRestockRequests ?? 0,
      };
    } catch {
      // ignore transient network errors
    } finally {
      if (seq === refreshSeqRef.current) {
        setLoading(false);
      }
    }
  }, [isLoginPage, router]);

  useEffect(() => {
    if (isLoginPage) {
      setLoading(false);
      return;
    }
    refresh();
  }, [isLoginPage, refresh]);

  // Poll for new unseen orders/restock requests & session expiry every 12 seconds
  useEffect(() => {
    if (isLoginPage || !authenticated) return;
    const timer = window.setInterval(async () => {
      try {
        const res = await fetch("/api/admin/auth/me", { cache: "no-store" });
        if (res.status === 401) {
          setAuthenticated(false);
          setState(null);
          router.replace("/admin/login?expired=1");
          return;
        }
        if (res.ok) {
          const json = (await res.json()) as {
            unseenOrders?: number;
            unseenRestockRequests?: number;
          };
          const nextOrders =
            typeof json.unseenOrders === "number" ? json.unseenOrders : null;
          const nextRestocks =
            typeof json.unseenRestockRequests === "number"
              ? json.unseenRestockRequests
              : null;

          if (
            (nextOrders !== null &&
              nextOrders !== unseenCountsRef.current.orders) ||
            (nextRestocks !== null &&
              nextRestocks !== unseenCountsRef.current.restocks)
          ) {
            refresh();
          }
        }
      } catch {
        // ignore poll failure
      }
    }, 12000);
    return () => window.clearInterval(timer);
  }, [isLoginPage, authenticated, refresh, router]);

  const logout = useCallback(async () => {
    await fetch("/api/admin/auth/logout", { method: "POST" });
    setAuthenticated(false);
    setState(null);
    setUnseenOrders(0);
    setUnseenRestockRequests(0);
    unseenCountsRef.current = { orders: 0, restocks: 0 };
    router.replace("/admin/login");
  }, [router]);

  const value = useMemo<AdminContextValue>(
    () => ({
      loading,
      authenticated,
      state,
      unseenOrders,
      unseenRestockRequests,
      refresh,
      logout,
    }),
    [loading, authenticated, state, unseenOrders, unseenRestockRequests, refresh, logout]
  );

  return (
    <AdminContext.Provider value={value}>{children}</AdminContext.Provider>
  );
}

export function useAdmin(): AdminContextValue {
  const ctx = useContext(AdminContext);
  if (!ctx) throw new Error("useAdmin must be used within AdminProvider");
  return ctx;
}
