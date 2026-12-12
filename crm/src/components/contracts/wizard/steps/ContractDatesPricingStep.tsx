import React from 'react';
import { ContractStudioData } from '@/types/contractStudioTypes';
import { autoSplitPayments } from '@/shared/lib/money';
import { Calendar, DollarSign, ShieldAlert, Clock } from 'lucide-react';

interface StepProps {
  data: ContractStudioData;
  onDataChange: (updates: Partial<ContractStudioData>) => void;
}

export function ContractDatesPricingStep({ data, onDataChange }: StepProps) {
  const handlePriceChange = (valStr: string) => {
    const raw = parseFloat(valStr.replace(/[^0-9.]/g, '')) || 0;
    const splitRows = autoSplitPayments(raw);
    const dp = splitRows.length > 0 ? Number(splitRows[0].amount) || 0 : 0;

    onDataChange({
      contractPrice: raw,
      downpayment: dp,
      paymentSchedule: splitRows.map((r, i) => ({
        id: String(i + 1),
        number: `${r.number}.`,
        description: r.description,
        amount: Number(r.amount) || 0,
      })),
    });
  };

  const handleDownpaymentChange = (valStr: string) => {
    const raw = parseFloat(valStr.replace(/[^0-9.]/g, '')) || 0;
    const maxAllowed = Math.min(1000, Math.round(data.contractPrice * 0.1));
    const capped = Math.min(raw, maxAllowed);
    onDataChange({ downpayment: capped });
  };

  return (
    <div className="space-y-6">
      {/* 1. California Statutory Milestones */}
      <div className="space-y-3">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-2">
          <Clock size={16} className="text-brand-600 dark:text-sky-400" /> Project Milestones &amp; Timetable
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">
              Approx. Start Date
            </label>
            <input
              type="text"
              value={data.approxStartDate}
              onChange={(e) => onDataChange({ approxStartDate: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
              placeholder="Within 2–3 weeks of permit"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">
              Substantial Commencement
            </label>
            <input
              type="text"
              value={data.substantialCommencementDate}
              onChange={(e) => onDataChange({ substantialCommencementDate: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
              placeholder="Within 3 days of delivery"
            />
          </div>

          <div>
            <label className="text-[11px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider block mb-1">
              Approx. Completion
            </label>
            <input
              type="text"
              value={data.approxCompletionDate}
              onChange={(e) => onDataChange({ approxCompletionDate: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-semibold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
              placeholder="5–7 days from commencement"
            />
          </div>
        </div>
      </div>

      {/* 2. Total Contract Price & CSLB Downpayment */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-2">
          <DollarSign size={16} className="text-brand-600 dark:text-sky-400" /> Contract Pricing &amp; Downpayment
        </h3>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              Total Contract Price
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
              <input
                type="text"
                value={data.contractPrice || ''}
                onChange={(e) => handlePriceChange(e.target.value)}
                placeholder="31000"
                className="w-full pl-8 pr-4 py-2.5 recessed-glass-input rounded-xl text-base font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              Initial Downpayment
            </label>
            <div className="relative">
              <span className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 font-bold">$</span>
              <input
                type="text"
                value={data.downpayment || ''}
                onChange={(e) => handleDownpaymentChange(e.target.value)}
                placeholder="1000"
                className="w-full pl-8 pr-4 py-2.5 recessed-glass-input rounded-xl text-base font-bold text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
              />
            </div>
          </div>
        </div>

        {/* California CSLB Downpayment Alert */}
        <div className="p-3.5 modal-inner-tile bg-sky-50/80 dark:bg-sky-950/40 border-sky-200/80 dark:border-sky-800/60 rounded-xl flex items-start gap-3">
          <ShieldAlert size={18} className="text-brand-600 dark:text-sky-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            <span className="font-bold text-slate-900 dark:text-slate-100 block mb-0.5">
              California CSLB Downpayment Statutory Cap:
            </span>
            Under California Business and Professions Code § 7159, the downpayment may not exceed{' '}
            <strong className="text-slate-800 dark:text-white font-bold">$1,000 or 10% of the contract price</strong>, whichever is less.
          </div>
        </div>

        {/* Finance Charge */}
        <div className="space-y-1.5 pt-1">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            Finance Charge (If Applicable)
          </label>
          <input
            type="text"
            value={data.financeCharge}
            onChange={(e) => onDataChange({ financeCharge: e.target.value })}
            placeholder="N/A"
            className="w-full px-4 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-800 dark:text-slate-100 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors"
          />
        </div>
      </div>
    </div>
  );
}


