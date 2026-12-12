import React, { useCallback, useEffect, useState } from 'react';
import { Download, Eye, Printer, Search, X } from 'lucide-react';
import { formatPKR } from '../../utils/format';

interface OrderRow {
  id: number;
  order_number: string;
  customer_name: string;
  customer_phone: string;
  whatsapp_phone: string;
  delivery_address: string;
  area: string;
  order_type: 'delivery' | 'pickup';
  payment_method: string;
  payment_status: 'Unpaid' | 'Partially Paid' | 'Paid' | 'Refunded';
  order_status: string;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  total_amount: number;
  paid_amount: number;
  refunded_amount: number;
  instructions: string;
  created_at: string;
}

interface OrderDetailPayload {
  order: OrderRow;
  items: Array<{
    id: number;
    product_name: string;
    size_name: string | null;
    unit_price: number;
    extras: Array<{ name: string; price: number }>;
    quantity: number;
    line_total: number;
    notes: string;
  }>;
  payments: Array<{
    id: number;
    amount: number;
    method: string;
    type: 'payment' | 'refund';
    payment_date: string;
    notes: string;
    recorded_by: string;
  }>;
}

const ORDER_STATUSES = [
  'All',
  'Awaiting Confirmation',
  'Confirmed',
  'Preparing',
  'Ready for Pickup',
  'Out for Delivery',
  'Completed',
  'Cancelled',
];

