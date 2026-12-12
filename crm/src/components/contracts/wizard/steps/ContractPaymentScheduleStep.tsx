import React from 'react';
import { ContractStudioData, ContractPaymentRow } from '@/types/contractStudioTypes';
import { autoSplitPayments } from '@/shared/lib/money';
import { CreditCard, Plus, Trash2, CheckCircle2, AlertTriangle, RefreshCw, FileText, Info } from 'lucide-react';

interface StepProps {
  data: ContractStudioData;
  onDataChange: (updates: Partial<ContractStudioData>) => void;
}

export function ContractPaymentScheduleStep({ data, onDataChange }: StepProps) {
  const paymentRows = data.paymentSchedule || [];
  const totalAllocated = paymentRows.reduce((acc, row) => acc + (Number(row.amount) || 0), 0);
  const contractTotal = Number(data.contractPrice) || 0;
  const isBalanced = totalAllocated === contractTotal;
  const difference = contractTotal - totalAllocated;

  const handleRowAmountChange = (index: number, valStr: string) => {
    const raw = parseFloat(valStr.replace(/[^0-9.]/g, '')) || 0;
    const updated = [...paymentRows];
    updated[index] = { ...updated[index], amount: raw };
    onDataChange({ paymentSchedule: updated });
  };

  const handleRowDescChange = (index: number, desc: string) => {
    const updated = [...paymentRows];
    updated[index] = { ...updated[index], description: desc };
    onDataChange({ paymentSchedule: updated });
  };

  const handleAddMilestone = () => {
    const newRow: ContractPaymentRow = {
      id: String(paymentRows.length + 1),
      number: `${paymentRows.length + 1}.`,
      description: 'Additional Milestone Phase',
      amount: 0,
    };
    onDataChange({ paymentSchedule: [...paymentRows, newRow] });
  };

  const handleRemoveMilestone = (index: number) => {
    const filtered = paymentRows.filter((_, i) => i !== index).map((row, i) => ({
      ...row,
      number: `${i + 1}.`,
    }));
    onDataChange({ paymentSchedule: filtered });
  };

  const handleAutoSplit = () => {
    const splitRows = autoSplitPayments(contractTotal);
    const dp = splitRows.length > 0 ? Number(splitRows[0].amount) || 0 : 0;

    onDataChange({
      downpayment: dp,
      paymentSchedule: splitRows.map((r, i) => ({
        id: String(i + 1),
        number: `${r.number}.`,
        description: r.description,
        amount: Number(r.amount) || 0,
      })),
    });
  };

  return (
    <div className="space-y-6">
      {/* Header & Balance indicator */}
      <div className="flex items-center justify-between border-b border-slate-200/70 dark:border-white/10 pb-2">
        <div>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
            <CreditCard size={16} className="text-brand-600 dark:text-sky-400" /> Progress Payment Milestones
          </h3>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Total milestone payments must sum exactly to the contract total.
          </p>
        </div>

        <div className="flex items-center gap-2">
          {isBalanced ? (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60">
              <CheckCircle2 size={12} className="text-emerald-600 dark:text-emerald-400" />
              Balanced (${contractTotal.toLocaleString()})
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60">
              <AlertTriangle size={12} className="text-amber-600 dark:text-amber-400" />
              Diff: ${Math.abs(difference).toLocaleString()} {difference > 0 ? 'Remaining' : 'Over'}
            </span>
          )}

          <button
            type="button"
            onClick={handleAutoSplit}
            className="px-2.5 py-1 rounded-lg text-xs font-bold text-brand-600 dark:text-sky-400 hover:bg-sky-50 dark:hover:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 transition-colors flex items-center gap-1 cursor-pointer"
            title="Auto-distribute milestones evenly"
          >
            <RefreshCw size={11} /> Auto-Split
          </button>
        </div>
      </div>

      {/* Payment Milestones Table */}
      <div className="space-y-2.5">
        {paymentRows.map((row, idx) => (
          <div
            key={row.id || idx}
            className="p-3 modal-inner-tile rounded-xl flex items-center gap-3"
          >
            <div className="w-6 h-6 rounded-full bg-slate-900 dark:bg-sky-500 text-white flex items-center justify-center text-xs font-bold shrink-0">
              {idx + 1}
            </div>

            <div className="flex-1 min-w-0">
              <input
                type="text"
                value={row.description}
                onChange={(e) => handleRowDescChange(idx, e.target.value)}
                className="w-full text-xs font-medium text-slate-700 dark:text-slate-200 bg-transparent border-0 border-b border-transparent hover:border-slate-300 dark:hover:border-white/20 focus:border-brand-600 dark:focus:border-sky-400 focus:outline-none py-1 transition-colors"
                placeholder="Milestone description..."
              />
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">$</span>
              <input
                type="text"
                value={row.amount ? Number(row.amount).toLocaleString() : ''}
                onChange={(e) => handleRowAmountChange(idx, e.target.value)}
                className="w-24 text-xs font-bold text-slate-900 dark:text-slate-100 recessed-glass-input rounded-lg px-2 py-1 text-right focus:outline-none focus:border-brand-600 dark:focus:border-sky-400"
                placeholder="0"
              />
            </div>

            {paymentRows.length > 1 && (
              <button
                type="button"
                onClick={() => handleRemoveMilestone(idx)}
                className="text-slate-400 hover:text-red-500 p-1 transition-colors cursor-pointer"
                title="Remove milestone"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        ))}

        <div className="flex justify-end pt-1">
          <button
            type="button"
            onClick={handleAddMilestone}
            className="px-3 py-1.5 modal-inner-tile hover:bg-slate-200/70 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer"
          >
            <Plus size={13} /> Add Milestone Phase
          </button>
        </div>
      </div>

      {/* Note about Client Initial */}
      <div className="flex items-start gap-2 p-3 bg-sky-50/80 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800/60 rounded-xl text-xs text-sky-800 dark:text-sky-200">
        <Info size={15} className="text-sky-600 dark:text-sky-400 mt-0.5 shrink-0" />
        <span>
          <b>Client Initials:</b> The milestone initial box on Page 3 stays empty in the draft and will be filled automatically when the client initials via the client signing portal.
        </span>
      </div>

      {/* Payment Terms & Refund Policy Text */}
      <div className="space-y-4 border-t border-slate-200/70 dark:border-white/10 pt-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
          <FileText size={15} className="text-brand-600 dark:text-sky-400" /> Payment Terms &amp; Refund Policy Clauses
        </h3>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            Payment Terms, Invoicing Provisions &amp; Liens Release
          </label>
          <textarea
            rows={3}
            value={data.paymentTermsText}
            onChange={(e) => onDataChange({ paymentTermsText: e.target.value })}
            className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
          />
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
            Refund Policy: 1.6.2(a) No Refunds Clause
          </label>
          <textarea
            rows={2}
            value={data.refundPolicyText}
            onChange={(e) => onDataChange({ refundPolicyText: e.target.value })}
            className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
          />
        </div>
      </div>
    </div>
  );
}


