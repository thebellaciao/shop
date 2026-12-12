import React, { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Download, Plus, Printer, Trash2, Upload } from 'lucide-react';
import { formatPKR } from '../../utils/format';

interface MonthlyAuditReport {
  reportingMonth: string;
  previousMonth: string;
  summary: {
    totalOrders: number;
    completedOrders: number;
    cancelledOrders: number;
    paidOrders: number;
    unpaidOrders: number;
    grossSales: number;
    discounts: number;
    deliveryCharges: number;
    refunds: number;
    netSales: number;
    paymentsCollected: number;
    outstandingCustomerPayments: number;
    totalExpenses: number;
    operatingResult: number;
    averageOrderValue: number;
  };
  previousMonthSummary: {
    netSales: number;
    paymentsCollected: number;
    totalExpenses: number;
    operatingResult: number;
    completedOrders: number;
  };
  expenseBreakdown: Array<{ category: string; amount: number }>;
  paymentMethodBreakdown: Array<{ method: string; amount: number }>;
  dailyBreakdown: Array<{ day: string; orders: number; netSales: number; expenses: number }>;
  bestSellingProducts: Array<{ name: string; quantity: number; revenue: number }>;
  disclosures: string[];
}

interface ExpenseRow {
  id: number;
  expense_date: string;
  category: string;
  description: string;
  amount: number;
  payment_method: string;
  receipt_url: string;
  recorded_by: string;
}

const EXPENSE_CATEGORIES = [
  'Food ingredients',
  'Staff salaries',
  'Electricity',
  'Gas',
  'Rent',
  'Packaging',
  'Delivery expenses',
  'Marketing',
  'Repairs',
  'Other',
];

