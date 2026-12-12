export interface SaleRecord {
  id: string;
  date: string; // YYYY-MM-DD
  item: string;
  qty: number;
  price: number;
  cost: number;
}

export interface ExpenseRecord {
  id: string;
  date: string; // YYYY-MM-DD
  label: string;
  amount: number;
}

export interface WorkerRecord {
  id: string;
  name: string;
  role: string;
  salary: number;
}

export interface SalaryPayment {
  id: string;
  date: string; // YYYY-MM-DD
  wid: string;
  amount: number;
}

export interface LedgerData {
  v: 1;
  demo: boolean;
  cur: string;
  sales: SaleRecord[];
  expenses: ExpenseRecord[];
  workers: WorkerRecord[];
  pays: SalaryPayment[];
}

export interface LedgerTotals {
  rev: number;
  cogs: number;
  gross: number;
  exp: number;
  wages: number;
  net: number;
}

export type TabId = 'overview' | 'sales' | 'workers' | 'expenses' | 'calc' | 'ai' | 'backup';

export type ThemeMode = 'system' | 'light' | 'dark';

export const SCHEMA_LIMITS = {
  ID_REGEX: /^[a-zA-Z0-9_-]+$/,
  DATE_REGEX: /^\d{4}-\d{2}-\d{2}$/,
  MAX_ID_LEN: 128,
  MAX_CURRENCY_LEN: 4,
  MAX_ITEM_LEN: 160,
  MAX_LABEL_LEN: 160,
  MAX_WORKER_NAME_LEN: 120,
  MAX_WORKER_ROLE_LEN: 120,
} as const;
