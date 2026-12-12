import { OUTCOMES, STATUSES } from './labels';
import type { ChatOutcome, ChatStatus } from './types';

export function OutcomeBadge({ outcome }: { outcome: ChatOutcome }) {
  return (
    <span
      className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-bold ${OUTCOMES[outcome].className}`}
    >
      {OUTCOMES[outcome].label}
    </span>
  );
}
export function StatusBadge({ status }: { status: ChatStatus }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[10px] font-bold ${status === 'active' ? 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800' : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700'}`}
    >
      {status === 'active' && <span className="h-1.5 w-1.5 rounded-full bg-sky-500" />}
      {STATUSES[status]}
    </span>
  );
}