export const AdminOrders: React.FC<{ role: 'owner' | 'staff' }> = ({ role }) => {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [dateFrom, setDateFrom] = useState('');
  const [loading, setLoading] = useState(false);

  const [detail, setDetail] = useState<OrderDetailPayload | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('Cash on Delivery');
  const [payType, setPayType] = useState<'payment' | 'refund'>('payment');
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payNotes, setPayNotes] = useState('');
  const [actionError, setActionError] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    const params = new URLSearchParams({
      page: String(page),
      limit: '20',
      search,
      status: statusFilter,
      dateFrom,
    });
    try {
      const r = await fetch(`/api/admin/orders?${params.toString()}`);
      const d = await r.json();
      if (r.ok) {
        setOrders(d.orders);
        setTotal(d.total);
        setTotalPages(d.totalPages);
      }
    } finally {
      setLoading(false);
    }
  }, [page, search, statusFilter, dateFrom]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const openOrderDetail = async (id: number) => {
    setActionError('');
    const r = await fetch(`/api/admin/orders/${id}`);
    const d = await r.json();
    if (r.ok) {
      setDetail(d);
      setPayAmount(String(Math.max(0, d.order.total_amount - d.order.paid_amount)));
      setPayMethod(d.order.payment_method || 'Cash on Delivery');
    }
  };

  const handleStatusChange = async (orderId: number, nextStatus: string) => {
    setActionError('');
    const r = await fetch(`/api/admin/orders/${orderId}/status`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({ orderStatus: nextStatus }),
    });
    if (r.ok) {
      await loadOrders();
      if (detail?.order.id === orderId) {
        await openOrderDetail(orderId);
      }
    } else {
      const d = await r.json();
      setActionError(d.error || 'Failed to update status.');
    }
  };

  const handleRecordPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!detail) return;
    setActionError('');
    const amt = Math.round(Number(payAmount));
    if (!Number.isFinite(amt) || amt <= 0) {
      setActionError('Enter a valid positive PKR amount.');
      return;
    }
    const r = await fetch(`/api/admin/orders/${detail.order.id}/payments`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        amount: amt,
        method: payMethod,
        type: payType,
        paymentDate: payDate,
        notes: payNotes,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setActionError(d.error || 'Could not record payment.');
      return;
    }
    setPayNotes('');
    await loadOrders();
    await openOrderDetail(detail.order.id);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-display font-extrabold text-3xl text-[#141416]">
            Order Management
          </h2>
          <p className="text-sm text-neutral-500">
            Verify WhatsApp orders, update kitchen/delivery statuses, print receipts, and track payments.
          </p>
        </div>

        <a
          href="/api/admin/orders/export/csv"
          className="inline-flex items-center justify-center gap-2 h-10 px-4 rounded-xl bg-[#141416] text-white text-xs font-semibold hover:bg-neutral-800 whitespace-nowrap"
        >
          <Download className="w-4 h-4" />
          <span>Export Orders CSV</span>
        </a>
      </div>

      {/* Filters */}
      <div className="bg-white border border-black/8 rounded-xl p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 no-print">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-neutral-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
            placeholder="Search order #, customer name, or phone..."
            className="w-full h-10 pl-9 pr-3 rounded-lg border border-black/15 text-sm"
          />
        </div>
        <select
          aria-label="Filter by order status"
          value={statusFilter}
          onChange={(e) => {
            setPage(1);
            setStatusFilter(e.target.value);
          }}
          className="h-10 px-3 rounded-lg border border-black/15 text-sm bg-white"
        >
          {ORDER_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
        <input
          type="date"
          aria-label="Filter from date"
          value={dateFrom}
          onChange={(e) => {
            setPage(1);
            setDateFrom(e.target.value);
          }}
          className="h-10 px-3 rounded-lg border border-black/15 text-sm"
        />
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-black/8 rounded-xl overflow-hidden no-print">
        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left">
            <thead className="bg-neutral-50 text-xs text-neutral-500 border-b border-black/8">
              <tr>
                <th className="py-3 px-4 font-semibold">Order #</th>
                <th className="py-3 px-4 font-semibold">Customer & Phone</th>
                <th className="py-3 px-4 font-semibold">Type</th>
                <th className="py-3 px-4 font-semibold">Order Status</th>
                <th className="py-3 px-4 font-semibold">Payment Status</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
                <th className="py-3 px-4 font-semibold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/6">
              {loading && orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-400">
                    Loading orders...
                  </td>
                </tr>
              ) : orders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center text-neutral-400">
                    No matching orders found.
                  </td>
                </tr>
              ) : (
                orders.map((o) => (
                  <tr key={o.id} className="hover:bg-neutral-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-bold text-[#141416]">{o.order_number}</div>
                      <div className="text-[11px] text-neutral-400 font-mono">
                        {o.created_at.slice(0, 16)}
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <div className="font-medium text-[#141416]">{o.customer_name}</div>
                      <div className="text-xs text-neutral-500 font-mono">{o.customer_phone}</div>
                    </td>
                    <td className="py-3 px-4 capitalize text-neutral-700">{o.order_type}</td>
                    <td className="py-3 px-4">
                      <select
                        aria-label={`Update status for ${o.order_number}`}
                        value={o.order_status}
                        onChange={(e) => handleStatusChange(o.id, e.target.value)}
                        className="h-9 px-2 rounded-lg border border-black/15 text-xs font-semibold bg-white"
                      >
                        {ORDER_STATUSES.filter((s) => s !== 'All').map((st) => (
                          <option key={st} value={st}>
                            {st}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="py-3 px-4">
                      <span
                        className={`text-xs font-semibold ${
                          o.payment_status === 'Paid'
                            ? 'text-emerald-700'
                            : o.payment_status === 'Refunded'
                            ? 'text-red-700'
                            : 'text-amber-700'
                        }`}
                      >
                        {o.payment_status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-bold">
                      {formatPKR(o.total_amount)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openOrderDetail(o.id)}
                        className="inline-flex items-center gap-1 px-3 h-9 rounded-lg border border-black/12 text-xs font-semibold hover:bg-neutral-100 cursor-pointer"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        <span>Details</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="px-4 py-3 border-t border-black/8 flex items-center justify-between text-xs text-neutral-500">
          <span>
            Showing {orders.length} of {total} order(s)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => p - 1)}
              className="px-3 h-8 rounded border border-black/12 disabled:opacity-40 cursor-pointer"
            >
              Prev
            </button>
            <span className="font-mono">
              {page} / {totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="px-3 h-8 rounded border border-black/12 disabled:opacity-40 cursor-pointer"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {/* Order Details + Receipt Print + Payment Modal */}
      {detail && (
        <div className="fixed inset-0 z-50 bg-black/55 flex items-center justify-center p-4">
          <div className="bg-white w-full max-w-2xl rounded-2xl max-h-[92vh] overflow-y-auto p-6 space-y-5 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-black/10 pb-4">
              <div>
                <p className="text-xs font-mono text-neutral-500">
                  {detail.order.created_at} · {detail.order.order_type.toUpperCase()}
                </p>
                <h3 className="font-display font-extrabold text-3xl text-[#141416]">
                  {detail.order.order_number} — {detail.order.customer_name}
                </h3>
                <p className="text-sm text-neutral-600 mt-0.5">
                  Phone: {detail.order.customer_phone}
                  {detail.order.delivery_address ? ` · Address: ${detail.order.delivery_address}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 no-print">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 h-9 rounded-lg bg-[#141416] text-white text-xs font-semibold cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Receipt</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetail(null)}
                  aria-label="Close order details"
                  className="w-9 h-9 rounded-lg hover:bg-neutral-100 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {actionError && (
              <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
                {actionError}
              </div>
            )}

            {/* Items */}
            <div>
              <h4 className="text-xs font-bold uppercase tracking-wide text-neutral-500 mb-2">
                Order Items
              </h4>
              <div className="border border-black/8 rounded-xl divide-y divide-black/6">
                {detail.items.map((it) => (
                  <div key={it.id} className="p-3 flex justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#141416]">
                        {it.quantity}× {it.product_name}
                        {it.size_name ? ` (${it.size_name})` : ''}
                      </p>
                      {it.extras.length > 0 && (
                        <p className="text-xs text-neutral-500">
                          Extras: {it.extras.map((e) => e.name).join(', ')}
                        </p>
                      )}
                      {it.notes && (
                        <p className="text-xs text-neutral-500 italic">Note: {it.notes}</p>
                      )}
                    </div>
                    <span className="font-mono tabular-nums font-bold">
                      {formatPKR(it.line_total)}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Totals */}
            <div className="p-4 rounded-xl bg-neutral-50 border border-black/8 space-y-1.5 text-sm">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="font-mono tabular-nums">{formatPKR(detail.order.subtotal)}</span>
              </div>
              <div className="flex justify-between">
                <span>Delivery</span>
                <span className="font-mono tabular-nums">{formatPKR(detail.order.delivery_fee)}</span>
              </div>
              <div className="flex justify-between">
                <span>Discount</span>
                <span className="font-mono tabular-nums">- {formatPKR(detail.order.discount_amount)}</span>
              </div>
              <div className="pt-2 border-t border-black/10 flex justify-between font-bold text-base">
                <span>Total Amount</span>
                <span className="font-mono tabular-nums text-[#C8102E]">
                  {formatPKR(detail.order.total_amount)}
                </span>
              </div>
              <div className="flex justify-between text-xs text-neutral-600 pt-1">
                <span>Paid: {formatPKR(detail.order.paid_amount)}</span>
                <span>Payment Status: {detail.order.payment_status}</span>
              </div>
            </div>

            {/* Owner Payment & Refund Entry */}
            {role === 'owner' && (
              <div className="border-t border-black/10 pt-4 space-y-3 no-print">
                <h4 className="text-sm font-bold text-[#141416]">
                  Record Payment or Refund
                </h4>
                <form onSubmit={handleRecordPayment} className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  <select
                    aria-label="Transaction type"
                    value={payType}
                    onChange={(e) => setPayType(e.target.value as 'payment' | 'refund')}
                    className="h-10 px-2.5 rounded-lg border border-black/15 text-xs bg-white"
                  >
                    <option value="payment">Payment Received</option>
                    <option value="refund">Refund Issued</option>
                  </select>
                  <input
                    type="number"
                    min={1}
                    required
                    value={payAmount}
                    onChange={(e) => setPayAmount(e.target.value)}
                    placeholder="Amount PKR"
                    className="h-10 px-3 rounded-lg border border-black/15 text-xs font-mono"
                  />
                  <input
                    type="text"
                    required
                    value={payMethod}
                    onChange={(e) => setPayMethod(e.target.value)}
                    placeholder="Method"
                    className="h-10 px-3 rounded-lg border border-black/15 text-xs"
                  />
                  <input
                    type="date"
                    required
                    value={payDate}
                    onChange={(e) => setPayDate(e.target.value)}
                    className="h-10 px-2.5 rounded-lg border border-black/15 text-xs"
                  />
                  <input
                    type="text"
                    value={payNotes}
                    onChange={(e) => setPayNotes(e.target.value)}
                    placeholder="Receipt / transaction note (optional)"
                    className="col-span-2 sm:col-span-3 h-10 px-3 rounded-lg border border-black/15 text-xs"
                  />
                  <button
                    type="submit"
                    className="h-10 rounded-lg bg-[#C8102E] text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Entry
                  </button>
                </form>

                {detail.payments.length > 0 && (
                  <div className="space-y-1 text-xs text-neutral-600 pt-2">
                    {detail.payments.map((p) => (
                      <div key={p.id} className="flex justify-between py-1 border-b border-black/5">
                        <span>
                          {p.payment_date} · {p.type.toUpperCase()} ({p.method}) by {p.recorded_by}
                        </span>
                        <span className="font-mono font-bold">
                          {p.type === 'refund' ? '-' : '+'} {formatPKR(p.amount)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
