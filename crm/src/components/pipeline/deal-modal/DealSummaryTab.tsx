import React, { useState } from 'react';
import {
  Calendar,
  Phone,
  Mail,
  MapPin,
  ExternalLink,
  ChevronRight,
  Copy,
  Check,
  MoveRight,
  User,
  Loader2,
  Edit3,
} from 'lucide-react';
import { DealValueBadge } from '@/components/shared/DealValueBadge';
import { resolveDisplayValue } from '@/utils/dealValue';
import { getTelUrl, getMailtoUrl } from '@/utils/contactValidation';
import { normalizeStoriesValue, normalizeHoaValue } from '@/utils/propertySpecsUtils';
import type { RoofSpecs } from '@/types/client360Types';
import { formatRelativeTime } from './types';
import type { DealActivity } from './DealTimelineTab';
import { CrmDateTimePicker } from '@/components/common/CrmDateTimePicker';

export interface DealSummaryTabProps {
  dealId: string | number;
  dealName?: string;
  canViewFinances: boolean;
  resolvedRoofSqf?: number | null;
  resolvedEstimateTotal?: number | null;
  resolvedContractValue?: number | null;
  resolvedEstimatedValue?: number | null;
  resolvedProposalSentAt?: string | null;
  resolvedIsUploadedEstimate?: boolean;
  resolvedEstimateTemplateKey?: string | null;
  resolvedIsContractSigned?: boolean;
  displayStageKey: string;
  displayService: string;
  displayPhone: string;
  displayEmail: string;
  displayAddress: string;
  displayCity?: string;
  displayZip?: string;
  displayLocation: string;
  displayStories?: string;
  displayHoaCommunity?: string;
  displayRoofType?: string;
  displayRoofAge?: string;
  rawScheduledAt?: string | null;
  realAppointmentDate?: string | null;
  realAppointmentTime?: string | null;
  latestMoveActivity?: DealActivity;
  getServiceBadgeClass: (color?: string) => string;
  serviceColor?: string;
  onOpenEditContact: () => void;
  onSaveSpecs?: (specs: Partial<RoofSpecs>) => Promise<void>;
  onUpdateDealValue?: (amount: number) => Promise<void>;
  onUpdateSqft?: (sqft: number) => Promise<void>;
  onScheduleAppointment: (dateTime: string) => Promise<void>;
  onCancelAppointment: () => Promise<void>;
}

