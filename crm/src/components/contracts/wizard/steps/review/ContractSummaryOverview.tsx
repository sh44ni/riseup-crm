import React from 'react';
import { FileText, Clock, User, MapPin } from 'lucide-react';
import { ContractStudioData } from '@/types/contractStudioTypes';

interface ContractSummaryOverviewProps {
  data: ContractStudioData;
}

export function ContractSummaryOverview({ data }: ContractSummaryOverviewProps) {
  return (
    <div className="modal-inner-tile rounded-2xl overflow-hidden shadow-sm">
      <div className="bg-slate-50/70 dark:bg-slate-800/50 p-4 border-b border-slate-200/70 dark:border-white/10 flex justify-between items-center">
        <h3 className="font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
          <FileText size={16} className="text-brand-600 dark:text-sky-400" />
          Contract Summary &amp; Overview
        </h3>
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-600 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/60 px-2.5 py-1 rounded-full border border-amber-200 dark:border-amber-800/60">
          <Clock size={12} /> CSLB Compliant &bull; 6 Pages
        </div>
      </div>

      <div className="p-6 space-y-6">
        <div className="grid grid-cols-2 gap-4 pb-4 border-b border-slate-200/70 dark:border-white/10">
          <div>
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
              Client
            </div>
            <div className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <User size={13} className="text-slate-400" /> {data.clientName || 'Not selected'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{data.clientPhone || 'No phone'}</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">{data.clientEmail || 'No email'}</div>
          </div>

          <div>
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider mb-1">
              Property Address
            </div>
            <div className="font-bold text-slate-800 dark:text-slate-100 text-sm flex items-center gap-1.5">
              <MapPin size={13} className="text-slate-400" /> {data.projectAddress || 'Not entered'}
            </div>
            <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {data.city ? `${data.city}, ${data.state || 'CA'} ${data.zip || ''}` : '—'}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <div className="recessed-glass-input p-3 rounded-xl">
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Contract Total</div>
            <div className="text-base font-bold text-slate-800 dark:text-slate-100 mt-0.5">
              ${(data.contractPrice || 0).toLocaleString()}
            </div>
          </div>

          <div className="recessed-glass-input p-3 rounded-xl">
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Downpayment</div>
            <div className="text-base font-bold text-amber-600 dark:text-amber-400 mt-0.5">
              ${(data.downpayment || 0).toLocaleString()}
            </div>
          </div>

          <div className="recessed-glass-input p-3 rounded-xl">
            <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase">Milestones</div>
            <div className="text-base font-bold text-slate-800 dark:text-slate-100 mt-0.5">
              {data.paymentSchedule?.length || 0} Payments
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
