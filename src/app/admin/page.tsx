"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import {
  ArrowDownRight,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Clock,
  DollarSign,
  PlusCircle,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { useAdmin } from "@/context/AdminContext";
import {
  computeAllTimeBestSellers,
  computeMonthlyReport,
  computeRevenueHistory,
  formatMonthLabel,
  getYearMonthKey,
} from "@/lib/analytics";
import { formatBDT } from "@/lib/utils";
import {
  OrderStatusBadge,
  PAYMENT_LABELS,
  SOURCE_LABELS,
} from "@/components/admin/StatusBadge";

type TabKey = "overview" | "monthly" | "history";

function DeltaChip({ pct, vsLabel }: { pct: number | null; vsLabel: string }) {
  if (pct === null) {
    return (
      <span className="text-[11px] text-brand-bg/50">No {vsLabel} data</span>
    );
  }
  const positive = pct >= 0;
  return (
    <span
      className={`inline-flex items-center gap-0.5 text-[11px] font-semibold ${
        positive ? "text-emerald-800" : "text-rose-700"
      }`}
    >
      {positive ? (
        <ArrowUpRight className="h-3.5 w-3.5" />
      ) : (
        <ArrowDownRight className="h-3.5 w-3.5" />
      )}
      {positive ? `+${pct}%` : `${pct}%`} vs {vsLabel}
    </span>
  );
}