export const AdminFinance: React.FC = () => {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1);
  const [report, setReport] = useState<MonthlyAuditReport | null>(null);
  const [expenses, setExpenses] = useState<ExpenseRow[]>([]);
  const [error, setError] = useState('');

  // Expense form
  const [expDate, setExpDate] = useState(now.toISOString().slice(0, 10));
  const [expCat, setExpCat] = useState(EXPENSE_CATEGORIES[0]);
  const [expDesc, setExpDesc] = useState('');
  const [expAmount, setExpAmount] = useState('');
  const [expMethod, setExpMethod] = useState('Cash');
  const [expReceipt, setExpReceipt] = useState('');

  const ym = `${year}-${String(month).padStart(2, '0')}`;

  const loadFinanceData = useCallback(async () => {
    setError('');
    try {
      const [repRes, expRes] = await Promise.all([
        fetch(`/api/admin/reports/monthly?year=${year}&month=${month}`),
        fetch(`/api/admin/expenses?month=${ym}`),
      ]);
      const repJson = await repRes.json();
      const expJson = await expRes.json();
      if (!repRes.ok) throw new Error(repJson.error || 'Failed to load audit report.');
      setReport(repJson);
      setExpenses(expJson.expenses || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading financial audit.');
    }
  }, [year, month, ym]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  const handleUploadReceipt = async (file: File) => {
    const fd = new FormData();
    fd.append('file', file);
    const r = await fetch('/api/admin/upload-media', {
      method: 'POST',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
      body: fd,
    });
    const d = await r.json();
    if (r.ok) setExpReceipt(d.url);
    else setError(d.error || 'Receipt upload failed.');
  };

  const handleSaveExpense = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const r = await fetch('/api/admin/expenses', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Requested-With': 'BellaCiaoAdmin',
      },
      body: JSON.stringify({
        expense_date: expDate,
        category: expCat,
        description: expDesc,
        amount: Math.round(Number(expAmount)),
        payment_method: expMethod,
        receipt_url: expReceipt,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      setError(d.error || 'Could not record expense.');
      return;
    }
    setExpDesc('');
    setExpAmount('');
    setExpReceipt('');
    await loadFinanceData();
  };

  const handleDeleteExpense = async (id: number) => {
    await fetch(`/api/admin/expenses/${id}`, {
      method: 'DELETE',
      headers: { 'X-Requested-With': 'BellaCiaoAdmin' },
    });
    await loadFinanceData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 no-print">
        <div>
          <h2 className="font-display font-extrabold text-3xl text-[#141416]">
            Financial Management & Monthly Audit
          </h2>
          <p className="text-sm text-neutral-500">
            Track expenses, payments collected, outstanding dues, and generate monthly audit statements.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Reporting month"
            value={month}
            onChange={(e) => setMonth(Number(e.target.value))}
            className="h-10 px-3 rounded-xl border border-black/15 text-sm bg-white"
          >
            {Array.from({ length: 12 }, (_, i) => i + 1).map((m) => (
              <option key={m} value={m}>
                {new Date(2026, m - 1, 1).toLocaleString('en-US', { month: 'long' })}
              </option>
            ))}
          </select>
          <input
            type="number"
            aria-label="Reporting year"
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="w-24 h-10 px-3 rounded-xl border border-black/15 text-sm font-mono"
          />
          <a
            href={`/api/admin/reports/monthly/csv?year=${year}&month=${month}`}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#141416] text-white text-xs font-semibold"
          >
            <Download className="w-4 h-4" />
            <span>CSV</span>
          </a>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 h-10 px-4 rounded-xl bg-[#C8102E] text-white text-xs font-semibold cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>Print / PDF</span>
          </button>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-red-800 text-xs">
          {error}
        </div>
      )}

      {report && (
        <div className="space-y-6">
          {/* Disclosures for missing/incomplete records */}
          {report.disclosures.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-950 text-xs space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 text-amber-700" />
                <span>Audit Completeness Disclosures ({report.reportingMonth})</span>
              </p>
              <ul className="list-disc pl-5 space-y-0.5">
                {report.disclosures.map((d, idx) => (
                  <li key={idx}>{d}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Core Audit Metrics (distinguishing Sales, Cash Collected, Expenses, Operating Result) */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-black/8 rounded-xl p-4">
              <p className="text-xs text-neutral-500">Gross Sales (Completed)</p>
              <p className="font-mono tabular-nums text-xl font-bold mt-1">
                {formatPKR(report.summary.grossSales)}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Discounts: {formatPKR(report.summary.discounts)} · Refunds: {formatPKR(report.summary.refunds)}
              </p>
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-4">
              <p className="text-xs text-neutral-500">Net Sales (After Discounts & Refunds)</p>
              <p className="font-mono tabular-nums text-xl font-bold mt-1 text-[#141416]">
                {formatPKR(report.summary.netSales)}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Prev ({report.previousMonth}): {formatPKR(report.previousMonthSummary.netSales)}
              </p>
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-4">
              <p className="text-xs text-neutral-500">Actual Cash Collected (Net of Refunds)</p>
              <p className="font-mono tabular-nums text-xl font-bold mt-1 text-emerald-700">
                {formatPKR(report.summary.paymentsCollected)}
              </p>
              <p className="text-[11px] text-amber-700 mt-1">
                Outstanding dues: {formatPKR(report.summary.outstandingCustomerPayments)}
              </p>
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-4">
              <p className="text-xs text-neutral-500">Operating Result (Net Sales − Expenses)</p>
              <p
                className={`font-mono tabular-nums text-xl font-bold mt-1 ${
                  report.summary.operatingResult >= 0 ? 'text-emerald-700' : 'text-red-700'
                }`}
              >
                {formatPKR(report.summary.operatingResult)}
              </p>
              <p className="text-[11px] text-neutral-500 mt-1">
                Expenses: {formatPKR(report.summary.totalExpenses)}
              </p>
            </div>
          </div>

          {/* Order & Payment Breakdown */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
            <div className="bg-white border border-black/8 rounded-xl p-5 space-y-2 text-sm">
              <h3 className="font-bold text-base mb-2">Order Volume Summary</h3>
              <div className="flex justify-between">
                <span className="text-neutral-600">Total Orders</span>
                <span className="font-mono font-bold">{report.summary.totalOrders}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">Completed Orders</span>
                <span className="font-mono font-bold">{report.summary.completedOrders}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">Cancelled Orders</span>
                <span className="font-mono font-bold">{report.summary.cancelledOrders}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-neutral-600">Average Order Value</span>
                <span className="font-mono font-bold">
                  {formatPKR(report.summary.averageOrderValue)}
                </span>
              </div>
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-5">
              <h3 className="font-bold text-base mb-3">Expense Breakdown by Category</h3>
              {report.expenseBreakdown.length === 0 ? (
                <p className="text-xs text-neutral-400">No expenses logged this month.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {report.expenseBreakdown.map((eb) => (
                    <div key={eb.category} className="flex justify-between">
                      <span className="text-neutral-700">{eb.category}</span>
                      <span className="font-mono font-bold">{formatPKR(eb.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-5">
              <h3 className="font-bold text-base mb-3">Payment Method Breakdown</h3>
              {report.paymentMethodBreakdown.length === 0 ? (
                <p className="text-xs text-neutral-400">No payments collected this month.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {report.paymentMethodBreakdown.map((pm) => (
                    <div key={pm.method} className="flex justify-between">
                      <span className="text-neutral-700">{pm.method}</span>
                      <span className="font-mono font-bold">{formatPKR(pm.amount)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Daily Breakdown & Best Sellers */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-black/8 rounded-xl p-5 overflow-x-auto">
              <h3 className="font-bold text-base mb-3">Daily Sales & Expenses ({ym})</h3>
              {report.dailyBreakdown.length === 0 ? (
                <p className="text-xs text-neutral-400">No daily activity recorded.</p>
              ) : (
                <table className="w-full text-xs text-left">
                  <thead className="border-b border-black/10 text-neutral-500">
                    <tr>
                      <th className="py-2">Date</th>
                      <th className="py-2">Orders</th>
                      <th className="py-2 text-right">Net Sales</th>
                      <th className="py-2 text-right">Expenses</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-black/6">
                    {report.dailyBreakdown.map((d) => (
                      <tr key={d.day}>
                        <td className="py-2 font-mono">{d.day}</td>
                        <td className="py-2 font-mono">{d.orders}</td>
                        <td className="py-2 text-right font-mono">{formatPKR(d.netSales)}</td>
                        <td className="py-2 text-right font-mono">{formatPKR(d.expenses)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div className="bg-white border border-black/8 rounded-xl p-5">
              <h3 className="font-bold text-base mb-3">Best-Selling Products ({ym})</h3>
              {report.bestSellingProducts.length === 0 ? (
                <p className="text-xs text-neutral-400">No completed product sales in {ym}.</p>
              ) : (
                <div className="space-y-2 text-sm">
                  {report.bestSellingProducts.map((bp) => (
                    <div key={bp.name} className="flex justify-between">
                      <span>
                        {bp.name} <span className="text-xs text-neutral-500">({bp.quantity} sold)</span>
                      </span>
                      <span className="font-mono font-bold">{formatPKR(bp.revenue)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Record Expense Form + Ledger */}
      <div className="bg-white border border-black/8 rounded-xl p-5 space-y-4 no-print">
        <h3 className="font-bold text-base">Record Business Expense</h3>
        <form onSubmit={handleSaveExpense} className="grid grid-cols-1 sm:grid-cols-6 gap-2.5">
          <input
            type="date"
            required
            value={expDate}
            onChange={(e) => setExpDate(e.target.value)}
            className="h-10 px-3 rounded-lg border border-black/15 text-xs"
          />
          <select
            value={expCat}
            onChange={(e) => setExpCat(e.target.value)}
            className="h-10 px-3 rounded-lg border border-black/15 text-xs bg-white"
          >
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <input
            type="text"
            required
            value={expDesc}
            onChange={(e) => setExpDesc(e.target.value)}
            placeholder="Description (e.g. Mozzarella 20kg)"
            className="sm:col-span-2 h-10 px-3 rounded-lg border border-black/15 text-xs"
          />
          <input
            type="number"
            required
            min={1}
            value={expAmount}
            onChange={(e) => setExpAmount(e.target.value)}
            placeholder="Amount PKR"
            className="h-10 px-3 rounded-lg border border-black/15 text-xs font-mono"
          />
          <input
            type="text"
            required
            value={expMethod}
            onChange={(e) => setExpMethod(e.target.value)}
            placeholder="Paid via (Cash/Bank)"
            className="h-10 px-3 rounded-lg border border-black/15 text-xs"
          />

          <div className="sm:col-span-4 flex items-center gap-2">
            <input
              type="text"
              value={expReceipt}
              onChange={(e) => setExpReceipt(e.target.value)}
              placeholder="Optional receipt image URL"
              className="flex-1 h-10 px-3 rounded-lg border border-black/15 text-xs font-mono"
            />
            <label className="inline-flex items-center gap-1.5 h-10 px-3.5 rounded-lg border border-black/15 text-xs font-semibold cursor-pointer hover:bg-neutral-50">
              <Upload className="w-3.5 h-3.5" />
              <span>Receipt</span>
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleUploadReceipt(f);
                }}
              />
            </label>
          </div>
          <button
            type="submit"
            className="sm:col-span-2 h-10 rounded-lg bg-[#C8102E] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Record Expense</span>
          </button>
        </form>

        <div className="divide-y divide-black/6 pt-2">
          {expenses.length === 0 ? (
            <p className="text-xs text-neutral-400 py-4 text-center">
              No expenses recorded for {ym}.
            </p>
          ) : (
            expenses.map((ex) => (
              <div key={ex.id} className="py-2.5 flex items-center justify-between text-xs sm:text-sm">
                <div>
                  <span className="font-mono text-neutral-500 mr-2">{ex.expense_date}</span>
                  <span className="font-semibold text-[#141416]">{ex.category}</span>
                  <span className="text-neutral-600 ml-2">— {ex.description}</span>
                  <span className="text-neutral-400 ml-2">
                    ({ex.payment_method} · by {ex.recorded_by})
                  </span>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="font-mono font-bold">{formatPKR(ex.amount)}</span>
                  <button
                    type="button"
                    onClick={() => handleDeleteExpense(ex.id)}
                    aria-label="Delete expense"
                    className="text-neutral-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
