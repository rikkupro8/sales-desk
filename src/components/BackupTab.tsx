import React, { useState } from 'react';
import { LedgerData } from '../types/ledger';
import { localDateStr, normalizeLedger } from '../lib/ledgerMath';

interface BackupTabProps {
  data: LedgerData;
  isSignedIn: boolean;
  userEmail: string | null;
  onSignIn: () => void;
  onSignOut: () => void;
  onRestoreLedger: (next: LedgerData) => void;
}

export function BackupTab({
  data,
  isSignedIn,
  userEmail,
  onSignIn,
  onSignOut,
  onRestoreLedger,
}: BackupTabProps) {
  const [backupText, setBackupText] = useState('');
  const [pendingRestore, setPendingRestore] = useState(false);
  const [message, setMessage] = useState('');
  const [isError, setIsError] = useState(false);

  function setStatus(text: string, err = false) {
    setMessage(text);
    setIsError(err);
  }

  async function handleCopyBackup() {
    const json = JSON.stringify(data, null, 2);
    setBackupText(json);
    setPendingRestore(false);
    try {
      await navigator.clipboard.writeText(json);
      setStatus('Backup copied. Paste it somewhere safe, such as a note to yourself.');
    } catch {
      setStatus('Select the text in the box and copy it by hand.');
    }
  }

  function handleDownloadFile() {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sales-desk-backup-${localDateStr()}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
    setStatus('Backup file saved to your downloads.');
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setBackupText(String(reader.result ?? ''));
      setPendingRestore(false);
      setStatus('File loaded. Press Restore to use it.');
    };
    reader.onerror = () => {
      setStatus('Could not read that file.', true);
    };
    reader.readAsText(file);
    e.target.value = '';
  }

  function handleRestoreClick() {
    let parsed: unknown;
    try {
      parsed = JSON.parse(backupText);
    } catch {
      setStatus(
        'That text is not a valid backup. Paste the whole backup, from the first { to the last }.',
        true
      );
      return;
    }

    const d = parsed as Record<string, unknown>;
    if (
      !d ||
      !Array.isArray(d.sales) ||
      !Array.isArray(d.expenses) ||
      !Array.isArray(d.workers)
    ) {
      setStatus('That text is not a Sales Desk backup.', true);
      return;
    }

    if (!pendingRestore) {
      setPendingRestore(true);
      setStatus(
        `This replaces everything on this page with ${d.sales.length} sales, ${d.expenses.length} expenses and ${d.workers.length} workers.`
      );
      return;
    }

    const normalized = normalizeLedger(d);
    setPendingRestore(false);
    onRestoreLedger(normalized);
    setStatus('Restored.');
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Cloud sync
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          {isSignedIn
            ? `Signed in as ${userEmail ?? 'your Google account'}. Your sales, workers, payments, and expenses sync automatically across devices.`
            : 'Sign in with Google to save your shop ledger in the cloud and access it from any device.'}
        </p>
        <div className="mt-3">
          {isSignedIn ? (
            <button
              type="button"
              onClick={onSignOut}
              className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            >
              Sign out
            </button>
          ) : (
            <button
              type="button"
              onClick={onSignIn}
              className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition cursor-pointer"
            >
              Sign in with Google
            </button>
          )}
        </div>
      </section>

      <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5">
        <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
          Backup and restore
        </h2>
        <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
          Your records are also kept in this browser. Save a JSON backup now and then, or use one to move your records between devices.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopyBackup}
            className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Copy backup
          </button>
          <button
            type="button"
            onClick={handleDownloadFile}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Download file
          </button>
          <label
            htmlFor="bkFile"
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Load file
          </label>
          <input
            id="bkFile"
            type="file"
            accept=".json,application/json"
            onChange={handleFileChange}
            className="hidden"
          />
        </div>

        <div className="mt-4">
          <label
            htmlFor="bkText"
            className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
          >
            Backup text
          </label>
          <textarea
            id="bkText"
            rows={6}
            spellCheck={false}
            value={backupText}
            onChange={(e) => {
              setBackupText(e.target.value);
              setPendingRestore(false);
            }}
            placeholder="Press Copy backup to see your records here, or paste a backup to restore it."
            className="w-full px-3.5 py-2.5 text-xs font-num bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
          />
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRestoreClick}
            className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            {pendingRestore ? 'Press again to replace my records' : 'Restore from this text'}
          </button>
        </div>

        {message && (
          <p
            aria-live="polite"
            className={`mt-3 text-sm ${
              isError
                ? 'text-[#b8342a] dark:text-[#ff8277]'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {message}
          </p>
        )}
      </section>
    </div>
  );
}
