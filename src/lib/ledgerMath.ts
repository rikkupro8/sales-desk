import {
  ExpenseRecord,
  LedgerData,
  LedgerTotals,
  SalaryPayment,
  SaleRecord,
  SCHEMA_LIMITS,
  WorkerRecord,
} from '../types/ledger';

export function pad2(n: number): string {
  return String(n).padStart(2, '0');
}

export function localDateStr(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function currentMonthStr(): string {
  return localDateStr().slice(0, 7);
}

export function uid(): string {
  const rand = Math.random().toString(36).slice(2, 10);
  const ts = Date.now().toString(36).slice(-4);
  return `${ts}${rand}`;
}

export function toNum(v: unknown): number {
  const n = typeof v === 'number' ? v : parseFloat(String(v));
  return Number.isFinite(n) ? n : 0;
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

const numberFormatter = new Intl.NumberFormat('en-IN', {
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

const compactFormatter = new Intl.NumberFormat('en-IN', {
  notation: 'compact',
  maximumFractionDigits: 1,
});

export function formatNum(v: number): string {
  return numberFormatter.format(round2(v));
}

export function formatCompact(v: number): string {
  return compactFormatter.format(v);
}

export function formatMoney(v: number, cur: string): string {
  const abs = numberFormatter.format(Math.abs(round2(v)));
  return `${v < 0 ? '−' : ''}${cur}${abs}`;
}

export function monthLabel(m: string): string {
  const parts = m.split('-');
  const y = Number(parts[0]);
  const mo = Number(parts[1]);
  if (!y || !mo) return m;
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', {
    month: 'short',
    year: 'numeric',
  });
}

export function monthShort(m: string): string {
  const parts = m.split('-');
  const y = Number(parts[0]);
  const mo = Number(parts[1]);
  if (!y || !mo) return m;
  return new Date(y, mo - 1, 1).toLocaleString('en-IN', { month: 'short' });
}

export function dateLabel(d: string): string {
  const parts = d.split('-');
  const y = Number(parts[0]);
  const mo = Number(parts[1]);
  const day = Number(parts[2]);
  if (!y || !mo || !day) return d;
  return new Date(y, mo - 1, day).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
  });
}

export function inPeriod(date: string, period: string): boolean {
  return period === 'all' || date.startsWith(period);
}

export function computeTotals(data: LedgerData, period: string): LedgerTotals {
  let rev = 0;
  let cogs = 0;
  let exp = 0;
  let wages = 0;

  for (const s of data.sales) {
    if (inPeriod(s.date, period)) {
      rev += s.qty * s.price;
      cogs += s.qty * s.cost;
    }
  }
  for (const e of data.expenses) {
    if (inPeriod(e.date, period)) {
      exp += e.amount;
    }
  }
  for (const p of data.pays) {
    if (inPeriod(p.date, period)) {
      wages += p.amount;
    }
  }

  const gross = rev - cogs;
  const net = gross - exp - wages;
  return { rev, cogs, gross, exp, wages, net };
}

export function getAvailableMonths(data: LedgerData, activePeriod: string): string[] {
  const set = new Set<string>([currentMonthStr()]);
  for (const s of data.sales) set.add(s.date.slice(0, 7));
  for (const e of data.expenses) set.add(e.date.slice(0, 7));
  for (const p of data.pays) set.add(p.date.slice(0, 7));
  if (activePeriod !== 'all') set.add(activePeriod);
  return Array.from(set).sort().reverse();
}

export function workerPaidInMonth(pays: SalaryPayment[], wid: string, month: string): number {
  return pays
    .filter((p) => p.wid === wid && p.date.startsWith(month))
    .reduce((acc, p) => acc + p.amount, 0);
}

export function createDemoLedger(): LedgerData {
  const d = (offsetMonths: number, day: number) => {
    const now = new Date();
    return localDateStr(new Date(now.getFullYear(), now.getMonth() + offsetMonths, day));
  };
  const w1 = uid();
  const w2 = uid();
  const w3 = uid();

  return {
    v: 1,
    demo: true,
    cur: '₹',
    sales: [
      { id: uid(), date: d(0, 2), item: 'Cotton shirts', qty: 24, price: 650, cost: 410 },
      { id: uid(), date: d(0, 4), item: 'Denim jeans', qty: 15, price: 1250, cost: 820 },
      { id: uid(), date: d(0, 7), item: 'Canvas bags', qty: 40, price: 280, cost: 150 },
      { id: uid(), date: d(-1, 5), item: 'Cotton shirts', qty: 30, price: 650, cost: 410 },
      { id: uid(), date: d(-1, 14), item: 'Denim jeans', qty: 22, price: 1250, cost: 820 },
      { id: uid(), date: d(-1, 21), item: 'Canvas bags', qty: 55, price: 280, cost: 150 },
      { id: uid(), date: d(-2, 6), item: 'Cotton shirts', qty: 18, price: 650, cost: 410 },
      { id: uid(), date: d(-2, 18), item: 'Denim jeans', qty: 12, price: 1250, cost: 820 },
    ],
    expenses: [
      { id: uid(), date: d(0, 1), label: 'Shop rent', amount: 18000 },
      { id: uid(), date: d(0, 6), label: 'Electricity', amount: 2900 },
      { id: uid(), date: d(-1, 1), label: 'Shop rent', amount: 18000 },
      { id: uid(), date: d(-1, 8), label: 'Packaging', amount: 3400 },
      { id: uid(), date: d(-2, 1), label: 'Shop rent', amount: 18000 },
    ],
    workers: [
      { id: w1, name: 'Ravi', role: 'Counter', salary: 15000 },
      { id: w2, name: 'Meena', role: 'Stock', salary: 12000 },
      { id: w3, name: 'Imran', role: 'Delivery', salary: 9000 },
    ],
    pays: [
      { id: uid(), date: d(0, 3), wid: w1, amount: 15000 },
      { id: uid(), date: d(0, 3), wid: w2, amount: 6000 },
      { id: uid(), date: d(-1, 3), wid: w1, amount: 15000 },
      { id: uid(), date: d(-1, 3), wid: w2, amount: 12000 },
      { id: uid(), date: d(-1, 3), wid: w3, amount: 9000 },
      { id: uid(), date: d(-2, 3), wid: w1, amount: 15000 },
      { id: uid(), date: d(-2, 3), wid: w2, amount: 12000 },
      { id: uid(), date: d(-2, 3), wid: w3, amount: 9000 },
    ],
  };
}

