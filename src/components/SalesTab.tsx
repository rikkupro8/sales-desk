import React, { useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { SaleRecord, SCHEMA_LIMITS } from '../types/ledger';
import {
  dateLabel,
  formatMoney,
  formatNum,
  inPeriod,
  localDateStr,
  monthLabel,
  toNum,
  uid,
} from '../lib/ledgerMath';

interface SalesTabProps {
  sales: SaleRecord[];
  cur: string;
  period: string;
  onSaveSale: (sale: SaleRecord, isEdit: boolean) => void;
  onDeleteSale: (id: string) => void;
}

export function SalesTab({
  sales,
  cur,
  period,
  onSaveSale,
  onDeleteSale,
}: SalesTabProps) {
  const [date, setDate] = useState(() => localDateStr());
  const [item, setItem] = useState('');
  const [qty, setQty] = useState('1');
  const [price, setPrice] = useState('');
  const [cost, setCost] = useState('0');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [query, setQuery] = useState('');

  const itemInputRef = useRef<HTMLInputElement>(null);

  const periodLabel = period === 'all' ? 'all time' : monthLabel(period);

  const filtered = sales
    .filter((s) => inPeriod(s.date, period))
    .filter((s) =>
      query.trim()
        ? s.item.toLowerCase().includes(query.trim().toLowerCase())
        : true
    )
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const totalRev = filtered.reduce((sum, s) => sum + s.qty * s.price, 0);
  const totalProfit = filtered.reduce(
    (sum, s) => sum + s.qty * (s.price - s.cost),
    0
  );

  function resetForm() {
    setDate(localDateStr());
    setItem('');
    setQty('1');
    setPrice('');
    setCost('0');
    setEditingId(null);
    setErrorMsg('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanItem = item.trim();
    const qVal = parseFloat(qty);
    const pVal = parseFloat(price);
    const cVal = parseFloat(cost);

    if (!cleanItem) {
      setErrorMsg('Enter the item name.');
      return;
    }
    if (!Number.isFinite(qVal) || qVal <= 0) {
      setErrorMsg('Quantity must be more than zero.');
      return;
    }
    if (!Number.isFinite(pVal) || pVal < 0 || !Number.isFinite(cVal) || cVal < 0) {
      setErrorMsg('Enter the sell price and the cost as valid numbers.');
      return;
    }

    const record: SaleRecord = {
      id: editingId ?? uid(),
      date: SCHEMA_LIMITS.DATE_REGEX.test(date) ? date : localDateStr(),
      item: cleanItem.slice(0, SCHEMA_LIMITS.MAX_ITEM_LEN),
      qty: toNum(qVal),
      price: toNum(pVal),
      cost: toNum(cVal),
    };

    const wasEdit = Boolean(editingId);
    onSaveSale(record, wasEdit);

    if (wasEdit) {
      resetForm();
    } else {
      setItem('');
      setPrice('');
      setQty('1');
      setErrorMsg('');
      itemInputRef.current?.focus();
    }
  }

  function startEdit(s: SaleRecord) {
    setEditingId(s.id);
    setDate(s.date);
    setItem(s.item);
    setQty(String(s.qty));
    setPrice(String(s.price));
    setCost(String(s.cost));
    setErrorMsg('');
    itemInputRef.current?.focus();
  }

  return (
    <div className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-4">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          {editingId ? 'Edit sale' : 'Record a sale'}
        </h2>
        <div className="relative w-full sm:w-64">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter by item..."
            aria-label="Filter sales by item"
            className="w-full pl-9 pr-3 py-1.5 text-sm bg-slate-50 dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-3 items-end mb-2"
        autoComplete="off"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="sDate" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Date
          </label>
          <input
            id="sDate"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1 lg:col-span-2">
          <label htmlFor="sItem" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Item
          </label>
          <input
            ref={itemInputRef}
            id="sItem"
            type="text"
            value={item}
            maxLength={SCHEMA_LIMITS.MAX_ITEM_LEN}
            onChange={(e) => setItem(e.target.value)}
            placeholder="e.g. Cotton shirts"
            required
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="sQty" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Quantity
          </label>
          <input
            id="sQty"
            type="number"
            min="0"
            step="any"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="sPrice" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Sell price each
          </label>
          <input
            id="sPrice"
            type="number"
            min="0"
            step="any"
            value={price}
            onChange={(e) => setPrice(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="sCost" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Cost each
          </label>
          <input
            id="sCost"
            type="number"
            min="0"
            step="any"
            value={cost}
            onChange={(e) => setCost(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            {editingId ? 'Save changes' : 'Add sale'}
          </button>
          {editingId && (
            <button
              type="button"
              onClick={resetForm}
              className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
          )}
        </div>
      </form>

      <p className="min-h-5 text-sm text-[#b8342a] dark:text-[#ff8277] mb-3" role="alert">
        {errorMsg}
      </p>

      {filtered.length === 0 ? (
        <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
          {query.trim()
            ? `No sales matching "${query.trim()}" in ${periodLabel}.`
            : `No sales in ${periodLabel}. Record one above.`}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 text-left">Date</th>
                <th className="py-2 px-3 text-left">Item</th>
                <th className="py-2 px-3 text-right">Qty</th>
                <th className="py-2 px-3 text-right">Price</th>
                <th className="py-2 px-3 text-right">Cost</th>
                <th className="py-2 px-3 text-right">Profit</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((s) => {
                const profit = s.qty * (s.price - s.cost);
                return (
                  <tr
                    key={s.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {dateLabel(s.date)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 font-medium">
                      {s.item}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                      {formatNum(s.qty)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                      {formatMoney(s.price, cur)}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                      {formatMoney(s.cost, cur)}
                    </td>
                    <td
                      className={`py-2.5 px-3 text-right font-num font-medium ${
                        profit < 0
                          ? 'text-[#b8342a] dark:text-[#ff8277]'
                          : 'text-[#12794f] dark:text-[#46c595]'
                      }`}
                    >
                      {formatMoney(profit, cur)}
                    </td>
                    <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => startEdit(s)}
                        aria-label={`Edit ${s.item}`}
                        className="px-2 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#0a6c74] dark:hover:text-[#55c3cb] hover:bg-[#dff0f1] dark:hover:bg-[#14343a] transition cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          if (editingId === s.id) resetForm();
                          onDeleteSale(s.id);
                        }}
                        aria-label={`Delete ${s.item}`}
                        className="ml-1 px-2 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#b8342a] dark:hover:text-[#ff8277] hover:bg-[#fbe6e3] dark:hover:bg-[#3d1c19] transition cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                <td colSpan={5} className="pt-2.5 pr-3 text-slate-900 dark:text-slate-100">
                  Sales {formatMoney(totalRev, cur)}
                </td>
                <td className="pt-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                  {formatMoney(totalProfit, cur)}
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
}
