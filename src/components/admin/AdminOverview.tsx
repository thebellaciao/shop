import React, { useEffect, useState } from 'react';
import { formatPKR } from '../../utils/format';

interface OverviewPayload {
  role: 'owner' | 'staff';
  counts: {
    todayOrders: number;
    pendingOrders: number;
    confirmedOrders: number;
    completedOrders: number;
    cancelledOrders: number;
  };
  financials: {
    todaySales: number;
    monthlySales: number;
    totalCollectedRevenue: number;
    outstandingPayments: number;
  } | null;
  topProducts: Array<{ name: string; qty: number; revenue: number }>;
  dailySales: Array<{ day: string; orders: number; sales: number }>;
  recentOrders: Array<{
    id: number;
    order_number: string;
    customer_name: string;
    order_type: string;
    order_status: string;
    payment_status: string;
    total_amount: number;
    created_at: string;
  }>;
}

export const AdminOverview: React.FC<{ onSelectOrderTab: () => void }> = ({
  onSelectOrderTab,
}) => {
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetch('/api/admin/overview')
      .then(async (r) => {
        const j = await r.json();
        if (!r.ok) throw new Error(j.error || 'Failed to load overview.');
        return j as OverviewPayload;
      })
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'Error loading overview.'));
  }, []);

  if (error) {
    return <div className="p-4 rounded-xl bg-red-50 text-red-800 text-sm">{error}</div>;
  }
  if (!data) {
    return <div className="p-8 text-sm text-neutral-500">Loading dashboard metrics...</div>;
  }

  const maxDailySale = Math.max(1, ...data.dailySales.map((d) => d.sales));

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display font-extrabold text-3xl text-[#141416]">
          Operations Overview
        </h2>
        <p className="text-sm text-neutral-500">
          Live figures computed directly from stored orders and recorded payment receipts.
        </p>
      </div>

      {/* Order Status Counts */}
      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
        {[
          { label: "Today's Orders", val: data.counts.todayOrders },
          { label: 'Pending Confirmation', val: data.counts.pendingOrders, accent: true },
          { label: 'Active / Confirmed', val: data.counts.confirmedOrders },
          { label: 'Completed', val: data.counts.completedOrders },
          { label: 'Cancelled', val: data.counts.cancelledOrders },
        ].map((k) => (
          <div
            key={k.label}
            className="bg-white border border-black/8 rounded-xl p-4"
          >
            <p className="text-xs font-medium text-neutral-500">{k.label}</p>
            <p
              className={`mt-1 font-mono tabular-nums text-2xl font-bold ${
                k.accent && k.val > 0 ? 'text-[#C8102E]' : 'text-[#141416]'
              }`}
            >
              {k.val}
            </p>
          </div>
        ))}
      </div>

      {/* Owner Financial Snapshot */}
      {data.financials && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Today's Recorded Sales", val: data.financials.todaySales },
            { label: 'Monthly Recorded Sales', val: data.financials.monthlySales },
            { label: 'Total Collected Revenue', val: data.financials.totalCollectedRevenue, good: true },
            { label: 'Outstanding Payments', val: data.financials.outstandingPayments, warn: true },
          ].map((f) => (
            <div key={f.label} className="bg-white border border-black/8 rounded-xl p-4">
              <p className="text-xs font-medium text-neutral-500">{f.label}</p>
              <p
                className={`mt-1 font-mono tabular-nums text-xl font-bold ${
                  f.good
                    ? 'text-emerald-700'
                    : f.warn && f.val > 0
                    ? 'text-amber-700'
                    : 'text-[#141416]'
                }`}
              >
                {formatPKR(f.val)}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Charts + Top Selling */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-7 bg-white border border-black/8 rounded-xl p-5">
          <h3 className="font-bold text-base text-[#141416] mb-1">
            Daily Recorded Sales (Last 14 Active Days)
          </h3>
          <p className="text-xs text-neutral-500 mb-4">
            Excludes cancelled orders.
          </p>

          {data.dailySales.length === 0 ? (
            <div className="h-44 flex items-center justify-center text-sm text-neutral-400">
              No orders recorded yet.
            </div>
          ) : (
            <div className="h-48 flex items-end gap-2 pt-4 border-b border-black/10">
              {data.dailySales.map((d) => {
                const pct = Math.max(6, Math.round((d.sales / maxDailySale) * 100));
                return (
                  <div
                    key={d.day}
                    className="flex-1 flex flex-col items-center justify-end h-full group"
                    title={`${d.day}: ${formatPKR(d.sales)} (${d.orders} orders)`}
                  >
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-full max-w-[32px] bg-[#C8102E] rounded-t transition-opacity group-hover:opacity-85"
                    />
                    <span className="mt-1.5 text-[10px] font-mono text-neutral-500 truncate max-w-full">
                      {d.day.slice(5)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white border border-black/8 rounded-xl p-5">
          <h3 className="font-bold text-base text-[#141416] mb-4">
            Top-Selling Products
          </h3>
          {data.topProducts.length === 0 ? (
            <p className="text-sm text-neutral-400 py-8 text-center">
              No product sales data yet.
            </p>
          ) : (
            <div className="space-y-3">
              {data.topProducts.map((tp) => (
                <div
                  key={tp.name}
                  className="flex items-center justify-between text-sm pb-2.5 border-b border-black/5 last:border-0"
                >
                  <div>
                    <p className="font-semibold text-[#141416]">{tp.name}</p>
                    <p className="text-xs text-neutral-500 font-mono tabular-nums">
                      {tp.qty} sold
                    </p>
                  </div>
                  <span className="font-mono tabular-nums font-bold text-sm text-[#141416]">
                    {formatPKR(tp.revenue)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Orders */}
      <div className="bg-white border border-black/8 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-black/8 flex items-center justify-between">
          <h3 className="font-bold text-base text-[#141416]">Recent Orders</h3>
          <button
            type="button"
            onClick={onSelectOrderTab}
            className="text-xs font-semibold text-[#C8102E] hover:underline cursor-pointer"
          >
            Manage All Orders
          </button>
        </div>
        {data.recentOrders.length === 0 ? (
          <p className="p-6 text-sm text-neutral-400 text-center">
            No customer orders have been placed yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-neutral-50 text-xs text-neutral-500 border-b border-black/8">
                <tr>
                  <th className="py-2.5 px-4 font-semibold">Order #</th>
                  <th className="py-2.5 px-4 font-semibold">Customer</th>
                  <th className="py-2.5 px-4 font-semibold">Type</th>
                  <th className="py-2.5 px-4 font-semibold">Order Status</th>
                  <th className="py-2.5 px-4 font-semibold">Payment</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Total</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/6">
                {data.recentOrders.map((o) => (
                  <tr key={o.id} className="hover:bg-neutral-50/70">
                    <td className="py-2.5 px-4 font-mono font-bold text-[#141416]">
                      {o.order_number}
                    </td>
                    <td className="py-2.5 px-4">{o.customer_name}</td>
                    <td className="py-2.5 px-4 capitalize text-neutral-600">{o.order_type}</td>
                    <td className="py-2.5 px-4 font-medium">{o.order_status}</td>
                    <td className="py-2.5 px-4 text-neutral-600">{o.payment_status}</td>
                    <td className="py-2.5 px-4 text-right font-mono tabular-nums font-bold">
                      {formatPKR(o.total_amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
