import { useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, User } from 'firebase/auth';
import {
  Calculator,
  DatabaseBackup,
  LayoutDashboard,
  Moon,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  Sun,
  Users,
} from 'lucide-react';
import {
  ExpenseRecord,
  LedgerData,
  SalaryPayment,
  SaleRecord,
  SCHEMA_LIMITS,
  TabId,
  ThemeMode,
  WorkerRecord,
} from './types/ledger';
import {
  createDemoLedger,
  currentMonthStr,
  formatMoney,
  getAvailableMonths,
  monthLabel,
  normalizeLedger,
} from './lib/ledgerMath';
import {
  auth,
  createCloudPay,
  deleteCloudRecord,
  ensureCloudLedgerDoc,
  loadCloudLedger,
  replaceCloudLedger,
  signInWithGoogle,
  signOutAccount,
  testConnection,
  upsertCloudExpense,
  upsertCloudSale,
  upsertCloudWorker,
} from './lib/firebase';
import { ErrorBoundary } from './components/ErrorBoundary';
import { OverviewTab } from './components/OverviewTab';
import { SalesTab } from './components/SalesTab';
import { WorkersTab } from './components/WorkersTab';
import { ExpensesTab } from './components/ExpensesTab';
import { CalculatorTab } from './components/CalculatorTab';
import { AiMathTab } from './components/AiMathTab';
import { BackupTab } from './components/BackupTab';

const STORAGE_KEY = 'sales-desk-v1';
const THEME_KEY = 'sales-desk-theme';

const NAV_ITEMS: Array<{ id: TabId; label: string; icon: typeof LayoutDashboard }> = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'sales', label: 'Sales', icon: ShoppingBag },
  { id: 'workers', label: 'Workers', icon: Users },
  { id: 'expenses', label: 'Expenses', icon: ReceiptText },
  { id: 'calc', label: 'Calculator', icon: Calculator },
  { id: 'ai', label: 'AI Math', icon: Sparkles },
  { id: 'backup', label: 'Backup', icon: DatabaseBackup },
];

function loadInitialLedger(): LedgerData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return normalizeLedger(JSON.parse(raw));
    }
  } catch {
    // fall back to demo
  }
  return createDemoLedger();
}

function loadInitialTheme(): ThemeMode {
  try {
    const saved = localStorage.getItem(THEME_KEY);
    if (saved === 'light' || saved === 'dark' || saved === 'system') {
      return saved;
    }
  } catch {
    // ignore
  }
  return 'system';
}

interface ToastState {
  text: string;
  undo?: () => void;
}

