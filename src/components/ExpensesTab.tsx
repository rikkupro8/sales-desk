import React, { useRef, useState } from 'react';
import { ExpenseRecord, SCHEMA_LIMITS } from '../types/ledger';
import {
  dateLabel,
  formatMoney,
  inPeriod,
  localDateStr,
  monthLabel,
  toNum,
  uid,
} from '../lib/ledgerMath';

interface ExpensesTabProps {
  expenses: ExpenseRecord[];
  cur: string;
  period: string;
  onSaveExpense: (expense: ExpenseRecord, isEdit: boolean) => void;
  onDeleteExpense: (id: string) => void;
}

export function ExpensesTab({
  expenses,
  cur,
  period,
  onSaveExpense,
  onDeleteExpense,
}: ExpensesTabProps) {
  const [date, setDate] = useState(() => localDateStr());
  const [label, setLabel] = useState('');
  const [amount, setAmount] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const labelRef = useRef<HTMLInputElement>(null);
  const periodLabel = period === 'all' ? 'all time' : monthLabel(period);

  const filtered = expenses
    .filter((e) => inPeriod(e.date, period))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  const total = filtered.reduce((sum, e) => sum + e.amount, 0);

  function resetForm() {
    setDate(localDateStr());
    setLabel('');
    setAmount('');
    setEditingId(null);
    setErrorMsg('');
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanLabel = label.trim();
    const aVal = parseFloat(amount);

    if (!cleanLabel) {
      setErrorMsg('Say what the expense was for.');
      return;
    }
    if (!Number.isFinite(aVal) || aVal <= 0) {
      setErrorMsg('Enter the amount as a number above zero.');
      return;
    }

    const record: ExpenseRecord = {
      id: editingId ?? uid(),
      date: SCHEMA_LIMITS.DATE_REGEX.test(date) ? date : localDateStr(),
      label: cleanLabel.slice(0, SCHEMA_LIMITS.MAX_LABEL_LEN),
      amount: toNum(aVal),
    };

    const wasEdit = Boolean(editingId);
    onSaveExpense(record, wasEdit);

    if (wasEdit) {
      resetForm();
    } else {
      setLabel('');
      setAmount('');
      setErrorMsg('');
      labelRef.current?.focus();
    }
  }

  function startEdit(exp: ExpenseRecord) {
    setEditingId(exp.id);
    setDate(exp.date);
    setLabel(exp.label);
    setAmount(String(exp.amount));
    setErrorMsg('');
    labelRef.current?.focus();
  }

  return (
    <div className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
        {editingId ? 'Edit expense' : 'Record an expense'}
      </h2>

      <form
        onSubmit={handleSubmit}
        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end mb-2"
        autoComplete="off"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor="eDate" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Date
          </label>
          <input
            id="eDate"
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1 lg:col-span-2">
          <label htmlFor="eLabel" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            What for
          </label>
          <input
            ref={labelRef}
            id="eLabel"
            type="text"
            value={label}
            maxLength={SCHEMA_LIMITS.MAX_LABEL_LEN}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="e.g. Shop rent, electricity"
            required
            className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="eAmt" className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Amount
          </label>
          <input
            id="eAmt"
            type="number"
            min="0"
            step="any"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            required
            className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="flex items-center gap-2">
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            {editingId ? 'Save changes' : 'Add expense'}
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
          No expenses in {periodLabel}.
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                <th className="py-2 pr-3 text-left">Date</th>
                <th className="py-2 px-3 text-left">What for</th>
                <th className="py-2 px-3 text-right">Amount</th>
                <th className="py-2 pl-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
              {filtered.map((exp) => (
                <tr
                  key={exp.id}
                  className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                >
                  <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                    {dateLabel(exp.date)}
                  </td>
                  <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 font-medium">
                    {exp.label}
                  </td>
                  <td className="py-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                    {formatMoney(exp.amount, cur)}
                  </td>
                  <td className="py-2.5 pl-3 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => startEdit(exp)}
                      aria-label={`Edit ${exp.label}`}
                      className="px-2 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#0a6c74] dark:hover:text-[#55c3cb] hover:bg-[#dff0f1] dark:hover:bg-[#14343a] transition cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === exp.id) resetForm();
                        onDeleteExpense(exp.id);
                      }}
                      aria-label={`Delete ${exp.label}`}
                      className="ml-1 px-2 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#b8342a] dark:hover:text-[#ff8277] hover:bg-[#fbe6e3] dark:hover:bg-[#3d1c19] transition cursor-pointer"
                    >
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                <td colSpan={2} className="pt-2.5 pr-3 text-slate-900 dark:text-slate-100">
                  Total
                </td>
                <td className="pt-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                  {formatMoney(total, cur)}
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
