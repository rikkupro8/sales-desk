import { useRef, useState } from 'react';
import { LedgerData } from '../types/ledger';
import { computeTotals, monthLabel, round2 } from '../lib/ledgerMath';

interface AiMathTabProps {
  data: LedgerData;
  period: string;
}

const EXAMPLE_PROBLEMS = [
  'I buy at 480 and want a 25% margin. What price do I charge?',
  'Three partners share profit 50%, 30% and 20%. How much does each get from a profit of 84,500?',
  'Fixed costs are 32,000 a month. Each item earns 140 profit. How many must I sell to break even?',
  'What is 18% GST on 12,450, and what is the total?',
];

export function AiMathTab({ data, period }: AiMathTabProps) {
  const [problem, setProblem] = useState('');
  const [includeContext, setIncludeContext] = useState(false);
  const [output, setOutput] = useState('');
  const [isLoading, setIsLoading] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  function buildBusinessContext(): string {
    const totals = computeTotals(data, period);
    const fullPayroll = data.workers.reduce((sum, w) => sum + w.salary, 0);
    const periodLabel = period === 'all' ? 'all time' : monthLabel(period);
    const workerSummary =
      data.workers.map((w) => `${w.name} ${w.salary}`).join(', ') || 'none';

    return `My shop's numbers for ${periodLabel} (currency ${data.cur}): sales ${round2(
      totals.rev
    )}, cost of goods ${round2(totals.cogs)}, gross profit ${round2(
      totals.gross
    )}, expenses ${round2(totals.exp)}, salaries paid ${round2(
      totals.wages
    )}, net result ${round2(
      totals.net
    )}. Monthly payroll if everyone is paid in full: ${round2(
      fullPayroll
    )}. Workers: ${workerSummary}.`;
  }

  async function handleSolve() {
    const trimmed = problem.trim();
    if (!trimmed) {
      setOutput('Type a problem first.');
      return;
    }

    abortRef.current?.abort();
    const controller = new AbortController();
    abortRef.current = controller;

    setIsLoading(true);
    setOutput('Thinking...');

    try {
      const response = await fetch('/api/math', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          problem: trimmed,
          context: includeContext ? buildBusinessContext() : '',
        }),
        signal: controller.signal,
      });

      if (!response.ok) {
        const errData = (await response.json().catch(() => ({}))) as {
          error?: string;
        };
        setOutput(
          errData.error || 'Could not get an answer right now. Try again in a moment.'
        );
        return;
      }

      const reader = response.body?.getReader();
      if (!reader) {
        setOutput('No answer came back.');
        return;
      }

      const decoder = new TextDecoder();
      let buffer = '';
      let accumulated = '';

      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const lines = buffer.split('\n');
        buffer = lines.pop() ?? '';

        for (const line of lines) {
          if (!line.startsWith('data: ')) continue;
          const rawJson = line.slice(6).trim();
          if (!rawJson) continue;
          try {
            const payload = JSON.parse(rawJson) as {
              delta?: string;
              error?: string;
              done?: boolean;
            };
            if (payload.error) {
              setOutput(payload.error);
              return;
            }
            if (payload.delta) {
              accumulated += payload.delta;
              setOutput(accumulated);
            }
          } catch {
            // ignore incomplete frame
          }
        }
      }

      if (!accumulated.trim()) {
        setOutput('No answer came back.');
      }
    } catch (err: unknown) {
      if (err instanceof Error && err.name === 'AbortError') {
        setOutput((prev) => (prev === 'Thinking...' || !prev ? 'Stopped.' : prev));
      } else {
        setOutput('Could not reach the server. Check your connection and try again.');
      }
    } finally {
      setIsLoading(false);
      abortRef.current = null;
    }
  }

  function handleStop() {
    abortRef.current?.abort();
  }

  return (
    <section className="bg-white dark:bg-[#131c25] border border-slate-200 dark:border-slate-800 rounded-xl p-5 max-w-3xl">
      <h2 className="text-base font-semibold text-slate-900 dark:text-slate-100">
        Ask the AI a maths problem
      </h2>
      <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
        Type any problem, from simple percentages to splitting profit or working out break-even. It shows the steps and the answer.
      </p>

      <div className="mt-4 flex flex-wrap gap-2">
        {EXAMPLE_PROBLEMS.map((ex) => (
          <button
            key={ex}
            type="button"
            onClick={() => {
              setProblem(ex);
              textareaRef.current?.focus();
            }}
            className="text-left text-xs font-medium px-3 py-1.5 rounded-lg bg-[#dff0f1] dark:bg-[#14343a] text-[#0a6c74] dark:text-[#55c3cb] hover:brightness-95 transition cursor-pointer"
          >
            {ex.length > 52 ? `${ex.slice(0, 50)}…` : ex}
          </button>
        ))}
      </div>

      <div className="mt-4">
        <label
          htmlFor="aiIn"
          className="block text-xs font-medium text-slate-500 dark:text-slate-400 mb-1.5"
        >
          Your problem
        </label>
        <textarea
          ref={textareaRef}
          id="aiIn"
          rows={4}
          value={problem}
          onChange={(e) => setProblem(e.target.value)}
          placeholder="e.g. I buy at 480 and want a 25% margin. What price do I charge?"
          className="w-full px-3.5 py-2.5 text-sm bg-white dark:bg-[#0d141b] border border-slate-200 dark:border-slate-700 rounded-lg focus-visible:outline-2 focus-visible:outline-[#0a6c74]"
        />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleSolve}
          disabled={isLoading}
          className="px-4 py-2 rounded-lg bg-[#0a6c74] dark:bg-[#55c3cb] text-white dark:text-[#05242a] text-sm font-medium hover:brightness-110 disabled:opacity-55 transition whitespace-nowrap shrink-0 cursor-pointer"
        >
          {isLoading ? 'Solving...' : 'Solve'}
        </button>

        {isLoading && (
          <button
            type="button"
            onClick={handleStop}
            className="px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition whitespace-nowrap shrink-0 cursor-pointer"
          >
            Stop
          </button>
        )}

        <label className="inline-flex items-center gap-2 text-sm text-slate-700 dark:text-slate-300 cursor-pointer">
          <input
            type="checkbox"
            checked={includeContext}
            onChange={(e) => setIncludeContext(e.target.checked)}
            className="rounded border-slate-300 dark:border-slate-600 accent-[#0a6c74]"
          />
          <span>Use my numbers for the selected period</span>
        </label>
      </div>

      {output && (
        <div
          aria-live="polite"
          className="mt-4 p-4 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-[#0d141b] text-sm text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words font-sans leading-relaxed"
        >
          {output}
        </div>
      )}
    </section>
  );
}
