import React, { useEffect, useRef, useState } from 'react';
import { SalaryPayment, SCHEMA_LIMITS, WorkerRecord } from '../types/ledger';
import {
  currentMonthStr,
  dateLabel,
  formatMoney,
  localDateStr,
  round2,
  toNum,
  uid,
  workerPaidInMonth,
} from '../lib/ledgerMath';

interface WorkersTabProps {
  workers: WorkerRecord[];
  pays: SalaryPayment[];
  cur: string;
  onSaveWorker: (worker: WorkerRecord, isEdit: boolean) => void;
  onDeleteWorker: (id: string) => void;
  onAddPayment: (payment: SalaryPayment) => void;
  onDeletePayment: (id: string) => void;
}

export function WorkersTab({
  workers,
  pays,
  cur,
  onSaveWorker,
  onDeleteWorker,
  onAddPayment,
  onDeletePayment,
}: WorkersTabProps) {
  const [name, setName] = useState('');
  const [role, setRole] = useState('');
  const [salary, setSalary] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [payDrafts, setPayDrafts] = useState<Record<string, string>>({});
  const nameRef = useRef<HTMLInputElement>(null);

  const thisMo = currentMonthStr();

  // Keep default due amount synced when workers or payments change
  useEffect(() => {
    setPayDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const w of workers) {
        const paid = workerPaidInMonth(pays, w.id, thisMo);
        const due = Math.max(0, w.salary - paid);
        next[w.id] = prev[w.id] !== undefined && prev[w.id] !== '' ? prev[w.id] : due > 0 ? String(round2(due)) : '';
      }
      return next;
    });
  }, [workers, pays, thisMo]);

  function resetForm() {
    setName('');
    setRole('');
    setSalary('');
    setEditingId(null);
    setErrorMsg('');
  }

  function handleWorkerSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleanName = name.trim();
    const sVal = parseFloat(salary);

    if (!cleanName) {
      setErrorMsg("Enter the worker's name.");
      return;
    }
    if (!Number.isFinite(sVal) || sVal < 0) {
      setErrorMsg('Enter the monthly salary as a valid number.');
      return;
    }

    const record: WorkerRecord = {
      id: editingId ?? uid(),
      name: cleanName.slice(0, SCHEMA_LIMITS.MAX_WORKER_NAME_LEN),
      role: role.trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN),
      salary: toNum(sVal),
    };

    const wasEdit = Boolean(editingId);
    onSaveWorker(record, wasEdit);
    resetForm();
    if (!wasEdit) {
      nameRef.current?.focus();
    }
  }

  function startEdit(w: WorkerRecord) {
    setEditingId(w.id);
    setName(w.name);
    setRole(w.role);
    setSalary(String(w.salary));
    setErrorMsg('');
    nameRef.current?.focus();
  }

  function handlePaySubmit(e: React.FormEvent, w: WorkerRecord) {
    e.preventDefault();
    const raw = payDrafts[w.id] ?? '';
    const amt = parseFloat(raw);
    if (!Number.isFinite(amt) || amt <= 0) {
      return;
    }
    onAddPayment({
      id: uid(),
      date: localDateStr(),
      wid: w.id,
      amount: toNum(amt),
    });
    const newPaid = workerPaidInMonth(pays, w.id, thisMo) + amt;
    const newDue = Math.max(0, w.salary - newPaid);
    setPayDrafts((prev) => ({
      ...prev,
      [w.id]: newDue > 0 ? String(round2(newDue)) : '',
    }));
  }

  const workerNames = new Map(workers.map((w) => [w.id, w.name]));
  const recentPays = pays
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 40);

  return (
    <div className="space-y-6">
      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-4">
          {editingId ? 'Edit worker' : 'Add a worker'}
        </h2>

        <form
          onSubmit={handleWorkerSubmit}
          className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end mb-2"
          autoComplete="off"
        >
          <div className="flex flex-col gap-1 lg:col-span-2">
            <label htmlFor="wName" className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Name
            </label>
            <input
              ref={nameRef}
              id="wName"
              type="text"
              value={name}
              maxLength={SCHEMA_LIMITS.MAX_WORKER_NAME_LEN}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="wRole" className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Role
            </label>
            <input
              id="wRole"
              type="text"
              value={role}
              maxLength={SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN}
              onChange={(e) => setRole(e.target.value)}
              placeholder="optional"
              className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
            />
          </div>

          <div className="flex flex-col gap-1">
            <label htmlFor="wSalary" className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Salary per month
            </label>
            <input
              id="wSalary"
              type="number"
              min="0"
              step="any"
              value={salary}
              onChange={(e) => setSalary(e.target.value)}
              required
              className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
            />
          </div>

          <div className="flex items-center gap-2">
            <button
              type="submit"
              className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
            >
              {editingId ? 'Save changes' : 'Add worker'}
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

        <p className="min-h-5 text-sm text-[#b8342a] dark:text-[#ff8277] mb-2" role="alert">
          {errorMsg}
        </p>

        {workers.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No workers yet. Add a worker above to start tracking monthly pay.
          </div>
        ) : (
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {workers.map((w) => {
              const paid = workerPaidInMonth(pays, w.id, thisMo);
              const due = Math.max(0, w.salary - paid);
              const pct = w.salary > 0 ? Math.min(100, (paid / w.salary) * 100) : 100;
              return (
                <div
                  key={w.id}
                  className="py-4 flex flex-wrap items-center justify-between gap-4"
                >
                  <div className="min-w-[200px] flex-1">
                    <div className="flex items-baseline gap-2">
                      <span className="font-semibold text-slate-900 dark:text-slate-100">
                        {w.name}
                      </span>
                      {w.role && (
                        <span className="text-sm text-slate-500 dark:text-slate-400">
                          · {w.role}
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-num text-slate-500 dark:text-slate-400 mt-0.5">
                      {formatMoney(w.salary, cur)} per month
                    </div>
                    <div
                      className="mt-2 h-1.5 w-full max-w-[240px] bg-slate-200 dark:bg-slate-800 rounded-full overflow-hidden"
                      role="progressbar"
                      aria-valuenow={Math.round(pct)}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-label={`Paid ${Math.round(pct)} percent this month`}
                    >
                      <div
                        className="h-full bg-[#0a6c74] dark:bg-[#55c3cb] transition-all duration-300"
                        style={{ width: `${pct.toFixed(0)}%` }}
                      />
                    </div>
                    <div
                      className={`mt-1.5 text-sm font-num ${
                        due > 0
                          ? 'text-[#b8342a] dark:text-[#ff8277]'
                          : 'text-[#12794f] dark:text-[#46c595]'
                      }`}
                    >
                      {due > 0
                        ? `${formatMoney(due, cur)} still to pay this month`
                        : 'Paid in full this month'}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <form
                      onSubmit={(e) => handlePaySubmit(e, w)}
                      className="flex items-center gap-2"
                    >
                      <input
                        type="number"
                        min="0"
                        step="any"
                        placeholder="Amount"
                        value={payDrafts[w.id] ?? ''}
                        onChange={(e) =>
                          setPayDrafts((prev) => ({
                            ...prev,
                            [w.id]: e.target.value,
                          }))
                        }
                        aria-label={`Amount to pay ${w.name}`}
                        className="w-28 px-3 py-1.5 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
                      />
                      <button
                        type="submit"
                        className="px-3.5 py-1.5 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        Pay
                      </button>
                    </form>

                    <button
                      type="button"
                      onClick={() => startEdit(w)}
                      aria-label={`Edit ${w.name}`}
                      className="px-2 py-1.5 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#0a6c74] dark:hover:text-[#55c3cb] hover:bg-[#dff0f1] dark:hover:bg-[#14343a] transition cursor-pointer"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        if (editingId === w.id) resetForm();
                        onDeleteWorker(w.id);
                      }}
                      aria-label={`Delete ${w.name}`}
                      className="px-2 py-1.5 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#b8342a] dark:hover:text-[#ff8277] hover:bg-[#fbe6e3] dark:hover:bg-[#3d1c19] transition cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100 mb-3">
          Payments made
        </h2>

        {recentPays.length === 0 ? (
          <div className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
            No payments recorded.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 text-left">Date</th>
                  <th className="py-2 px-3 text-left">Worker</th>
                  <th className="py-2 px-3 text-right">Amount</th>
                  <th className="py-2 pl-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {recentPays.map((p) => (
                  <tr
                    key={p.id}
                    className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                  >
                    <td className="py-2.5 pr-3 whitespace-nowrap text-slate-600 dark:text-slate-400">
                      {dateLabel(p.date)}
                    </td>
                    <td className="py-2.5 px-3 text-slate-900 dark:text-slate-100 font-medium">
                      {workerNames.get(p.wid) ?? 'Removed worker'}
                    </td>
                    <td className="py-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                      {formatMoney(p.amount, cur)}
                    </td>
                    <td className="py-2.5 pl-3 text-right">
                      <button
                        type="button"
                        onClick={() => onDeletePayment(p.id)}
                        aria-label="Delete payment"
                        className="px-2 py-1 rounded text-xs font-medium text-slate-600 dark:text-slate-400 hover:text-[#b8342a] dark:hover:text-[#ff8277] hover:bg-[#fbe6e3] dark:hover:bg-[#3d1c19] transition cursor-pointer"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
