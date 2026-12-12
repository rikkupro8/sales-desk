import { LedgerData, TabId } from '../types/ledger';
import {
  computeTotals,
  currentMonthStr,
  formatCompact,
  formatMoney,
  formatNum,
  inPeriod,
  monthLabel,
  monthShort,
  pad2,
  workerPaidInMonth,
} from '../lib/ledgerMath';

interface OverviewTabProps {
  data: LedgerData;
  period: string;
  onSelectPeriod: (period: string) => void;
  onNavigate: (tab: TabId) => void;
}

export function OverviewTab({
  data,
  period,
  onSelectPeriod,
  onNavigate,
}: OverviewTabProps) {
  const totals = computeTotals(data, period);
  const periodLabel = period === 'all' ? 'all time' : monthLabel(period);
  const marginPct =
    totals.rev > 0 ? Math.round((totals.net / totals.rev) * 1000) / 10 : 0;

  // Last 6 months chart data
  const now = new Date();
  const months: string[] = [];
  for (let i = 5; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    months.push(`${d.getFullYear()}-${pad2(d.getMonth() + 1)}`);
  }
  const monthValues = months.map((m) => computeTotals(data, m).net);
  const chartW = 600;
  const chartH = 232;
  const topPad = 30;
  const botPad = 32;
  const slot = chartW / 6;
  const barW = 50;
  const maxVal = Math.max(...monthValues, 0);
  const minVal = Math.min(...monthValues, 0);
  const span = maxVal === minVal ? 1 : maxVal - minVal;
  const yFor = (v: number) =>
    topPad + ((maxVal - v) / span) * (chartH - topPad - botPad);
  const yZero = yFor(0);

  // Workers salaries this month
  const thisMo = currentMonthStr();
  const totalSalary = data.workers.reduce((sum, w) => sum + w.salary, 0);
  const totalPaidThisMo = data.workers.reduce(
    (sum, w) => sum + workerPaidInMonth(data.pays, w.id, thisMo),
    0
  );
  const totalDueThisMo = data.workers.reduce((sum, w) => {
    const paid = workerPaidInMonth(data.pays, w.id, thisMo);
    return sum + Math.max(0, w.salary - paid);
  }, 0);

  // Items by profit in selected period
  const itemMap = new Map<
    string,
    { name: string; qty: number; rev: number; profit: number }
  >();
  for (const s of data.sales) {
    if (!inPeriod(s.date, period)) continue;
    const key = s.item.trim().toLowerCase();
    const existing = itemMap.get(key);
    const rev = s.qty * s.price;
    const profit = s.qty * (s.price - s.cost);
    if (existing) {
      existing.qty += s.qty;
      existing.rev += rev;
      existing.profit += profit;
    } else {
      itemMap.set(key, {
        name: s.item.trim(),
        qty: s.qty,
        rev,
        profit,
      });
    }
  }
  const topItems = Array.from(itemMap.values())
    .sort((a, b) => b.profit - a.profit)
    .slice(0, 8);

  const absMoney = (v: number) => formatMoney(Math.abs(v), data.cur);

  return (
    <div className="space-y-6">
      {/* Top 2-column row: P&L statement + 6-month chart */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
              Net result, {periodLabel}
            </div>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <span
                className={`font-num text-3xl sm:text-4xl font-semibold tracking-tight ${
                  totals.net > 0
                    ? 'text-[#12794f] dark:text-[#46c595]'
                    : totals.net < 0
                    ? 'text-[#b8342a] dark:text-[#ff8277]'
                    : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatMoney(totals.net, data.cur)}
              </span>
              <span
                className={`inline-flex items-center px-2 py-0.5 rounded-md text-xs font-semibold ${
                  totals.net > 0
                    ? 'bg-[#def3ea] text-[#12794f] dark:bg-[#123528] dark:text-[#46c595]'
                    : totals.net < 0
                    ? 'bg-[#fbe6e3] text-[#b8342a] dark:bg-[#3d1c19] dark:text-[#ff8277]'
                    : 'bg-[#dff0f1] text-[#0a6c74] dark:bg-[#14343a] dark:text-[#55c3cb]'
                }`}
              >
                {totals.net > 0 ? 'Profit' : totals.net < 0 ? 'Loss' : 'Break-even'}
              </span>
            </div>
            <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
              {totals.rev > 0
                ? `That is ${marginPct}% of sales.`
                : 'No sales recorded in this period yet.'}
            </p>
          </div>

          <table className="w-full mt-5 font-num text-sm border-collapse">
            <tbody>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <td className="py-2.5 text-slate-500 dark:text-slate-400 font-sans">
                  Sales
                </td>
                <td className="py-2.5 text-right text-slate-900 dark:text-slate-100">
                  {formatMoney(totals.rev, data.cur)}
                </td>
              </tr>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <td className="py-2.5 text-slate-500 dark:text-slate-400 font-sans">
                  Cost of goods
                </td>
                <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                  −{absMoney(totals.cogs)}
                </td>
              </tr>
              <tr className="border-b border-slate-900 dark:border-slate-200 font-semibold">
                <td className="py-2.5 text-slate-900 dark:text-slate-100 font-sans">
                  Gross profit
                </td>
                <td className="py-2.5 text-right text-slate-900 dark:text-slate-100">
                  {formatMoney(totals.gross, data.cur)}
                </td>
              </tr>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <td className="py-2.5 text-slate-500 dark:text-slate-400 font-sans">
                  Expenses
                </td>
                <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                  −{absMoney(totals.exp)}
                </td>
              </tr>
              <tr className="border-b border-slate-200 dark:border-slate-800">
                <td className="py-2.5 text-slate-500 dark:text-slate-400 font-sans">
                  Salaries paid
                </td>
                <td className="py-2.5 text-right text-slate-700 dark:text-slate-300">
                  −{absMoney(totals.wages)}
                </td>
              </tr>
              <tr className="border-t-2 border-slate-900 dark:border-slate-200 font-semibold">
                <td className="pt-3 text-slate-900 dark:text-slate-100 font-sans">
                  Net {totals.net < 0 ? 'loss' : 'profit'}
                </td>
                <td
                  className={`pt-3 text-right ${
                    totals.net > 0
                      ? 'text-[#12794f] dark:text-[#46c595]'
                      : totals.net < 0
                      ? 'text-[#b8342a] dark:text-[#ff8277]'
                      : 'text-slate-900 dark:text-slate-100'
                  }`}
                >
                  {formatMoney(totals.net, data.cur)}
                </td>
              </tr>
            </tbody>
          </table>
        </section>

        <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              Net result by month
            </h2>
            <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
              Last six months, after cost of goods, expenses, and salaries paid. Click a month to filter.
            </p>
          </div>

          <div className="mt-4">
            <svg
              className="w-full h-auto block"
              viewBox={`0 0 ${chartW} ${chartH}`}
              role="img"
              aria-label={`Net result by month: ${months
                .map((m, i) => `${monthShort(m)} ${formatMoney(monthValues[i], data.cur)}`)
                .join(', ')}`}
            >
              <line
                x1="0"
                x2={chartW}
                y1={yZero}
                y2={yZero}
                className="stroke-slate-300 dark:stroke-slate-700"
                strokeWidth="1"
              />
              {months.map((m, i) => {
                const v = monthValues[i];
                const x = i * slot + (slot - barW) / 2;
                const yy = yFor(v);
                const h = Math.max(Math.abs(yy - yZero), v === 0 ? 0 : 2);
                const by = v >= 0 ? yZero - h : yZero;
                const isDimmed = period !== 'all' && period !== m;
                const labelY = v >= 0 ? by - 7 : by + h + 15;
                return (
                  <g
                    key={m}
                    onClick={() => onSelectPeriod(m)}
                    className="cursor-pointer group"
                  >
                    <rect
                      x={i * slot}
                      y={0}
                      width={slot}
                      height={chartH}
                      fill="transparent"
                    />
                    <rect
                      x={x}
                      y={by}
                      width={barW}
                      height={h}
                      rx={3}
                      className={`${
                        v >= 0
                          ? 'fill-[#12794f] dark:fill-[#46c595]'
                          : 'fill-[#b8342a] dark:fill-[#ff8277]'
                      } ${isDimmed ? 'opacity-40 group-hover:opacity-75' : 'opacity-100'} transition-opacity duration-150`}
                    />
                    <text
                      x={x + barW / 2}
                      y={labelY}
                      textAnchor="middle"
                      className="fill-slate-600 dark:fill-slate-400 font-num text-[12px]"
                    >
                      {v < 0 ? '−' : ''}
                      {formatCompact(Math.abs(v))}
                    </text>
                    <text
                      x={x + barW / 2}
                      y={chartH - 8}
                      textAnchor="middle"
                      className={`font-num text-[12px] ${
                        period === m
                          ? 'fill-[#0a6c74] dark:fill-[#55c3cb] font-semibold'
                          : 'fill-slate-500 dark:fill-slate-400'
                      }`}
                    >
                      {monthShort(m)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </section>
      </div>

      {/* Salaries this month */}
      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Salaries this month
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('workers')}
            className="text-sm font-medium text-[#0a6c74] dark:text-[#55c3cb] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Manage workers
          </button>
        </div>

        {data.workers.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400 space-y-3">
            <p>No workers yet. Add your team in the Workers tab to track monthly salaries.</p>
            <button
              type="button"
              onClick={() => onNavigate('workers')}
              className="px-4 py-2 rounded-lg bg-[#0a6c74] text-white text-sm font-medium hover:brightness-110 transition cursor-pointer"
            >
              Add first worker
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 text-left">Worker</th>
                  <th className="py-2 px-3 text-right">Salary</th>
                  <th className="py-2 px-3 text-right">Paid in {monthShort(thisMo)}</th>
                  <th className="py-2 pl-3 text-right">Still to pay</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {data.workers.map((w) => {
                  const paid = workerPaidInMonth(data.pays, w.id, thisMo);
                  const due = Math.max(0, w.salary - paid);
                  return (
                    <tr
                      key={w.id}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 pr-4 text-slate-900 dark:text-slate-100 font-medium">
                        {w.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                        {formatMoney(w.salary, data.cur)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                        {formatMoney(paid, data.cur)}
                      </td>
                      <td
                        className={`py-2.5 pl-3 text-right font-num font-medium ${
                          due > 0
                            ? 'text-[#b8342a] dark:text-[#ff8277]'
                            : 'text-[#12794f] dark:text-[#46c595]'
                        }`}
                      >
                        {due > 0 ? formatMoney(due, data.cur) : 'Paid'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              <tfoot>
                <tr className="border-t-2 border-slate-200 dark:border-slate-700 font-semibold">
                  <td className="pt-2.5 pr-4 text-slate-900 dark:text-slate-100">Total</td>
                  <td className="pt-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                    {formatMoney(totalSalary, data.cur)}
                  </td>
                  <td className="pt-2.5 px-3 text-right font-num text-slate-900 dark:text-slate-100">
                    {formatMoney(totalPaidThisMo, data.cur)}
                  </td>
                  <td className="pt-2.5 pl-3 text-right font-num text-slate-900 dark:text-slate-100">
                    {formatMoney(totalDueThisMo, data.cur)}
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </section>

      {/* Items by profit */}
      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <div className="flex items-center justify-between gap-4 mb-3">
          <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
            Items by profit
          </h2>
          <button
            type="button"
            onClick={() => onNavigate('sales')}
            className="text-sm font-medium text-[#0a6c74] dark:text-[#55c3cb] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
          >
            Record sale
          </button>
        </div>

        {topItems.length === 0 ? (
          <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400 space-y-3">
            <p>No sales in {periodLabel}.</p>
            <button
              type="button"
              onClick={() => onNavigate('sales')}
              className="px-4 py-2 rounded-lg bg-[#0a6c74] text-white text-sm font-medium hover:brightness-110 transition cursor-pointer"
            >
              Record first sale
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-xs font-medium text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-4 text-left">Item</th>
                  <th className="py-2 px-3 text-right">Sold</th>
                  <th className="py-2 px-3 text-right">Sales</th>
                  <th className="py-2 px-3 text-right">Profit</th>
                  <th className="py-2 pl-3 text-right">Margin</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                {topItems.map((r) => {
                  const mg = r.rev > 0 ? Math.round((r.profit / r.rev) * 1000) / 10 : 0;
                  return (
                    <tr
                      key={r.name}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 pr-4 text-slate-900 dark:text-slate-100 font-medium">
                        {r.name}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                        {formatNum(r.qty)}
                      </td>
                      <td className="py-2.5 px-3 text-right font-num text-slate-700 dark:text-slate-300">
                        {formatMoney(r.rev, data.cur)}
                      </td>
                      <td
                        className={`py-2.5 px-3 text-right font-num font-medium ${
                          r.profit < 0
                            ? 'text-[#b8342a] dark:text-[#ff8277]'
                            : 'text-[#12794f] dark:text-[#46c595]'
                        }`}
                      >
                        {formatMoney(r.profit, data.cur)}
                      </td>
                      <td className="py-2.5 pl-3 text-right font-num text-slate-700 dark:text-slate-300">
                        {mg}%
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