function sanitizeId(raw: unknown): string {
  const s = String(raw ?? '').trim();
  if (s.length >= 1 && s.length <= SCHEMA_LIMITS.MAX_ID_LEN && SCHEMA_LIMITS.ID_REGEX.test(s)) {
    return s;
  }
  return uid();
}

function sanitizeDate(raw: unknown): string {
  const s = String(raw ?? '').trim();
  return SCHEMA_LIMITS.DATE_REGEX.test(s) ? s : localDateStr();
}

export function normalizeLedger(raw: unknown): LedgerData {
  const d = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const arr = (v: unknown) => (Array.isArray(v) ? v : []);

  const curRaw = typeof d.cur === 'string' && d.cur.trim() ? d.cur.trim() : '₹';

  const sales: SaleRecord[] = arr(d.sales)
    .map((item) => {
      const s = item as Record<string, unknown>;
      const qty = Math.max(0.01, toNum(s.qty));
      return {
        id: sanitizeId(s.id),
        date: sanitizeDate(s.date),
        item: String(s.item ?? 'Item').trim().slice(0, SCHEMA_LIMITS.MAX_ITEM_LEN) || 'Item',
        qty,
        price: Math.max(0, toNum(s.price)),
        cost: Math.max(0, toNum(s.cost)),
      };
    });

  const expenses: ExpenseRecord[] = arr(d.expenses)
    .map((item) => {
      const e = item as Record<string, unknown>;
      return {
        id: sanitizeId(e.id),
        date: sanitizeDate(e.date),
        label: String(e.label ?? 'Expense').trim().slice(0, SCHEMA_LIMITS.MAX_LABEL_LEN) || 'Expense',
        amount: Math.max(0.01, toNum(e.amount)),
      };
    });

  const workers: WorkerRecord[] = arr(d.workers)
    .map((item) => {
      const w = item as Record<string, unknown>;
      return {
        id: sanitizeId(w.id),
        name: String(w.name ?? 'Worker').trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_NAME_LEN) || 'Worker',
        role: String(w.role ?? '').trim().slice(0, SCHEMA_LIMITS.MAX_WORKER_ROLE_LEN),
        salary: Math.max(0, toNum(w.salary)),
      };
    });

  const pays: SalaryPayment[] = arr(d.pays)
    .map((item) => {
      const p = item as Record<string, unknown>;
      return {
        id: sanitizeId(p.id),
        date: sanitizeDate(p.date),
        wid: sanitizeId(p.wid),
        amount: Math.max(0.01, toNum(p.amount)),
      };
    });

  return {
    v: 1,
    demo: Boolean(d.demo),
    cur: curRaw.slice(0, SCHEMA_LIMITS.MAX_CURRENCY_LEN),
    sales,
    expenses,
    workers,
    pays,
  };
}

export function evaluateExpression(src: string): number | null {
  const s = src
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .replace(/−/g, '-')
    .replace(/,/g, '')
    .replace(/\s+/g, '');
  if (!s) return null;

  let i = 0;

  function numTok(): { v: number; pct: boolean } {
    const m = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
    if (!m) throw new Error('Not a number');
    i += m[0].length;
    return { v: parseFloat(m[0]), pct: false };
  }

  function primary(): { v: number; pct: boolean } {
    if (s[i] === '(') {
      i++;
      const v = expr();
      if (s[i] !== ')') throw new Error('Missing )');
      i++;
      return { v: v.v, pct: false };
    }
    return numTok();
  }

  function postfix(): { v: number; pct: boolean } {
    let p = primary();
    while (s[i] === '%') {
      i++;
      p = { v: p.v / 100, pct: true };
    }
    return p;
  }

  function power(): { v: number; pct: boolean } {
    const b = postfix();
    if (s[i] === '^') {
      i++;
      const e = unary();
      return { v: Math.pow(b.v, e.v), pct: false };
    }
    return b;
  }

  function unary(): { v: number; pct: boolean } {
    if (s[i] === '-') {
      i++;
      const u = unary();
      return { v: -u.v, pct: u.pct };
    }
    if (s[i] === '+') {
      i++;
      return unary();
    }
    return power();
  }

  function term(): { v: number; pct: boolean } {
    let l = unary();
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i++];
      const r = unary();
      if (op === '/' && r.v === 0) throw new Error('Divide by zero');
      l = { v: op === '*' ? l.v * r.v : l.v / r.v, pct: false };
    }
    return l;
  }

  function expr(): { v: number; pct: boolean } {
    let l = term();
    while (s[i] === '+' || s[i] === '-') {
      const op = s[i++];
      const r = term();
      const rv = r.pct ? l.v * r.v : r.v;
      l = { v: op === '+' ? l.v + rv : l.v - rv, pct: false };
    }
    return l;
  }

  const res = expr();
  if (i < s.length) throw new Error(`Unexpected ${s[i]}`);
  if (!Number.isFinite(res.v)) throw new Error('Not finite');
  return +res.v.toPrecision(12);
}
