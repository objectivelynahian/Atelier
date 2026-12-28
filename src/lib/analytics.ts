import type {
  VariantSize,
  Order,
  OrderSource,
  OrderStatus,
  PaymentMethod,
  Product,
} from "@/types/store";

/**
 * Revenue earned from an order (PRD §4.2):
 * Product total only (subtotal minus order-level discount; excludes delivery charges).
 * Counts ONLY orders marked `delivered`.
 */
export function getOrderProductRevenue(order: Order): number {
  if (order.status !== "delivered") return 0;
  return Math.max(0, order.subtotal - order.discount);
}

export function getOrderProductCost(order: Order): number {
  if (order.status !== "delivered") return 0;
  return order.items.reduce(
    (sum, item) => sum + (item.costPrice ?? 0) * item.quantity,
    0
  );
}

export function getOrderProfit(order: Order): number {
  if (order.status !== "delivered") return 0;
  return getOrderProductRevenue(order) - getOrderProductCost(order);
}

export function getYearMonthKey(isoDate: string): string {
  const d = new Date(isoDate);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  return `${y}-${m}`;
}

export function formatMonthLabel(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(y, (m || 1) - 1, 1);
  return d.toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

export interface MonthlyHistoryRow {
  yearMonth: string; // YYYY-MM
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  deliveredOrders: number;
  totalOrders: number;
}

export interface CustomerMonthSummary {
  name: string;
  phone: string;
  orderCount: number;
  totalSpent: number; // delivered product revenue + total order value
}

export interface PerfumeSalesRow {
  productId: string;
  productName: string;
  brand: string;
  unitsSold: number;
  revenue: number;
  profit: number;
}

export interface SizeSalesRow {
  size: VariantSize;
  unitsSold: number;
  revenue: number;
}

export interface MonthlyReport {
  yearMonth: string;
  label: string;
  revenue: number;
  cost: number;
  profit: number;
  marginPercent: number;
  totalOrders: number;
  deliveredOrders: number;
  averageOrderValue: number;
  statusCounts: Record<OrderStatus, number>;
  orders: Order[];
  customers: CustomerMonthSummary[];
  topPerfumes: PerfumeSalesRow[];
  topSizes: SizeSalesRow[];
  revenueBySource: { source: OrderSource; revenue: number; orders: number }[];
  revenueByPayment: {
    method: PaymentMethod;
    revenue: number;
    orders: number;
  }[];
  previousMonth: {
    yearMonth: string;
    label: string;
    revenue: number;
    profit: number;
    deliveredOrders: number;
    revenueDeltaPct: number | null;
    profitDeltaPct: number | null;
    ordersDeltaPct: number | null;
  };
}

function pctDelta(current: number, previous: number): number | null {
  if (previous === 0) return current > 0 ? 100 : null;
  return Math.round(((current - previous) / previous) * 100);
}

export function getPreviousYearMonth(yearMonth: string): string {
  const [y, m] = yearMonth.split("-").map(Number);
  const d = new Date(y, m - 2, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export function computeRevenueHistory(orders: Order[]): MonthlyHistoryRow[] {
  const map = new Map<string, MonthlyHistoryRow>();

  for (const order of orders) {
    const key = getYearMonthKey(order.createdAt);
    let row = map.get(key);
    if (!row) {
      row = {
        yearMonth: key,
        label: formatMonthLabel(key),
        revenue: 0,
        cost: 0,
        profit: 0,
        deliveredOrders: 0,
        totalOrders: 0,
      };
      map.set(key, row);
    }
    row.totalOrders += 1;
    if (order.status === "delivered") {
      const rev = getOrderProductRevenue(order);
      const cost = getOrderProductCost(order);
      row.revenue += rev;
      row.cost += cost;
      row.profit += rev - cost;
      row.deliveredOrders += 1;
    }
  }

  return [...map.values()].sort((a, b) =>
    a.yearMonth.localeCompare(b.yearMonth)
  );
}

export function computeMonthlyReport(
  orders: Order[],
  yearMonth: string
): MonthlyReport {
  const monthOrders = orders
    .filter((o) => getYearMonthKey(o.createdAt) === yearMonth)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

  const statusCounts: Record<OrderStatus, number> = {
    pending: 0,
    confirmed: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
    refunded: 0,
  };

  let revenue = 0;
  let cost = 0;

  const customerMap = new Map<string, CustomerMonthSummary>();
  const perfumeMap = new Map<string, PerfumeSalesRow>();
  const sizeMap = new Map<VariantSize, SizeSalesRow>([
    [100, { size: 100, unitsSold: 0, revenue: 0 }],
    [250, { size: 250, unitsSold: 0, revenue: 0 }],
    [500, { size: 500, unitsSold: 0, revenue: 0 }],
    [1000, { size: 1000, unitsSold: 0, revenue: 0 }],
  ]);

  const sourceMap = new Map<
    OrderSource,
    { source: OrderSource; revenue: number; orders: number }
  >([
    ["website", { source: "website", revenue: 0, orders: 0 }],
    ["facebook", { source: "facebook", revenue: 0, orders: 0 }],
    ["messenger", { source: "messenger", revenue: 0, orders: 0 }],
    ["whatsapp", { source: "whatsapp", revenue: 0, orders: 0 }],
    ["phone", { source: "phone", revenue: 0, orders: 0 }],
    ["other", { source: "other", revenue: 0, orders: 0 }],
  ]);

  const paymentMap = new Map<
    PaymentMethod,
    { method: PaymentMethod; revenue: number; orders: number }
  >([
    ["cod", { method: "cod", revenue: 0, orders: 0 }],
    ["bkash", { method: "bkash", revenue: 0, orders: 0 }],
    ["other", { method: "other", revenue: 0, orders: 0 }],
  ]);

  for (const order of monthOrders) {
    statusCounts[order.status] += 1;

    const custKey = order.phone.replace(/\D/g, "") || order.customerName.toLowerCase();
    const existingCust = customerMap.get(custKey) ?? {
      name: order.customerName,
      phone: order.phone,
      orderCount: 0,
      totalSpent: 0,
    };
    existingCust.orderCount += 1;

    if (order.status === "delivered") {
      const orderRev = getOrderProductRevenue(order);
      const orderCost = getOrderProductCost(order);
      revenue += orderRev;
      cost += orderCost;
      existingCust.totalSpent += orderRev;

      const srcEntry = sourceMap.get(order.source);
      if (srcEntry) {
        srcEntry.revenue += orderRev;
        srcEntry.orders += 1;
      }

      const payEntry = paymentMap.get(order.paymentMethod);
      if (payEntry) {
        payEntry.revenue += orderRev;
        payEntry.orders += 1;
      }

      // Prorate order-level discount across items for clean per-item attribution
      const discountRatio =
        order.subtotal > 0 ? orderRev / order.subtotal : 1;

      for (const item of order.items) {
        const lineRev = Math.round(item.unitPrice * item.quantity * discountRatio);
        const lineCost = (item.costPrice ?? 0) * item.quantity;

        const perf = perfumeMap.get(item.productId) ?? {
          productId: item.productId,
          productName: item.productName,
          brand: item.brand,
          unitsSold: 0,
          revenue: 0,
          profit: 0,
        };
        perf.unitsSold += item.quantity;
        perf.revenue += lineRev;
        perf.profit += lineRev - lineCost;
        perfumeMap.set(item.productId, perf);

        const sz = sizeMap.get(item.size);
        if (sz) {
          sz.unitsSold += item.quantity;
          sz.revenue += lineRev;
        }
      }
    }

    customerMap.set(custKey, existingCust);
  }

  const profit = revenue - cost;
  const deliveredOrders = statusCounts.delivered;
  const averageOrderValue =
    deliveredOrders > 0 ? Math.round(revenue / deliveredOrders) : 0;
  const marginPercent = revenue > 0 ? Math.round((profit / revenue) * 100) : 0;

  // Previous month comparison
  const prevYM = getPreviousYearMonth(yearMonth);
  const prevDelivered = orders.filter(
    (o) => getYearMonthKey(o.createdAt) === prevYM && o.status === "delivered"
  );
  const prevRevenue = prevDelivered.reduce(
    (sum, o) => sum + getOrderProductRevenue(o),
    0
  );
  const prevProfit = prevDelivered.reduce(
    (sum, o) => sum + getOrderProfit(o),
    0
  );

  return {
    yearMonth,
    label: formatMonthLabel(yearMonth),
    revenue,
    cost,
    profit,
    marginPercent,
    totalOrders: monthOrders.length,
    deliveredOrders,
    averageOrderValue,
    statusCounts,
    orders: monthOrders,
    customers: [...customerMap.values()].sort(
      (a, b) => b.totalSpent - a.totalSpent || b.orderCount - a.orderCount
    ),
    topPerfumes: [...perfumeMap.values()].sort(
      (a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue
    ),
    topSizes: [...sizeMap.values()].sort((a, b) => b.unitsSold - a.unitsSold),
    revenueBySource: [...sourceMap.values()].filter(
      (s) => s.orders > 0 || s.source === "website" || s.source === "facebook" || s.source === "messenger"
    ),
    revenueByPayment: [...paymentMap.values()].filter(
      (p) => p.orders > 0 || p.method === "cod" || p.method === "bkash"
    ),
    previousMonth: {
      yearMonth: prevYM,
      label: formatMonthLabel(prevYM),
      revenue: prevRevenue,
      profit: prevProfit,
      deliveredOrders: prevDelivered.length,
      revenueDeltaPct: pctDelta(revenue, prevRevenue),
      profitDeltaPct: pctDelta(profit, prevProfit),
      ordersDeltaPct: pctDelta(deliveredOrders, prevDelivered.length),
    },
  };
}

/**
 * Counts delivered units per product across all time — drives Automatic Best Sellers (PRD §3.2 & §4.9).
 */
export function computeDeliveredProductCounts(
  orders: Order[]
): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const order of orders) {
    if (order.status !== "delivered") continue;
    for (const item of order.items) {
      counts[item.productId] = (counts[item.productId] ?? 0) + item.quantity;
    }
  }
  return counts;
}

export function computeAllTimeBestSellers(
  orders: Order[],
  products: Product[],
  limit = 6
): PerfumeSalesRow[] {
  const map = new Map<string, PerfumeSalesRow>();
  for (const order of orders) {
    if (order.status !== "delivered") continue;
    const rev = getOrderProductRevenue(order);
    const ratio = order.subtotal > 0 ? rev / order.subtotal : 1;
    for (const item of order.items) {
      const p = products.find((x) => x.id === item.productId);
      const row = map.get(item.productId) ?? {
        productId: item.productId,
        productName: p?.name ?? item.productName,
        brand: p?.brand ?? item.brand,
        unitsSold: 0,
        revenue: 0,
        profit: 0,
      };
      const lineRev = Math.round(item.unitPrice * item.quantity * ratio);
      const lineCost = (item.costPrice ?? 0) * item.quantity;
      row.unitsSold += item.quantity;
      row.revenue += lineRev;
      row.profit += lineRev - lineCost;
      map.set(item.productId, row);
    }
  }
  return [...map.values()]
    .sort((a, b) => b.unitsSold - a.unitsSold || b.revenue - a.revenue)
    .slice(0, limit);
}
