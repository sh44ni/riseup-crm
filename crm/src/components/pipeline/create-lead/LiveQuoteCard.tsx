import React from 'react';
import { Calculator } from 'lucide-react';
import type { LiveQuoteResult } from './quoteMath';

interface LiveQuoteCardProps {
  quote: LiveQuoteResult;
  dealValue?: number | null;
}

export function LiveQuoteCard({ quote, dealValue }: LiveQuoteCardProps) {
  const effectiveValue = dealValue && dealValue > 0 ? dealValue : quote.midpoint;
  const effectiveMonthly =
    dealValue && dealValue > 0
      ? Math.round(dealValue / (quote.term || 60))
      : quote.monthly;

  return (
    <div className="p-3 rounded-2xl modal-inner-tile bg-gradient-to-r from-sky-500/10 via-sky-500/5 to-transparent dark:from-sky-950/40 dark:via-sky-950/20 dark:to-transparent border border-sky-200/90 dark:border-sky-500/30 flex items-center justify-between gap-3">
      <div className="space-y-0.5">
        <div className="flex items-center gap-1.5">
          <Calculator size={13} className="text-brand-600 dark:text-sky-400" />
          <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
            Deal Valuation
          </span>
        </div>
        <div className="flex items-baseline gap-2">
          {effectiveValue != null && effectiveValue > 0 ? (
            <>
              <span className="text-lg font-black text-brand-600 dark:text-sky-400">
                ${effectiveValue.toLocaleString()}
              </span>
              {!(dealValue && dealValue > 0) && quote.low != null && quote.high != null && (
                <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                  (${quote.low?.toLocaleString()} – ${quote.high?.toLocaleString()})
                </span>
              )}
            </>
          ) : (
            <span className="text-sm text-slate-400 dark:text-slate-500 font-medium italic">
              Add deal value to set lead valuation
            </span>
          )}
        </div>
      </div>
      <div className="text-right shrink-0">
        {effectiveMonthly != null && effectiveMonthly > 0 ? (
          <>
            <span className="text-[10px] font-bold text-sky-800 dark:text-sky-300 bg-sky-100/90 dark:bg-sky-500/20 px-2 py-0.5 rounded-lg border border-sky-200/80 dark:border-sky-500/40">
              ~${effectiveMonthly}/mo
            </span>
            <span className="block text-[9.5px] text-slate-400 mt-0.5">
              {quote.term}-mo term
            </span>
          </>
        ) : (
          <span className="text-[10px] text-slate-400">Valuation Optional</span>
        )}
      </div>
    </div>
  );
}
