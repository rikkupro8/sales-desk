import React, { useMemo, useRef, useState } from 'react';
import { evaluateExpression, formatMoney } from '../lib/ledgerMath';

interface CalculatorTabProps {
  cur: string;
}

interface CalcHistoryItem {
  expr: string;
  res: number;
}

const KEYS: Array<{ label: string; key: string; variant?: 'op' | 'eq' }> = [
  { label: 'C', key: 'clr', variant: 'op' },
  { label: '⌫', key: 'bk', variant: 'op' },
  { label: '%', key: '%', variant: 'op' },
  { label: '÷', key: '÷', variant: 'op' },
  { label: '7', key: '7' },
  { label: '8', key: '8' },
  { label: '9', key: '9' },
  { label: '×', key: '×', variant: 'op' },
  { label: '4', key: '4' },
  { label: '5', key: '5' },
  { label: '6', key: '6' },
  { label: '−', key: '−', variant: 'op' },
  { label: '1', key: '1' },
  { label: '2', key: '2' },
  { label: '3', key: '3' },
  { label: '+', key: '+', variant: 'op' },
  { label: '(', key: '(' },
  { label: '0', key: '0' },
  { label: ')', key: ')' },
  { label: '^', key: '^', variant: 'op' },
  { label: '.', key: '.' },
  { label: 'Ans', key: 'ans', variant: 'op' },
  { label: '=', key: 'eq', variant: 'eq' },
];

const resFormatter = new Intl.NumberFormat('en-IN', {
  maximumFractionDigits: 10,
});

function pctStr(v: number): string {
  return `${Math.round(v * 100) / 100}%`;
}

