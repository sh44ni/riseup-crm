export function LeadAiReviewBadge({ status, reason }: { status?: string | null; reason?: string | null }) {
  if (status !== 'needs_review') return null;
  return <span title={reason || 'AI screening could not confidently classify this inquiry.'} className="ml-1.5 inline-flex shrink-0 items-center rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-bold text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-300">Needs review</span>;
}
