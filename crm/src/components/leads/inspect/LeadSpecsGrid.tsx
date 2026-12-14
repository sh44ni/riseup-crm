import React, { useState } from 'react';
import { Globe } from 'lucide-react';
import { Lead } from '@/types/leadTypes';
import { DealValueText } from '@/components/shared/DealValueBadge';
import { resolveDisplayValue } from '@/utils/dealValue';
import { LeadSourceBadge } from '@/components/shared/LeadSourceBadge';

interface LeadSpecsGridProps {
  lead: Lead;
  canViewFinances: boolean;
  onUpdateDealValue?: (amount: number) => Promise<void>;
}

export function LeadSpecsGrid({ lead, canViewFinances, onUpdateDealValue }: LeadSpecsGridProps) {
  const [valueEditOpen, setValueEditOpen] = useState(false);
  const [valueInput, setValueInput] = useState('');
  const [isSavingValue, setIsSavingValue] = useState(false);

  const raw = lead as unknown as Record<string, unknown>;
  const contractValue =
    lead.contractValue ?? (typeof raw.contract_value === 'number' ? raw.contract_value : undefined);
  const estimateTotal =
    lead.estimateTotal ?? (typeof raw.estimate_total === 'number' ? raw.estimate_total : undefined);
  const estimatedValue =
    lead.estimatedValue ??
    (lead.value > 0 ? lead.value : null) ??
    (typeof raw.raw_estimated_value === 'number' ? raw.raw_estimated_value : null) ??
    (typeof raw.estimated_value === 'number' ? raw.estimated_value : null);
  const roofSqf =
    lead.roofSqf ??
    (typeof raw.roof_sqf === 'number' ? raw.roof_sqf : null) ??
    (lead.squares && lead.squares > 0 ? lead.squares * 100 : null);
  const proposalSentAt =
    lead.proposalSentAt ??
    (typeof raw.proposalSentDate === 'string' ? raw.proposalSentDate : undefined) ??
    (typeof raw.proposal_sent_at === 'string' ? raw.proposal_sent_at : undefined);
  const isUploadedEstimate =
    lead.isUploadedEstimate ??
    (typeof raw.is_uploaded_estimate === 'boolean' ? raw.is_uploaded_estimate : undefined);
  const estimateTemplateKey =
    lead.estimateTemplateKey ??
    (typeof raw.estimate_template_key === 'string' ? raw.estimate_template_key : undefined);
  const stageId =
    lead.stageId ||
    lead.pipelineStage ||
    (typeof raw.stage === 'string' ? raw.stage : undefined) ||
    lead.status;

  const resolvedDisplay = resolveDisplayValue({
    contractValue,
    estimateTotal,
    estimatedValue,
    roofSqf,
    proposalSentAt,
    isUploadedEstimate,
    estimateTemplateKey,
    isContractSigned: lead.isContractSigned,
    stageId,
  });

  const isActiveJobStage = Boolean(
    stageId &&
      ['active_jobs', 'stage_5_completion_followup', 'contract_signed', 'won', 'closed_won', 'completed', 'job_completed'].includes(
        stageId.toLowerCase()
      )
  );

  const canEditValue =
    canViewFinances &&
    Boolean(onUpdateDealValue) &&
    (isActiveJobStage ||
      (resolvedDisplay.source !== 'contract' &&
        resolvedDisplay.source !== 'estimate_sent'));
  const hasExistingValue = Boolean(
    (estimatedValue && estimatedValue > 0) ||
      (contractValue && contractValue > 0) ||
      (resolvedDisplay.amount && resolvedDisplay.amount > 0)
  );

  const handleValueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateDealValue) return;
    const parsed = parseFloat(valueInput.replace(/[$,\s]/g, ''));
    if (isNaN(parsed) || parsed <= 0) return;
    const amount = Math.round(parsed);
    setIsSavingValue(true);
    try {
      await onUpdateDealValue(amount);
      setValueEditOpen(false);
    } finally {
      setIsSavingValue(false);
    }
  };

  return (
    <div className="space-y-2.5">
      {/* Specifications Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 p-3 rounded-2xl modal-inner-tile">
        <div>
          <div className="flex items-center justify-between gap-1">
            <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold">
              Deal Value
            </div>
            {canEditValue && (
              <button
                type="button"
                onClick={() => {
                  const currentVal = resolvedDisplay.amount || contractValue || estimatedValue || '';
                  setValueInput(hasExistingValue ? String(currentVal) : '');
                  setValueEditOpen((v) => !v);
                }}
                className="text-[9px] font-bold px-1.5 py-0.5 rounded-md bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 hover:bg-amber-100 transition-colors cursor-pointer"
              >
                {hasExistingValue ? 'Edit Value' : '+ Add Value'}
              </button>
            )}
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
            <DealValueText
              contractValue={contractValue}
              estimateTotal={estimateTotal}
              estimatedValue={estimatedValue}
              roofSqf={roofSqf}
              proposalSentAt={proposalSentAt}
              isUploadedEstimate={isUploadedEstimate}
              estimateTemplateKey={estimateTemplateKey}
              isContractSigned={lead.isContractSigned}
              stageId={stageId}
              canViewFinances={canViewFinances}
              className="text-sm"
            />
          </div>
          {valueEditOpen && canEditValue && (
            <form onSubmit={handleValueSubmit} className="flex items-center gap-1 mt-1.5">
              <div className="relative flex-1 min-w-[70px]">
                <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[10px] font-bold text-slate-400">
                  $
                </span>
                <input
                  type="number"
                  min={1}
                  step="any"
                  value={valueInput}
                  onChange={(e) => setValueInput(e.target.value)}
                  placeholder="12500"
                  className="w-full text-xs pl-4 pr-1.5 py-0.5 rounded-md border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-1 focus:ring-amber-400"
                  autoFocus
                />
              </div>
              <button
                type="submit"
                disabled={isSavingValue}
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500 hover:bg-amber-600 text-white transition-colors cursor-pointer disabled:opacity-50"
              >
                {isSavingValue ? '...' : 'Save'}
              </button>
              <button
                type="button"
                onClick={() => setValueEditOpen(false)}
                className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-slate-200/70 dark:bg-white/5 text-slate-500 hover:bg-slate-300 transition-colors cursor-pointer"
              >
                ✕
              </button>
            </form>
          )}
        </div>
        <div>
          <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold">
            Roof Size
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
            {lead.roofSqf && lead.roofSqf > 0 ? (
              `${lead.roofSqf.toLocaleString()} sq ft`
            ) : lead.squares && lead.squares > 0 ? (
              `${(lead.squares * 100).toLocaleString()} sq ft`
            ) : (
              <span className="text-slate-400 dark:text-slate-500 font-medium">—</span>
            )}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold">
            Pitch Slope
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
            {lead.pitch ? `${lead.pitch} Pitch` : <span className="text-slate-400 dark:text-slate-500 font-medium">—</span>}
          </div>
        </div>
        <div>
          <div className="text-[10px] text-slate-400 dark:text-slate-500 uppercase font-bold">
            Assigned Rep
          </div>
          <div className="text-sm font-black text-slate-900 dark:text-white mt-0.5">
            {lead.assignedRep}
          </div>
        </div>
      </div>

      {/* Lead Attribution */}
      <div className="flex items-center justify-between p-3 rounded-2xl modal-inner-tile text-xs">
        <span className="text-slate-500 dark:text-slate-400 font-bold uppercase text-[10px] tracking-wider flex items-center gap-1.5">
          <Globe size={12} className="text-slate-400 dark:text-slate-500" />
          <span>Lead Source Attribution</span>
        </span>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <LeadSourceBadge dealOrLead={lead} size="sm" />
          {lead.attributedChannel === 'google_ads' && lead.utmCampaign && (
            <span
              className="max-w-[200px] truncate rounded-md bg-slate-200/70 px-2 py-0.5 text-[10px] font-semibold text-slate-600 dark:bg-white/10 dark:text-slate-300"
              title={lead.utmCampaign}
            >
              {lead.utmCampaign}
            </span>
          )}
          {lead.leadSourceDetail && (
            <span
              className="text-slate-600 dark:text-slate-300 font-semibold bg-slate-200/70 dark:bg-white/10 px-2 py-0.5 rounded-md text-[10px] max-w-[200px] truncate"
              title={lead.leadSourceDetail}
            >
              {lead.leadSourceDetail}
            </span>
          )}
        </div>
      </div>
    </div>
  );
}
