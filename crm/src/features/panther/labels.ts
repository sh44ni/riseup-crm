import type { ChatOutcome, ChatStatus } from './types';

export const OUTCOMES: Record<ChatOutcome, { label: string; className: string }> = {
  screening_pending: { label: 'Screening pending', className: 'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60' },
  spam_filtered: { label: 'AI filtered to Spam', className: 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-800/60' },
  new_lead: {
    label: 'New lead created',
    className:
      'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800/60',
  },
  existing_lead: {
    label: 'Existing lead linked',
    className:
      'bg-sky-50 text-sky-800 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/60',
  },
  pending: {
    label: 'Not captured yet',
    className:
      'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  no_lead: {
    label: 'No lead captured',
    className:
      'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
  },
  capture_failed: {
    label: 'Capture failed',
    className:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-800/60',
  },
};
export const STATUSES: Record<ChatStatus, string> = {
  active: 'Active',
  ended: 'Ended',
  interrupted: 'Interrupted',
  blocked: 'Blocked',
};
export const panelClass =
  'light-glass-panel rounded-2xl border border-white/85 dark:border-white/10 shadow-sm backdrop-blur-2xl';
export const secondaryButtonClass =
  'inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-white/90 dark:bg-slate-800/80 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-200 hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-50';
export function formatChatTime(date: string, full = false) {
  return new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Los_Angeles',
    ...(full ? ({ month: 'short', day: 'numeric' } as const) : {}),
    hour: 'numeric',
    minute: '2-digit',
  }).format(new Date(date));
}
export function chatName(conversation: { id: string; lead: { name: string } | null }) {
  return conversation.lead?.name || `Visitor · ${conversation.id.slice(0, 6).toUpperCase()}`;
}