export default function AdminDashboardPage() {
  const { state } = useAdmin();
  const [tab, setTab] = useState<TabKey>("overview");

  const orders = state?.orders ?? [];
  const products = state?.products ?? [];

  const history = useMemo(() => computeRevenueHistory(orders), [orders]);

  // Default to the latest month present in orders (or current month)
  const availableMonths = useMemo(() => {
    const keys = new Set(history.map((h) => h.yearMonth));
    keys.add(getYearMonthKey(new Date().toISOString()));
    return [...keys].sort().reverse();
  }, [history]);

  const [selectedMonth, setSelectedMonth] = useState<string>(
    () => availableMonths[0] || getYearMonthKey(new Date().toISOString())
  );

  const currentMonthKey = availableMonths[0] || getYearMonthKey(new Date().toISOString());
  const currentMonthReport = useMemo(
    () => computeMonthlyReport(orders, currentMonthKey),
    [orders, currentMonthKey]
  );

  const selectedReport = useMemo(
    () => computeMonthlyReport(orders, selectedMonth),
    [orders, selectedMonth]
  );

  const pendingTotal = useMemo(
    () => orders.filter((o) => o.status === "pending").length,
    [orders]
  );

  const bestSellers = useMemo(
    () => computeAllTimeBestSellers(orders, products, 6),
    [orders, products]
  );

  const maxHistoryRev = Math.max(1, ...history.map((h) => h.revenue));

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-brand-bg/[0.12] pb-5">
        <div>
          <h1 className="font-serif text-3xl font-normal text-brand-bg sm:text-4xl">
            Dashboard &amp; Analytics
          </h1>
          <p className="mt-1 text-xs text-brand-bg/65">
            Revenue counts Delivered orders only (product total, excluding delivery
            charges).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <Link
            href="/admin/orders/new"
            className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-bg px-4 text-xs font-semibold text-brand-text transition hover:bg-brand-bg"
          >
            <PlusCircle className="h-4 w-4" />
            <span>Create Order</span>
          </Link>
        </div>
      </div>

      {/* View Tabs */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            { key: "overview", label: "Overview", icon: BarChart3 },
            { key: "monthly", label: "Monthly Report", icon: Calendar },
            { key: "history", label: "Revenue History", icon: TrendingUp },
          ] as const
        ).map((t) => {
          const Icon = t.icon;
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setTab(t.key)}
              className={`inline-flex h-9 items-center gap-2 rounded-lg px-4 text-xs font-semibold transition ${
                active
                  ? "bg-brand-bg text-brand-text"
                  : "border border-brand-bg/15 bg-white text-brand-bg hover:border-brand-accent"
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: OVERVIEW ==================== */}
      {tab === "overview" && (
        <div className="space-y-6">
          {/* 4 Key Figures (PRD §4.2) */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-brand-bg/60">
                <span>Revenue ({currentMonthReport.label})</span>
                <DollarSign className="h-4 w-4 text-brand-accent-dark" />
              </div>
              <p className="mt-2 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {formatBDT(currentMonthReport.revenue)}
              </p>
              <div className="mt-2 flex items-center justify-between">
                <DeltaChip
                  pct={currentMonthReport.previousMonth.revenueDeltaPct}
                  vsLabel={currentMonthReport.previousMonth.label}
                />
                <span className="text-[11px] font-medium text-brand-accent-dark">
                  Profit {formatBDT(currentMonthReport.profit)}
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-brand-bg/60">
                <span>Orders ({currentMonthReport.label})</span>
                <ShoppingBag className="h-4 w-4 text-brand-accent-dark" />
              </div>
              <p className="mt-2 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {currentMonthReport.totalOrders}
              </p>
              <p className="mt-2 text-[11px] text-brand-bg/60">
                {currentMonthReport.deliveredOrders} delivered ·{" "}
                {currentMonthReport.statusCounts.pending} pending
              </p>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-brand-bg/60">
                <span>Average Order Value</span>
                <TrendingUp className="h-4 w-4 text-brand-accent-dark" />
              </div>
              <p className="mt-2 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {formatBDT(currentMonthReport.averageOrderValue)}
              </p>
              <p className="mt-2 text-[11px] text-brand-bg/60">
                Delivered orders product average
              </p>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <div className="flex items-center justify-between text-xs text-brand-bg/60">
                <span>Pending Orders (All Time)</span>
                <Clock className="h-4 w-4 text-amber-700" />
              </div>
              <p className="mt-2 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {pendingTotal}
              </p>
              <Link
                href="/admin/orders?status=pending"
                className="mt-2 inline-block text-[11px] font-semibold text-brand-accent-dark hover:underline"
              >
                Review pending queue →
              </Link>
            </div>
          </div>

          {/* Monthly Revenue Chart + Monthly Table */}
          <div className="grid gap-6 lg:grid-cols-12">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 lg:col-span-7">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-2xl text-brand-bg">
                    Monthly Revenue &amp; Profit
                  </h2>
                  <p className="text-xs text-brand-bg/55">
                    Delivered product revenue (primary) vs net profit (accent)
                  </p>
                </div>
              </div>

              <div className="mt-6 flex h-56 items-end gap-4 border-b border-brand-bg/[0.12] pb-3">
                {history.map((row) => {
                  const revPct = Math.max(
                    4,
                    Math.round((row.revenue / maxHistoryRev) * 100)
                  );
                  const profPct = Math.max(
                    3,
                    Math.round((Math.max(0, row.profit) / maxHistoryRev) * 100)
                  );
                  return (
                    <div
                      key={row.yearMonth}
                      className="flex h-full flex-1 flex-col items-center justify-end gap-2"
                    >
                      <span className="text-[11px] font-semibold tabular-nums text-brand-bg">
                        {formatBDT(row.revenue)}
                      </span>
                      <div className="flex h-40 w-full max-w-[76px] items-end justify-center gap-1.5">
                        <div
                          title={`Revenue: ${formatBDT(row.revenue)}`}
                          style={{ height: `${revPct}%` }}
                          className="w-1/2 rounded-t bg-brand-bg transition-all"
                        />
                        <div
                          title={`Profit: ${formatBDT(row.profit)}`}
                          style={{ height: `${profPct}%` }}
                          className="w-1/2 rounded-t bg-brand-accent transition-all"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedMonth(row.yearMonth);
                          setTab("monthly");
                        }}
                        className="text-[11px] font-medium text-brand-bg/75 hover:text-brand-bg hover:underline"
                      >
                        {row.label}
                      </button>
                    </div>
                  );
                })}
              </div>

              {/* Monthly Revenue Table (PRD §4.2) */}
              <div className="mt-5 overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-bg/10 text-brand-bg/55">
                      <th className="py-2 font-semibold">Month</th>
                      <th className="py-2 text-right font-semibold">Delivered</th>
                      <th className="py-2 text-right font-semibold">Revenue</th>
                      <th className="py-2 text-right font-semibold">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                    {[...history].reverse().map((row) => (
                      <tr key={row.yearMonth} className="hover:bg-[#F7F3EB]/60">
                        <td className="py-2.5 font-medium text-brand-bg">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedMonth(row.yearMonth);
                              setTab("monthly");
                            }}
                            className="hover:underline"
                          >
                            {row.label}
                          </button>
                        </td>
                        <td className="py-2.5 text-right text-brand-bg/70">
                          {row.deliveredOrders} / {row.totalOrders}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-brand-bg">
                          {formatBDT(row.revenue)}
                        </td>
                        <td className="py-2.5 text-right font-semibold text-emerald-800">
                          {formatBDT(row.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Best-Selling (PRD §4.2) */}
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6 lg:col-span-5">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="font-serif text-2xl text-brand-bg">
                    Bestsellers
                  </h2>
                  <p className="text-xs text-brand-bg/55">
                    Ranked by delivered units across all channels
                  </p>
                </div>
              </div>

              <ul className="mt-5 divide-y divide-brand-bg/10">
                {bestSellers.map((item, idx) => (
                  <li
                    key={item.productId}
                    className="flex items-center justify-between gap-3 py-3 text-sm"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#F7F3EB] text-xs font-semibold text-brand-accent-dark">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="truncate font-medium text-brand-bg">
                          {item.productName}
                        </p>
                        <p className="text-[11px] text-brand-bg/55">
                          {item.brand} · {item.unitsSold} decant
                          {item.unitsSold === 1 ? "" : "s"}
                        </p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-xs font-semibold text-brand-bg">
                        {formatBDT(item.revenue)}
                      </p>
                      <p className="text-[11px] text-emerald-800">
                        +{formatBDT(item.profit)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 2: MONTHLY REPORT (PRD §4.2) ==================== */}
      {tab === "monthly" && (
        <div className="space-y-6">
          {/* Month / Year Picker */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-brand-bg/[0.12] bg-white p-5">
            <div>
              <h2 className="font-serif text-2xl text-brand-bg">
                Monthly Report — {selectedReport.label}
              </h2>
              <p className="text-xs text-brand-bg/60">
                Comparing against {selectedReport.previousMonth.label} · Delivered
                orders only for revenue &amp; profit
              </p>
            </div>
            <div className="flex items-center gap-2">
              <label
                htmlFor="report-month"
                className="text-xs font-semibold text-brand-bg"
              >
                Month &amp; Year:
              </label>
              <select
                id="report-month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="h-9 rounded-lg border border-brand-bg/20 bg-[#F7F3EB]/60 px-3 text-xs font-semibold text-brand-bg focus:border-brand-bg focus:outline-none"
              >
                {availableMonths.map((ym) => {
                  const found = history.find((h) => h.yearMonth === ym);
                  return (
                    <option key={ym} value={ym}>
                      {found?.label ?? formatMonthLabel(ym)}
                    </option>
                  );
                })}
              </select>
            </div>
          </div>

          {/* KPI Strip with Previous Month Comparison */}
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <p className="text-xs text-brand-bg/60">Total Revenue</p>
              <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {formatBDT(selectedReport.revenue)}
              </p>
              <div className="mt-2">
                <DeltaChip
                  pct={selectedReport.previousMonth.revenueDeltaPct}
                  vsLabel={selectedReport.previousMonth.label}
                />
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <p className="text-xs text-brand-bg/60">Total Profit</p>
              <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-emerald-900">
                {formatBDT(selectedReport.profit)}
              </p>
              <div className="mt-2 flex items-center justify-between">
                <DeltaChip
                  pct={selectedReport.previousMonth.profitDeltaPct}
                  vsLabel={selectedReport.previousMonth.label}
                />
                <span className="text-[11px] font-semibold text-brand-accent-dark">
                  {selectedReport.marginPercent}% margin
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <p className="text-xs text-brand-bg/60">Total Orders</p>
              <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {selectedReport.totalOrders}
              </p>
              <p className="mt-2 text-[11px] text-brand-bg/65">
                Del: {selectedReport.statusCounts.delivered} · Pen:{" "}
                {selectedReport.statusCounts.pending} · Can:{" "}
                {selectedReport.statusCounts.cancelled} · Ref:{" "}
                {selectedReport.statusCounts.refunded}
              </p>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <p className="text-xs text-brand-bg/60">Average Order Value</p>
              <p className="mt-1.5 font-serif text-3xl font-medium tabular-nums text-brand-bg">
                {formatBDT(selectedReport.averageOrderValue)}
              </p>
              <p className="mt-2 text-[11px] text-brand-bg/60">
                Product cost: {formatBDT(selectedReport.cost)}
              </p>
            </div>
          </div>

          {/* Splits: By Source, By Payment, By Size */}
          <div className="grid gap-6 lg:grid-cols-3">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <h3 className="font-serif text-xl text-brand-bg">
                Revenue by Source
              </h3>
              <div className="mt-4 space-y-3 text-xs">
                {selectedReport.revenueBySource.map((row) => {
                  const pct =
                    selectedReport.revenue > 0
                      ? Math.round((row.revenue / selectedReport.revenue) * 100)
                      : 0;
                  return (
                    <div key={row.source}>
                      <div className="flex justify-between">
                        <span className="font-medium text-brand-bg">
                          {SOURCE_LABELS[row.source]} ({row.orders})
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatBDT(row.revenue)} · {pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-brand-bg/10">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-brand-bg"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <h3 className="font-serif text-xl text-brand-bg">
                Revenue by Payment
              </h3>
              <div className="mt-4 space-y-3 text-xs">
                {selectedReport.revenueByPayment.map((row) => {
                  const pct =
                    selectedReport.revenue > 0
                      ? Math.round((row.revenue / selectedReport.revenue) * 100)
                      : 0;
                  return (
                    <div key={row.method}>
                      <div className="flex justify-between">
                        <span className="font-medium text-brand-bg">
                          {PAYMENT_LABELS[row.method]} ({row.orders})
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatBDT(row.revenue)} · {pct}%
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-brand-bg/10">
                        <div
                          style={{ width: `${pct}%` }}
                          className="h-full bg-brand-accent"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <h3 className="font-serif text-xl text-brand-bg">
                Top Decant Sizes
              </h3>
              <div className="mt-4 space-y-2.5 text-xs tabular-nums">
                {selectedReport.topSizes.map((row) => (
                  <div
                    key={row.size}
                    className="flex items-center justify-between rounded-lg bg-[#F7F3EB]/70 px-3 py-2"
                  >
                    <span className="font-semibold text-brand-bg">
                      {row.size} ml
                    </span>
                    <span className="text-brand-bg/70">
                      {row.unitsSold} sold
                    </span>
                    <span className="font-semibold text-brand-bg">
                      {formatBDT(row.revenue)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Top Products & Customers of the Month */}
          <div className="grid gap-6 lg:grid-cols-2">
            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <h3 className="font-serif text-xl text-brand-bg">
                Top Perfumes in {selectedReport.label}
              </h3>
              {selectedReport.topPerfumes.length === 0 ? (
                <p className="mt-4 text-xs text-brand-bg/55">
                  No delivered perfumes in this month yet.
                </p>
              ) : (
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-bg/10 text-brand-bg/55">
                      <th className="py-2">Perfume</th>
                      <th className="py-2 text-right">Units</th>
                      <th className="py-2 text-right">Revenue</th>
                      <th className="py-2 text-right">Profit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                    {selectedReport.topPerfumes.slice(0, 8).map((p) => (
                      <tr key={p.productId}>
                        <td className="py-2">
                          <span className="font-medium text-brand-bg">
                            {p.productName}
                          </span>
                          <span className="ml-1.5 text-[11px] text-brand-bg/50">
                            {p.brand}
                          </span>
                        </td>
                        <td className="py-2 text-right">{p.unitsSold}</td>
                        <td className="py-2 text-right font-semibold">
                          {formatBDT(p.revenue)}
                        </td>
                        <td className="py-2 text-right text-emerald-800">
                          {formatBDT(p.profit)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
              <h3 className="font-serif text-xl text-brand-bg">
                Customers in {selectedReport.label} ({selectedReport.customers.length})
              </h3>
              {selectedReport.customers.length === 0 ? (
                <p className="mt-4 text-xs text-brand-bg/55">
                  No orders in this month.
                </p>
              ) : (
                <table className="mt-3 w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-brand-bg/10 text-brand-bg/55">
                      <th className="py-2">Customer</th>
                      <th className="py-2 text-right">Orders</th>
                      <th className="py-2 text-right">Delivered Spend</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                    {selectedReport.customers.map((c) => (
                      <tr key={c.phone + c.name}>
                        <td className="py-2">
                          <span className="font-medium text-brand-bg">
                            {c.name}
                          </span>
                          <span className="ml-2 text-[11px] text-brand-bg/50">
                            {c.phone}
                          </span>
                        </td>
                        <td className="py-2 text-right">{c.orderCount}</td>
                        <td className="py-2 text-right font-semibold">
                          {formatBDT(c.totalSpent)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>

          {/* Full Month Orders List (PRD §4.2) */}
          <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-5">
            <h3 className="font-serif text-xl text-brand-bg">
              All Orders in {selectedReport.label} ({selectedReport.orders.length})
            </h3>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-brand-bg/[0.12] text-brand-bg/55">
                    <th className="py-2.5 pr-3">Order #</th>
                    <th className="py-2.5 pr-3">Date</th>
                    <th className="py-2.5 pr-3">Customer</th>
                    <th className="py-2.5 pr-3">Perfumes &amp; Sizes</th>
                    <th className="py-2.5 pr-3">Source</th>
                    <th className="py-2.5 pr-3">Payment</th>
                    <th className="py-2.5 pr-3 text-right">Amount</th>
                    <th className="py-2.5">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-brand-bg/[0.08]">
                  {selectedReport.orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-[#F7F3EB]/60">
                      <td className="py-2.5 pr-3 font-mono font-semibold">
                        <Link
                          href={`/admin/orders/${ord.id}`}
                          className="text-brand-bg hover:underline"
                        >
                          {ord.orderNumber}
                        </Link>
                      </td>
                      <td className="py-2.5 pr-3 whitespace-nowrap text-brand-bg/65">
                        {new Date(ord.createdAt).toLocaleDateString("en-GB", {
                          day: "2-digit",
                          month: "short",
                        })}
                      </td>
                      <td className="py-2.5 pr-3 font-medium">
                        {ord.customerName}
                      </td>
                      <td className="py-2.5 pr-3 text-brand-bg/75">
                        {ord.items
                          .map((i) => `${i.productName} (${i.size}ml ×${i.quantity})`)
                          .join(", ")}
                      </td>
                      <td className="py-2.5 pr-3">
                        {SOURCE_LABELS[ord.source]}
                      </td>
                      <td className="py-2.5 pr-3">
                        {PAYMENT_LABELS[ord.paymentMethod]}
                      </td>
                      <td className="py-2.5 pr-3 text-right font-semibold tabular-nums">
                        {formatBDT(ord.subtotal - ord.discount)}
                      </td>
                      <td className="py-2.5">
                        <OrderStatusBadge status={ord.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* ==================== TAB 3: REVENUE HISTORY (PRD §4.2) ==================== */}
      {tab === "history" && (
        <div className="rounded-xl border border-brand-bg/[0.12] bg-white p-6">
          <h2 className="font-serif text-2xl text-brand-bg">
            Revenue &amp; Profit History Since Launch
          </h2>
          <p className="mt-1 text-xs text-brand-bg/60">
            Month-by-month delivered revenue, product cost snapshot, and net profit
            across all months.
          </p>

          <div className="mt-6 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-brand-bg/[0.12] text-xs text-brand-bg/55">
                  <th className="py-3">Month</th>
                  <th className="py-3 text-right">Total Orders</th>
                  <th className="py-3 text-right">Delivered</th>
                  <th className="py-3 text-right">Revenue</th>
                  <th className="py-3 text-right">Product Cost</th>
                  <th className="py-3 text-right">Net Profit</th>
                  <th className="py-3 text-right">Margin</th>
                  <th className="py-3 text-right">Report</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-brand-bg/[0.08] tabular-nums">
                {[...history].reverse().map((row) => {
                  const margin =
                    row.revenue > 0
                      ? Math.round((row.profit / row.revenue) * 100)
                      : 0;
                  return (
                    <tr key={row.yearMonth} className="hover:bg-[#F7F3EB]/60">
                      <td className="py-3 font-medium text-brand-bg">
                        {row.label}
                      </td>
                      <td className="py-3 text-right text-brand-bg/70">
                        {row.totalOrders}
                      </td>
                      <td className="py-3 text-right text-brand-bg/70">
                        {row.deliveredOrders}
                      </td>
                      <td className="py-3 text-right font-semibold text-brand-bg">
                        {formatBDT(row.revenue)}
                      </td>
                      <td className="py-3 text-right text-brand-bg/65">
                        {formatBDT(row.cost)}
                      </td>
                      <td className="py-3 text-right font-semibold text-emerald-800">
                        {formatBDT(row.profit)}
                      </td>
                      <td className="py-3 text-right text-xs font-semibold text-brand-accent-dark">
                        {margin}%
                      </td>
                      <td className="py-3 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedMonth(row.yearMonth);
                            setTab("monthly");
                          }}
                          className="text-xs font-semibold text-brand-bg underline"
                        >
                          Open
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-brand-bg/20 font-semibold tabular-nums">
                  <td className="py-3.5">Lifetime Total</td>
                  <td className="py-3.5 text-right">
                    {history.reduce((s, r) => s + r.totalOrders, 0)}
                  </td>
                  <td className="py-3.5 text-right">
                    {history.reduce((s, r) => s + r.deliveredOrders, 0)}
                  </td>
                  <td className="py-3.5 text-right">
                    {formatBDT(history.reduce((s, r) => s + r.revenue, 0))}
                  </td>
                  <td className="py-3.5 text-right">
                    {formatBDT(history.reduce((s, r) => s + r.cost, 0))}
                  </td>
                  <td className="py-3.5 text-right text-emerald-800">
                    {formatBDT(history.reduce((s, r) => s + r.profit, 0))}
                  </td>
                  <td className="py-3.5 text-right text-xs text-brand-accent-dark">
                    {(() => {
                      const rev = history.reduce((s, r) => s + r.revenue, 0);
                      const prof = history.reduce((s, r) => s + r.profit, 0);
                      return rev > 0 ? `${Math.round((prof / rev) * 100)}%` : "0%";
                    })()}
                  </td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