export function CalculatorTab({ cur }: CalculatorTabProps) {
  const [exprText, setExprText] = useState('');
  const [statusError, setStatusError] = useState('');
  const [ans, setAns] = useState(0);
  const [history, setHistory] = useState<CalcHistoryItem[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);

  // Margin check
  const [m1Cost, setM1Cost] = useState('');
  const [m1Price, setM1Price] = useState('');

  // Target price
  const [m2Cost, setM2Cost] = useState('');
  const [m2Target, setM2Target] = useState('');
  const [m2Mode, setM2Mode] = useState<'margin' | 'markup'>('margin');

  // Discount
  const [m3Price, setM3Price] = useState('');
  const [m3Disc, setM3Disc] = useState('');

  const livePreview = useMemo(() => {
    if (statusError) return statusError;
    try {
      const v = evaluateExpression(exprText);
      return v === null ? '' : `= ${resFormatter.format(v)}`;
    } catch {
      return '';
    }
  }, [exprText, statusError]);

  function insertText(token: string) {
    const el = inputRef.current;
    if (!el) {
      setExprText((prev) => prev + token);
      return;
    }
    const start = el.selectionStart ?? exprText.length;
    const end = el.selectionEnd ?? start;
    const next = exprText.slice(0, start) + token + exprText.slice(end);
    setExprText(next);
    setStatusError('');
    requestAnimationFrame(() => {
      el.focus();
      const pos = start + token.length;
      el.setSelectionRange(pos, pos);
    });
  }

  function handleBackspace() {
    const el = inputRef.current;
    if (!el) {
      setExprText((prev) => prev.slice(0, -1));
      return;
    }
    const start = el.selectionStart ?? exprText.length;
    const end = el.selectionEnd ?? start;
    let next = exprText;
    let nextPos = start;
    if (start === end && start > 0) {
      next = exprText.slice(0, start - 1) + exprText.slice(end);
      nextPos = start - 1;
    } else if (start !== end) {
      next = exprText.slice(0, start) + exprText.slice(end);
    }
    setExprText(next);
    setStatusError('');
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(nextPos, nextPos);
    });
  }

  function handleEquals() {
    try {
      const v = evaluateExpression(exprText);
      if (v === null) return;
      setHistory((prev) => [{ expr: exprText, res: v }, ...prev].slice(0, 6));
      setAns(v);
      setExprText(String(v));
      setStatusError('');
    } catch {
      setStatusError('Check the expression');
    }
  }

  function handleKeyPress(key: string) {
    if (key === 'clr') {
      setExprText('');
      setStatusError('');
      inputRef.current?.focus();
    } else if (key === 'bk') {
      handleBackspace();
    } else if (key === 'ans') {
      insertText(String(ans));
    } else if (key === 'eq') {
      handleEquals();
    } else {
      insertText(key);
    }
  }

  // Helper readouts
  const m1Output = useMemo(() => {
    const c = parseFloat(m1Cost);
    const p = parseFloat(m1Price);
    if (!Number.isFinite(c) || !Number.isFinite(p) || p <= 0) {
      return 'Enter cost and price.';
    }
    const profit = p - c;
    return `Profit ${formatMoney(profit, cur)} each. Margin ${pctStr((profit / p) * 100)} of price. Markup ${
      c > 0 ? pctStr((profit / c) * 100) : 'n/a'
    } of cost.`;
  }, [m1Cost, m1Price, cur]);

  const m2Output = useMemo(() => {
    const c = parseFloat(m2Cost);
    const t = parseFloat(m2Target);
    if (!Number.isFinite(c) || !Number.isFinite(t)) {
      return 'Enter cost and target.';
    }
    if (m2Mode === 'margin' && t >= 100) {
      return 'A margin must be under 100%.';
    }
    const price = m2Mode === 'margin' ? c / (1 - t / 100) : c * (1 + t / 100);
    return `Sell at ${formatMoney(price, cur)}. Profit ${formatMoney(price - c, cur)} each.`;
  }, [m2Cost, m2Target, m2Mode, cur]);

  const m3Output = useMemo(() => {
    const p = parseFloat(m3Price);
    const d = parseFloat(m3Disc);
    if (!Number.isFinite(p) || !Number.isFinite(d)) {
      return 'Enter price and discount.';
    }
    return `Customer pays ${formatMoney(p * (1 - d / 100), cur)}. Discount ${formatMoney(
      p * (d / 100),
      cur
    )}.`;
  }, [m3Price, m3Disc, cur]);

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
      {/* Main calculator */}
      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-md w-full">
        <label
          htmlFor="calcIn"
          className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-2"
        >
          Calculator
        </label>
        <input
          ref={inputRef}
          id="calcIn"
          type="text"
          inputMode="decimal"
          autoComplete="off"
          spellCheck={false}
          placeholder="0"
          value={exprText}
          onChange={(e) => {
            setExprText(e.target.value);
            setStatusError('');
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              handleEquals();
            }
          }}
          className="w-full px-3.5 py-3 text-right font-num text-xl bg-slate-50 dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
        />
        <div
          aria-live="polite"
          className="min-h-7 py-1.5 px-1 text-right font-num text-base text-slate-500 dark:text-slate-400"
        >
          {livePreview}
        </div>

        <div className="grid grid-cols-4 gap-2">
          {KEYS.map((k) => (
            <button
              key={k.key}
              type="button"
              onClick={() => handleKeyPress(k.key)}
              className={`py-3 rounded-lg font-num text-base cursor-pointer transition-colors border ${
                k.variant === 'eq'
                  ? 'col-span-2 bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] border-[#0a6c74] dark:border-[#55c3cb] font-medium hover:brightness-110'
                  : k.variant === 'op'
                  ? 'bg-white dark:bg-[#0d141b] border-slate-200 dark:border-slate-700 text-[#0a6c74] dark:text-[#55c3cb] font-medium hover:bg-[#dff0f1] dark:hover:bg-[#14343a]'
                  : 'bg-white dark:bg-[#0d141b] border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              {k.label}
            </button>
          ))}
        </div>

        {history.length > 0 && (
          <div className="mt-4 pt-3 border-t border-slate-200 dark:border-slate-800 flex flex-col gap-1">
            {history.map((h, idx) => (
              <button
                key={`${h.expr}-${idx}`}
                type="button"
                onClick={() => {
                  setExprText(h.expr);
                  setStatusError('');
                  inputRef.current?.focus();
                }}
                className="text-right font-num text-xs text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-[#dff0f1] dark:hover:bg-[#14343a] px-2 py-1 rounded transition cursor-pointer"
              >
                {h.expr} = {resFormatter.format(h.res)}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Margin / Target / Discount quick tools */}
      <div className="space-y-5">
        <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Margin check
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="m1c" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cost
              </label>
              <input
                id="m1c"
                type="number"
                step="any"
                min="0"
                value={m1Cost}
                onChange={(e) => setM1Cost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="m1p" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Sell price
              </label>
              <input
                id="m1p"
                type="number"
                step="any"
                min="0"
                value={m1Price}
                onChange={(e) => setM1Price(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
          </div>
          <div className="font-num text-sm bg-[#dff0f1] dark:bg-[#14343a] text-[#0f172a] dark:text-[#e8eef3] rounded-lg px-3 py-2.5">
            {m1Output}
          </div>
        </section>

        <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Price for a target
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="m2c" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Cost
              </label>
              <input
                id="m2c"
                type="number"
                step="any"
                min="0"
                value={m2Cost}
                onChange={(e) => setM2Cost(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="m2t" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Target %
              </label>
              <input
                id="m2t"
                type="number"
                step="any"
                min="0"
                value={m2Target}
                onChange={(e) => setM2Target(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="m2k" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Type
              </label>
              <select
                id="m2k"
                value={m2Mode}
                onChange={(e) => setM2Mode(e.target.value as 'margin' | 'markup')}
                className="w-full px-3 py-2 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              >
                <option value="margin">Margin</option>
                <option value="markup">Markup</option>
              </select>
            </div>
          </div>
          <div className="font-num text-sm bg-[#dff0f1] dark:bg-[#14343a] text-[#0f172a] dark:text-[#e8eef3] rounded-lg px-3 py-2.5">
            {m2Output}
          </div>
        </section>

        <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
            Discount
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor="m3p" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Price
              </label>
              <input
                id="m3p"
                type="number"
                step="any"
                min="0"
                value={m3Price}
                onChange={(e) => setM3Price(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
            <div className="flex flex-col gap-1">
              <label htmlFor="m3d" className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Discount %
              </label>
              <input
                id="m3d"
                type="number"
                step="any"
                min="0"
                value={m3Disc}
                onChange={(e) => setM3Disc(e.target.value)}
                className="w-full px-3 py-2 text-sm font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
              />
            </div>
          </div>
          <div className="font-num text-sm bg-[#dff0f1] dark:bg-[#14343a] text-[#0f172a] dark:text-[#e8eef3] rounded-lg px-3 py-2.5">
            {m3Output}
          </div>
        </section>
      </div>
    </div>
  );
}
