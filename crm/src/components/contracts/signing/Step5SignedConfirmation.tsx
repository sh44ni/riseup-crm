import React from 'react';
import { CheckCircle2, Download } from 'lucide-react';
import { PublicContractData } from '@/types/contractStudioTypes';

export interface Step5SignedConfirmationProps {
  contract: PublicContractData;
  signedPdfUrl: string | null;
  signedAtDate: string | null;
  onDownloadPdf: (url: string | null) => void;
}

export function Step5SignedConfirmation({
  contract,
  signedPdfUrl,
  signedAtDate,
  onDownloadPdf,
}: Step5SignedConfirmationProps) {
  return (
    <div className="max-w-2xl mx-auto space-y-6 text-center py-6">
      <div className="light-glass-panel glossy-sheen border-2 border-emerald-200 dark:border-emerald-800/60 rounded-3xl p-8 sm:p-10 shadow-lg space-y-6">
        <div className="w-20 h-20 bg-emerald-100 dark:bg-emerald-950/70 text-emerald-600 dark:text-emerald-400 rounded-full flex items-center justify-center mx-auto shadow-inner border border-emerald-200/60 dark:border-emerald-800/50">
          <CheckCircle2 size={44} strokeWidth={2.5} />
        </div>

        <div>
          <h2 className="text-2xl font-extrabold text-slate-900 dark:text-slate-100">Contract Signed Successfully!</h2>
          <p className="text-sm text-slate-600 dark:text-slate-300 mt-2 leading-relaxed">
            Thank you, <strong>{contract.clientName}</strong>. Your Home Improvement Contract has been executed and verified. Our production coordinator will contact you to finalize material staging and start dates.
          </p>
        </div>

        <div className="modal-inner-tile p-4 rounded-2xl text-xs text-slate-700 dark:text-slate-300 space-y-2 text-left">
          <div className="flex justify-between border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-slate-500 dark:text-slate-400">Contract Reference:</span>
            <span className="font-bold text-slate-800 dark:text-slate-100">{contract.contractNumber}</span>
          </div>
          <div className="flex justify-between border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-slate-500 dark:text-slate-400">Project Address:</span>
            <span className="font-bold text-slate-800 dark:text-slate-100">{contract.projectAddress}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-slate-500 dark:text-slate-400">Date Executed:</span>
            <span className="font-bold text-emerald-700 dark:text-emerald-400">{signedAtDate || 'Today'}</span>
          </div>
        </div>

        {signedPdfUrl && (
          <div className="pt-2">
            <button
              type="button"
              onClick={() => onDownloadPdf(signedPdfUrl)}
              className="w-full py-4 px-6 bg-brand-600 hover:bg-brand-700 text-white font-bold text-base rounded-2xl flex items-center justify-center gap-2 shadow-md hover:shadow-xl transition-all cursor-pointer btn-alive-sheen"
            >
              <Download size={20} />
              <span>Download Your Signed Contract (PDF)</span>
            </button>
            <p className="text-xs text-slate-400 dark:text-slate-500 mt-2">
              Official 6-page California Home Improvement Contract with your electronic signature &amp; initials.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