export function DealSummaryTab({
  canViewFinances,
  resolvedRoofSqf,
  resolvedEstimateTotal,
  resolvedContractValue,
  resolvedEstimatedValue,
  resolvedProposalSentAt,
  resolvedIsUploadedEstimate,
  resolvedEstimateTemplateKey,
  resolvedIsContractSigned,
  displayStageKey,
  displayService,
  displayPhone,
  displayEmail,
  displayAddress,
  displayLocation,
  displayStories = '1-story',
  displayHoaCommunity = 'No',
  displayRoofType = 'Not specified',
  displayRoofAge = 'Not specified',
  rawScheduledAt,
  realAppointmentDate,
  realAppointmentTime,
  latestMoveActivity,
  getServiceBadgeClass,
  serviceColor,
  onOpenEditContact,
  onUpdateDealValue,
  onUpdateSqft,
  onScheduleAppointment,
  onCancelAppointment,
}: DealSummaryTabProps) {
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [valueEditOpen, setValueEditOpen] = useState(false);
  const [valueInput, setValueInput] = useState('');
  const [showScheduler, setShowScheduler] = useState(false);
  const [scheduleInput, setScheduleInput] = useState('');
  const [isScheduling, setIsScheduling] = useState(false);
  const [isSavingValue, setIsSavingValue] = useState(false);

  const resolvedDisplay = resolveDisplayValue({
    contractValue: resolvedContractValue,
    estimateTotal: resolvedEstimateTotal,
    estimatedValue: resolvedEstimatedValue,
    roofSqf: resolvedRoofSqf,
    proposalSentAt: resolvedProposalSentAt,
    isUploadedEstimate: resolvedIsUploadedEstimate,
    estimateTemplateKey: resolvedEstimateTemplateKey,
    isContractSigned: resolvedIsContractSigned,
    stageId: displayStageKey,
  });

  const isActiveJobStage = Boolean(
    displayStageKey &&
      ['active_jobs', 'stage_5_completion_followup', 'contract_signed', 'won', 'closed_won', 'completed', 'job_completed'].includes(
        displayStageKey.toLowerCase()
      )
  );

  const canEditValue =
    canViewFinances &&
    (isActiveJobStage ||
      (resolvedDisplay.source !== 'contract' &&
        resolvedDisplay.source !== 'estimate_sent'));
  const hasExistingValue = Boolean(
    (resolvedEstimatedValue && resolvedEstimatedValue > 0) ||
      (resolvedContractValue && resolvedContractValue > 0) ||
      (resolvedDisplay.amount && resolvedDisplay.amount > 0)
  );

  const handleCopy = (text: string, field: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(field);
    setTimeout(() => setCopiedField(null), 1800);
  };

  const handleValueSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseFloat(valueInput.replace(/[$,\s]/g, ''));
    if (isNaN(parsed) || parsed <= 0) return;
    const amount = Math.round(parsed);
    setIsSavingValue(true);
    try {
      if (onUpdateDealValue) {
        await onUpdateDealValue(amount);
      } else if (onUpdateSqft) {
        await onUpdateSqft(amount);
      }
      setValueEditOpen(false);
    } finally {
      setIsSavingValue(false);
    }
  };

  const handleConfirmSchedule = async () => {
    if (!scheduleInput || isScheduling) return;
    setIsScheduling(true);
    try {
      await onScheduleAppointment(scheduleInput);
      setShowScheduler(false);
    } finally {
      setIsScheduling(false);
    }
  };

  const handleConfirmCancel = async () => {
    if (isScheduling) return;
    setIsScheduling(true);
    try {
      await onCancelAppointment();
      setShowScheduler(false);
      setScheduleInput('');
    } finally {
      setIsScheduling(false);
    }
  };

  const cleanLocationText = (displayAddress ? `${displayAddress}, ${displayLocation}` : displayLocation).replace(/,\s*CA,\s*CA$/i, ', CA');

  return (
    <div className="space-y-3.5">
      {/* Level 1: Balanced 3-Column KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
        {/* Card 1: Deal Value */}
        <div className="p-3.5 rounded-2xl modal-inner-tile flex flex-col justify-between min-h-[76px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Deal Value
            </span>
            {canEditValue && (
              <button
                type="button"
                onClick={() => {
                  const currentVal = resolvedDisplay.amount || resolvedContractValue || resolvedEstimatedValue || '';
                  setValueInput(hasExistingValue ? String(currentVal) : '');
                  setValueEditOpen((v) => !v);
                }}
                className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
              >
                {hasExistingValue ? 'Edit' : '+ Add'}
              </button>
            )}
          </div>
          <div className="pt-1.5 flex items-center">
            <DealValueBadge
              contractValue={resolvedContractValue}
              estimateTotal={resolvedEstimateTotal}
              estimatedValue={resolvedEstimatedValue}
              roofSqf={resolvedRoofSqf}
              proposalSentAt={resolvedProposalSentAt}
              isUploadedEstimate={resolvedIsUploadedEstimate}
              estimateTemplateKey={resolvedEstimateTemplateKey}
              isContractSigned={resolvedIsContractSigned}
              stageId={displayStageKey}
              canViewFinances={canViewFinances}
              size="base"
            />
          </div>
        </div>

        {/* Card 2: Requested Service */}
        <div className="p-3.5 rounded-2xl modal-inner-tile flex flex-col justify-between min-h-[76px]">
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400 whitespace-nowrap">
            Requested Service
          </span>
          <div className="pt-1.5">
            <span className={`inline-flex items-center text-[11px] font-extrabold px-2.5 py-1 rounded-lg ${getServiceBadgeClass(serviceColor)}`}>
              {displayService}
            </span>
          </div>
        </div>

        {/* Card 3: Site Visit / Appointment */}
        <div className="p-3.5 rounded-2xl modal-inner-tile flex flex-col justify-between min-h-[76px]">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400 whitespace-nowrap">
              Site Visit
            </span>
            <button
              type="button"
              onClick={() => {
                if (rawScheduledAt) {
                  const dt = new Date(rawScheduledAt);
                  const pad = (n: number) => String(n).padStart(2, '0');
                  setScheduleInput(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`);
                }
                setShowScheduler((s) => !s);
              }}
              className="text-[10px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 transition-colors cursor-pointer whitespace-nowrap"
            >
              {rawScheduledAt ? 'Reschedule' : '+ Schedule'}
            </button>
          </div>
          <div className="pt-1.5">
            {realAppointmentDate ? (
              <div className="flex items-center justify-between gap-1.5">
                <div className="text-xs font-extrabold text-slate-800 dark:text-white flex items-center gap-1 truncate">
                  <Calendar size={12} className="text-sky-600 dark:text-sky-400 shrink-0" />
                  <span className="truncate">{realAppointmentDate}{realAppointmentTime ? ` • ${realAppointmentTime}` : ''}</span>
                </div>
                <button
                  type="button"
                  onClick={handleConfirmCancel}
                  disabled={isScheduling}
                  className="text-[9.5px] font-bold text-rose-500 hover:text-rose-700 dark:hover:text-rose-400 transition-colors cursor-pointer disabled:opacity-50 shrink-0"
                >
                  Cancel
                </button>
              </div>
            ) : (
              <div className="text-xs text-slate-500 dark:text-slate-400 font-semibold flex items-center gap-1.5">
                <Calendar size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                <span>Not scheduled yet</span>
              </div>
            )}
          </div>
        </div>

        {/* Full-Width Inline Deal Value Editor Drawer */}
        {valueEditOpen && canViewFinances && (
          <form
            onSubmit={handleValueSubmit}
            className="col-span-full p-3 rounded-2xl modal-inner-tile flex items-center gap-2"
          >
            <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 shrink-0">
              Update Deal Value:
            </span>
            <div className="relative flex-1">
              <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">
                $
              </span>
              <input
                type="number"
                min={1}
                step="any"
                value={valueInput}
                onChange={(e) => setValueInput(e.target.value)}
                placeholder="e.g. 12500"
                className="w-full text-xs pl-6 pr-2.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-800 dark:text-white font-bold placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-sky-500/30"
                autoFocus
              />
            </div>
            <button
              type="submit"
              disabled={isSavingValue}
              className="btn-alive-sheen text-xs font-bold px-3 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white transition-colors cursor-pointer disabled:opacity-50"
            >
              {isSavingValue ? 'Saving...' : 'Save'}
            </button>
            <button
              type="button"
              onClick={() => setValueEditOpen(false)}
              className="text-xs font-bold px-2.5 py-1.5 rounded-xl bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-300/70 transition-colors cursor-pointer"
            >
              Cancel
            </button>
          </form>
        )}

        {/* Full-Width Inline Appointment Scheduler Drawer */}
        {showScheduler && (
          <div className="col-span-full p-3 rounded-2xl modal-inner-tile flex flex-col sm:flex-row sm:items-center gap-2">
            <div className="flex-1">
              <CrmDateTimePicker
                value={scheduleInput}
                onChange={setScheduleInput}
                placeholder="Select site visit date & time..."
              />
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={handleConfirmSchedule}
                disabled={!scheduleInput || isScheduling}
                className="btn-alive-sheen text-xs font-bold px-3.5 py-2 rounded-xl bg-sky-600 text-white hover:bg-sky-700 disabled:opacity-50 disabled:cursor-not-allowed transition-colors cursor-pointer flex items-center justify-center gap-1.5"
              >
                {isScheduling ? <Loader2 size={12} className="animate-spin" /> : <Calendar size={12} />}
                <span>{isScheduling ? 'Saving…' : (rawScheduledAt ? 'Update Visit' : 'Confirm Visit')}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowScheduler(false)}
                className="text-xs font-bold px-2.5 py-2 rounded-xl bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 hover:bg-slate-300/70 transition-colors cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Level 2: Contact Channels */}
      <div className="p-3.5 rounded-2xl modal-inner-tile space-y-2.5">
        <div className="flex items-center justify-between">
          <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400">
            Contact Channels
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
          {/* Phone */}
          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] hover:bg-white/80 dark:hover:bg-white/[0.08] border border-slate-200/70 dark:border-white/[0.08] transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-500/12 dark:bg-sky-400/15 text-sky-600 dark:text-sky-300 flex items-center justify-center shrink-0">
                <Phone size={14} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Direct Phone</div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{displayPhone || 'No Phone'}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {displayPhone && (
                <button
                  type="button"
                  onClick={() => handleCopy(displayPhone, 'phone')}
                  title="Copy phone"
                  className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                >
                  {copiedField === 'phone' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
              )}
              {displayPhone && (
                <a
                  href={getTelUrl(displayPhone)}
                  className="p-1.5 rounded-lg hover:bg-sky-100 dark:hover:bg-sky-950/50 text-sky-600 dark:text-sky-300 transition-colors"
                  title="Dial now"
                >
                  <ChevronRight size={14} />
                </a>
              )}
            </div>
          </div>

          {/* Email */}
          <div className="flex items-center justify-between px-3 py-2.5 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] hover:bg-white/80 dark:hover:bg-white/[0.08] border border-slate-200/70 dark:border-white/[0.08] transition-colors">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-indigo-500/12 dark:bg-indigo-400/15 text-indigo-600 dark:text-indigo-300 flex items-center justify-center shrink-0">
                <Mail size={14} />
              </div>
              <div className="min-w-0">
                <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Email Address</div>
                <div className="text-xs font-extrabold text-slate-900 dark:text-white truncate">{displayEmail || 'No Email'}</div>
              </div>
            </div>
            <div className="flex items-center gap-1 shrink-0">
              {displayEmail && (
                <button
                  type="button"
                  onClick={() => handleCopy(displayEmail, 'email')}
                  title="Copy email"
                  className="p-1.5 rounded-lg hover:bg-slate-200/60 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition-colors cursor-pointer"
                >
                  {copiedField === 'email' ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                </button>
              )}
              {displayEmail && (
                <a
                  href={getMailtoUrl(displayEmail)}
                  className="p-1.5 rounded-lg hover:bg-indigo-100 dark:hover:bg-indigo-950/50 text-indigo-600 dark:text-indigo-300 transition-colors"
                  title="Compose email"
                >
                  <ChevronRight size={14} />
                </a>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Level 3: Property Location & Roof Specifications (Balanced 3 + 2 Grid) */}
      <div className="p-3.5 rounded-2xl modal-inner-tile space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[10px] uppercase tracking-wider font-extrabold text-slate-500 dark:text-slate-400 shrink-0">
              Property &amp; Roof Specifications
            </span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <div className="flex items-center gap-1 text-xs font-bold text-slate-700 dark:text-slate-200 truncate">
              <MapPin size={12} className="text-sky-600 dark:text-sky-400 shrink-0" />
              <span className="truncate">{cleanLocationText}</span>
            </div>
          </div>
          <a
            href={`https://maps.google.com/?q=${encodeURIComponent(cleanLocationText)}`}
            target="_blank"
            rel="noreferrer"
            className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-800 dark:hover:text-sky-300 flex items-center gap-1 shrink-0"
          >
            <span>View Map</span>
            <ExternalLink size={11} />
          </a>
        </div>

        <div className="space-y-2 text-xs">
          {/* Top Spec Row: 3 Equal Columns */}
          <div className="grid grid-cols-3 gap-2">
            <div className="px-3 py-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Stories</div>
              <div
                data-testid="deal-summary-stories"
                className="font-extrabold text-slate-900 dark:text-white mt-0.5 truncate"
              >
                {normalizeStoriesValue(displayStories)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">HOA Community</div>
              <div
                data-testid="deal-summary-hoa"
                className="font-extrabold text-slate-900 dark:text-white mt-0.5 truncate"
              >
                {normalizeHoaValue(displayHoaCommunity)}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Roof Size</div>
              <div className="font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                {resolvedRoofSqf && resolvedRoofSqf > 0
                  ? `${resolvedRoofSqf.toLocaleString()} Sq. Ft.`
                  : 'Not specified'}
              </div>
            </div>
          </div>

          {/* Bottom Spec Row: 2 Equal Columns (50% / 50%) */}
          <div className="grid grid-cols-2 gap-2">
            <div className="px-3 py-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Roof Material</div>
              <div className="font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                {displayRoofType || 'Not specified'}
              </div>
            </div>
            <div className="px-3 py-2 rounded-xl bg-slate-900/[0.03] dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/[0.08]">
              <div className="text-[10px] text-slate-500 dark:text-slate-400 font-semibold">Roof Age</div>
              <div className="font-extrabold text-slate-900 dark:text-white mt-0.5 truncate">
                {displayRoofAge || 'Not specified'}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Level 4: Latest Move Note Highlight Card */}
      {latestMoveActivity && (
        <div className="p-3.5 rounded-2xl bg-amber-50/75 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/40 shadow-2xs space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5">
              <span className="p-1 rounded-md bg-amber-100 dark:bg-amber-900/50 text-amber-700 dark:text-amber-300">
                <MoveRight size={12} />
              </span>
              <span className="text-[11px] font-extrabold text-amber-900 dark:text-amber-200">
                Latest Pipeline Move Note
              </span>
            </div>
            <span className="text-[10px] font-semibold text-amber-700 dark:text-amber-300">
              {formatRelativeTime(latestMoveActivity.created_at)}
            </span>
          </div>
          <div className="text-xs font-bold text-slate-800 dark:text-white">
            {latestMoveActivity.title}
          </div>
          {latestMoveActivity.description && (
            <p className="text-xs text-slate-700 dark:text-slate-300 italic bg-white/60 dark:bg-white/5 px-2.5 py-1.5 rounded-xl border border-amber-200/60 dark:border-amber-800/30">
              "{latestMoveActivity.description}"
            </p>
          )}
          <div className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium flex items-center gap-1">
            <User size={10} className="text-slate-400" />
            <span>Logged by {latestMoveActivity.performed_by || latestMoveActivity.user_name || 'Owner'}</span>
          </div>
        </div>
      )}
    </div>
  );
}