function SalesDeskApp() {
  const [data, setData] = useState<LedgerData>(loadInitialLedger);
  const [period, setPeriod] = useState<string>(currentMonthStr);
  const [activeTab, setActiveTab] = useState<TabId>('overview');
  const [curDraft, setCurDraft] = useState<string>(() => loadInitialLedger().cur);
  const [theme, setTheme] = useState<ThemeMode>(loadInitialTheme);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncText, setSyncText] = useState('Saved in this browser');
  const [toast, setToast] = useState<ToastState | null>(null);

  const toastTimerRef = useRef<number | null>(null);
  const dataRef = useRef(data);
  dataRef.current = data;

  // Apply light/dark theme to <html>
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    function apply() {
      const dark = theme === 'dark' || (theme === 'system' && media.matches);
      root.classList.toggle('dark', dark);
    }

    apply();
    try {
      localStorage.setItem(THEME_KEY, theme);
    } catch {
      // ignore
    }

    media.addEventListener('change', apply);
    return () => media.removeEventListener('change', apply);
  }, [theme]);

  // Persist locally on every ledger change
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage quota errors
    }
  }, [data]);

  // Sync currency input draft when data.cur changes externally (e.g. cloud load/restore)
  useEffect(() => {
    setCurDraft(data.cur);
  }, [data.cur]);

  // Test Firestore connectivity once on startup & listen for auth changes
  useEffect(() => {
    testConnection();
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setSyncText('Saved in this browser');
        return;
      }

      setSyncText('Syncing...');
      try {
        const cloud = await loadCloudLedger(nextUser.uid);
        if (cloud) {
          setData(cloud);
          setSyncText('Synced to cloud');
        } else {
          // Seed new cloud ledger with current local records
          await replaceCloudLedger(nextUser.uid, dataRef.current);
          setSyncText('Synced to cloud');
        }
      } catch {
        setSyncText('Saved in this browser');
      }
    });
    return unsub;
  }, []);

  function showToast(text: string, undo?: () => void) {
    setToast({ text, undo });
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 6000);
  }

  function runCloudSync(task: (uid: string) => Promise<void>) {
    if (!user) {
      setSyncText('Saved in this browser');
      return;
    }
    setSyncText('Saving...');
    task(user.uid)
      .then(() => setSyncText('Synced to cloud'))
      .catch(() => setSyncText('Saved in this browser'));
  }

  function handleCurrencyCommit() {
    const nextCur = curDraft.trim().slice(0, SCHEMA_LIMITS.MAX_CURRENCY_LEN) || '₹';
    setCurDraft(nextCur);
    if (nextCur === data.cur) return;
    const nextDemo = data.demo;
    setData((prev) => ({ ...prev, cur: nextCur }));
    runCloudSync((uid) => ensureCloudLedgerDoc(uid, nextCur, nextDemo));
  }

  function handleClearDemo() {
    const fresh: LedgerData = {
      v: 1,
      demo: false,
      cur: data.cur,
      sales: [],
      expenses: [],
      workers: [],
      pays: [],
    };
    setData(fresh);
    runCloudSync((uid) => replaceCloudLedger(uid, fresh));
  }

  function handleSaveSale(sale: SaleRecord, isEdit: boolean) {
    setData((prev) => ({
      ...prev,
      sales: isEdit
        ? prev.sales.map((s) => (s.id === sale.id ? sale : s))
        : [...prev.sales, sale],
    }));
    runCloudSync((uid) => upsertCloudSale(uid, sale, isEdit));
  }

  function handleDeleteSale(id: string) {
    const idx = data.sales.findIndex((s) => s.id === id);
    if (idx < 0) return;
    const removed = data.sales[idx];
    setData((prev) => ({
      ...prev,
      sales: prev.sales.filter((s) => s.id !== id),
    }));
    runCloudSync((uid) => deleteCloudRecord(uid, 'sales', id));

    showToast('Deleted', () => {
      setData((prev) => {
        const nextSales = prev.sales.slice();
        nextSales.splice(Math.min(idx, nextSales.length), 0, removed);
        return { ...prev, sales: nextSales };
      });
      runCloudSync((uid) => upsertCloudSale(uid, removed, false));
    });
  }

  function handleSaveWorker(worker: WorkerRecord, isEdit: boolean) {
    setData((prev) => ({
      ...prev,
      workers: isEdit
        ? prev.workers.map((w) => (w.id === worker.id ? worker : w))
        : [...prev.workers, worker],
    }));
    runCloudSync((uid) => upsertCloudWorker(uid, worker, isEdit));
  }

  function handleDeleteWorker(id: string) {
    const idx = data.workers.findIndex((w) => w.id === id);
    if (idx < 0) return;
    const removed = data.workers[idx];
    setData((prev) => ({
      ...prev,
      workers: prev.workers.filter((w) => w.id !== id),
    }));
    runCloudSync((uid) => deleteCloudRecord(uid, 'workers', id));

    showToast('Deleted', () => {
      setData((prev) => {
        const nextWorkers = prev.workers.slice();
        nextWorkers.splice(Math.min(idx, nextWorkers.length), 0, removed);
        return { ...prev, workers: nextWorkers };
      });
      runCloudSync((uid) => upsertCloudWorker(uid, removed, false));
    });
  }

  function handleAddPayment(payment: SalaryPayment) {
    setData((prev) => ({
      ...prev,
      pays: [...prev.pays, payment],
    }));
    runCloudSync((uid) => createCloudPay(uid, payment));
    showToast(`Payment of ${formatMoney(payment.amount, data.cur)} recorded`);
  }

  function handleDeletePayment(id: string) {
    const idx = data.pays.findIndex((p) => p.id === id);
    if (idx < 0) return;
    const removed = data.pays[idx];
    setData((prev) => ({
      ...prev,
      pays: prev.pays.filter((p) => p.id !== id),
    }));
    runCloudSync((uid) => deleteCloudRecord(uid, 'pays', id));

    showToast('Deleted', () => {
      setData((prev) => {
        const nextPays = prev.pays.slice();
        nextPays.splice(Math.min(idx, nextPays.length), 0, removed);
        return { ...prev, pays: nextPays };
      });
      runCloudSync((uid) => createCloudPay(uid, removed));
    });
  }

  function handleSaveExpense(expense: ExpenseRecord, isEdit: boolean) {
    setData((prev) => ({
      ...prev,
      expenses: isEdit
        ? prev.expenses.map((e) => (e.id === expense.id ? expense : e))
        : [...prev.expenses, expense],
    }));
    runCloudSync((uid) => upsertCloudExpense(uid, expense, isEdit));
  }

  function handleDeleteExpense(id: string) {
    const idx = data.expenses.findIndex((e) => e.id === id);
    if (idx < 0) return;
    const removed = data.expenses[idx];
    setData((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((e) => e.id !== id),
    }));
    runCloudSync((uid) => deleteCloudRecord(uid, 'expenses', id));

    showToast('Deleted', () => {
      setData((prev) => {
        const nextExpenses = prev.expenses.slice();
        nextExpenses.splice(Math.min(idx, nextExpenses.length), 0, removed);
        return { ...prev, expenses: nextExpenses };
      });
      runCloudSync((uid) => upsertCloudExpense(uid, removed, false));
    });
  }

  function handleRestoreLedger(next: LedgerData) {
    setData(next);
    runCloudSync((uid) => replaceCloudLedger(uid, next));
  }

  async function handleSignIn() {
    try {
      await signInWithGoogle();
    } catch {
      showToast('Google sign-in was cancelled or blocked.');
    }
  }

  async function handleSignOut() {
    try {
      await signOutAccount();
      showToast('Signed out. Local copy kept in this browser.');
    } catch {
      showToast('Could not sign out.');
    }
  }

  function toggleTheme() {
    const isCurrentlyDark = document.documentElement.classList.contains('dark');
    setTheme(isCurrentlyDark ? 'light' : 'dark');
  }

  const availableMonths = useMemo(
    () => getAvailableMonths(data, period),
    [data, period]
  );

  const activeNav = NAV_ITEMS.find((n) => n.id === activeTab) ?? NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#f4f6f8] dark:bg-[#0b1117] text-[#0f172a] dark:text-[#e8eef3] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 shrink-0 bg-white dark:bg-[#131c25] border-r border-slate-200 dark:border-slate-800">
        <div className="h-14 px-5 flex items-center border-b border-slate-200 dark:border-slate-800">
          <span className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap">
            Sales Desk
          </span>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1" aria-label="Sections">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveTab(item.id)}
                aria-current={selected ? 'page' : undefined}
                className={`w-full flex items-center gap-3 px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  selected
                    ? 'bg-[#dff0f1] dark:bg-[#14343a] text-[#0a6c74] dark:text-[#55c3cb]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          <button
            type="button"
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800/60 transition-colors cursor-pointer"
          >
            <span>Appearance</span>
            <span className="inline-flex items-center gap-1.5 text-xs">
              <Sun className="w-3.5 h-3.5 dark:hidden" aria-hidden="true" />
              <Moon className="w-3.5 h-3.5 hidden dark:inline" aria-hidden="true" />
              <span className="dark:hidden">Light</span>
              <span className="hidden dark:inline">Dark</span>
            </span>
          </button>
          <div className="px-3 text-xs text-slate-500 dark:text-slate-400 truncate">
            {syncText}
          </div>
        </div>
      </aside>

      {/* Main Column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: 1-row, 3 zones */}
        <header className="h-14 px-4 sm:px-6 bg-white dark:bg-[#131c25] border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2 min-w-0">
            <span className="lg:hidden font-display text-base font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0">
              Sales Desk
            </span>
            <span className="hidden lg:inline text-sm text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Sales Desk / <span className="text-slate-900 dark:text-slate-100 font-medium">{activeNav.label}</span>
            </span>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle light or dark theme"
              className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              <Sun className="w-4 h-4 dark:hidden" aria-hidden="true" />
              <Moon className="w-4 h-4 hidden dark:inline" aria-hidden="true" />
            </button>

            {authReady && (
              user ? (
                <button
                  type="button"
                  onClick={handleSignOut}
                  className="px-3.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs sm:text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign out
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleSignIn}
                  className="px-3.5 py-1.5 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-xs sm:text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign in
                </button>
              )
            )}
          </div>
        </header>

        {/* Mobile Tab Strip */}
        <nav
          className="lg:hidden flex gap-1 overflow-x-auto px-4 bg-white dark:bg-[#131c25] border-b border-slate-200 dark:border-slate-800"
          role="tablist"
          aria-label="Sections"
        >
          {NAV_ITEMS.map((item) => {
            const selected = activeTab === item.id;
            return (
              <button
                key={item.id}
                role="tab"
                type="button"
                aria-selected={selected}
                onClick={() => setActiveTab(item.id)}
                className={`px-3 py-2.5 text-sm font-medium border-b-2 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selected
                    ? 'border-[#0a6c74] dark:border-[#55c3cb] text-slate-900 dark:text-slate-100'
                    : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Workspace Container */}
        <main className="flex-1 w-full max-w-[1160px] mx-auto px-4 sm:px-6 py-5 space-y-5">
          {/* Workspace Toolbar: Period + Currency + Status */}
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <h1 className="font-display text-xl sm:text-2xl font-semibold text-slate-900 dark:text-slate-100">
                {activeNav.label}
              </h1>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Sales, worker pay, and what is left over · {syncText}
              </p>
            </div>

            <div className="flex flex-wrap items-end gap-3">
              <div className="flex flex-col gap-1">
                <label
                  htmlFor="periodSelect"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Period
                </label>
                <select
                  id="periodSelect"
                  value={period}
                  onChange={(e) => setPeriod(e.target.value)}
                  className="min-w-[156px] px-3 py-1.5 text-sm bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
                >
                  <option value="all">All time</option>
                  {availableMonths.map((m) => (
                    <option key={m} value={m}>
                      {monthLabel(m)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="flex flex-col gap-1">
                <label
                  htmlFor="curInput"
                  className="text-xs font-medium text-slate-500 dark:text-slate-400"
                >
                  Currency
                </label>
                <input
                  id="curInput"
                  type="text"
                  maxLength={SCHEMA_LIMITS.MAX_CURRENCY_LEN}
                  autoComplete="off"
                  value={curDraft}
                  onChange={(e) => setCurDraft(e.target.value)}
                  onBlur={handleCurrencyCommit}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.currentTarget.blur();
                    }
                  }}
                  aria-label="Currency symbol"
                  className="w-16 px-2 py-1.5 text-sm text-center bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
                />
              </div>
            </div>
          </div>

          {/* Demo Data Banner */}
          {data.demo && (
            <div className="flex flex-wrap items-center justify-between gap-3 bg-[#fbf0d6] dark:bg-[#3a2f12] text-[#7a5200] dark:text-[#f0c566] border border-[#e9d298] dark:border-[#5e4c1d] rounded-xl px-4 py-3 text-sm">
              <span>You are looking at example data so you can see how it works.</span>
              <button
                type="button"
                onClick={handleClearDemo}
                className="px-3 py-1 rounded-lg border border-current text-xs font-semibold hover:bg-black/5 dark:hover:bg-white/5 transition whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear examples and start fresh
              </button>
            </div>
          )}

          {/* Active Section */}
          {activeTab === 'overview' && (
            <OverviewTab
              data={data}
              period={period}
              onSelectPeriod={setPeriod}
              onNavigate={setActiveTab}
            />
          )}

          {activeTab === 'sales' && (
            <SalesTab
              sales={data.sales}
              cur={data.cur}
              period={period}
              onSaveSale={handleSaveSale}
              onDeleteSale={handleDeleteSale}
            />
          )}

          {activeTab === 'workers' && (
            <WorkersTab
              workers={data.workers}
              pays={data.pays}
              cur={data.cur}
              onSaveWorker={handleSaveWorker}
              onDeleteWorker={handleDeleteWorker}
              onAddPayment={handleAddPayment}
              onDeletePayment={handleDeletePayment}
            />
          )}

          {activeTab === 'expenses' && (
            <ExpensesTab
              expenses={data.expenses}
              cur={data.cur}
              period={period}
              onSaveExpense={handleSaveExpense}
              onDeleteExpense={handleDeleteExpense}
            />
          )}

          {activeTab === 'calc' && <CalculatorTab cur={data.cur} />}

          {activeTab === 'ai' && <AiMathTab data={data} period={period} />}

          {activeTab === 'backup' && (
            <BackupTab
              data={data}
              isSignedIn={Boolean(user)}
              userEmail={user?.email ?? null}
              onSignIn={handleSignIn}
              onSignOut={handleSignOut}
              onRestoreLedger={handleRestoreLedger}
            />
          )}
        </main>
      </div>

      {/* Undo Toast */}
      {toast && (
        <div
          role="status"
          className="fixed left-1/2 -translate-x-1/2 bottom-5 z-30 bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 px-4 py-2.5 rounded-xl flex items-center gap-4 text-sm shadow-lg max-w-[calc(100vw-2rem)]"
        >
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="font-semibold underline cursor-pointer"
            >
              Undo
            </button>
          )}
        </div>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <SalesDeskApp />
    </ErrorBoundary>
  );
}
