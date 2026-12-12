import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { RotateCcw, Sparkles, Calendar, CheckCircle2, X, Layers, ShieldCheck } from 'lucide-react';
import type { Client360Record } from '@/types/client360Types';
import type { ReactivateClientOptions } from '@/api/clientsApi';

interface PipelineStageOption {
  key: string;
  label: string;
  desc: string;
}

const REACTIVATE_PIPELINE_STAGES: PipelineStageOption[] = [
  { key: 'follow_up', label: 'Follow-Up • Win-Back', desc: 'Re-engage homeowner on prior quote & address objections' },
  { key: 'initial_call', label: 'Contacted', desc: 'Restart discovery conversation & verify current roof state' },
  { key: 'estimate_scheduled', label: 'Estimate Scheduled', desc: 'Book a fresh roof inspection or on-site re-measurement' },
  { key: 'estimate_sent', label: 'Estimate Sent', desc: 'Deliver revised proposal options or updated material pricing' },
  { key: 'contract_sent', label: 'Contract Sent', desc: 'Homeowner ready to review & sign agreement' },
  { key: 'active_jobs', label: 'Active Jobsite', desc: 'Move directly into active installation & production' },
];

interface WinBackCadenceOption {
  key: string;
  label: string;
  badge: string;
  desc: string;
  touchpoints: string[];
}

const WIN_BACK_CADENCE_OPTIONS: WinBackCadenceOption[] = [
  {
    key: '7_day_blitz',
    label: '7-Day Rapid Win-Back Blitz',
    badge: '3 Touchpoints • Fast Close',
    desc: 'High-priority outreach for price-sensitive or urgent roof replacements.',
    touchpoints: [
      'Day 0: Executive Check-In & Price/Scope Review Call',
      'Day 3: Send Updated Proposal & Seasonal Roof Incentive',
      'Day 7: Final Decision Follow-Up & Warranty Lock-In',
    ],
  },
  {
    key: '14_day_nurture',
    label: '14-Day Value & Warranty Nurture',
    badge: '3 Touchpoints • Recommended',
    desc: 'Balanced follow-up emphasizing 50-Year Golden Pledge protection & financing.',
    touchpoints: [
      'Day 0: Re-Engagement Call & Homeowner Status Check',
      'Day 5: Share 50-Year Golden Pledge Warranty & Case Study',
      'Day 14: Follow-Up on Revised Estimate & Financing Options',
    ],
  },
  {
    key: '30_day_radar',
    label: '30-Day Post-Quote Check-In Cadence',
    badge: '3 Touchpoints • Warm Radar',
    desc: 'Steady check-ins for homeowners comparing quotes or awaiting HOA approval.',
    touchpoints: [
      'Day 1: Warm Check-In on Roofing Project Timeline',
      'Day 14: Mid-Month Neighborhood Crew Availability Update',
      'Day 30: 30-Day Proposal & Material Price Renewal Check',
    ],
  },
  {
    key: '60_day_postponed',
    label: '60-Day Postponed Project Revival',
    badge: '3 Touchpoints • Long-Term',
    desc: 'Ideal for projects delayed by budget, solar coordination, or seasonal timing.',
    touchpoints: [
      'Day 2: Confirm Postponed Project Window & Roof Health',
      'Day 30: 30-Day Pre-Season Roof Inspection & Financing Check',
      'Day 60: 60-Day Project Restart & Site Visit Scheduling',
    ],
  },
  {
    key: 'none',
    label: 'No Automated Cadence',
    badge: 'Reactivate Only',
    desc: 'Restore client to the active pipeline without scheduling automated win-back tasks.',
    touchpoints: [],
  },
];

interface ClientReactivateWinBackModalProps {
  isOpen: boolean;
  client: Client360Record | null;
  initialMode?: 'reactivate' | 'win_back';
  onClose: () => void;
  onConfirm: (options: ReactivateClientOptions) => Promise<void>;
}

export function ClientReactivateWinBackModal({ isOpen, client, initialMode = 'reactivate', onClose, onConfirm }: ClientReactivateWinBackModalProps) {
  const [selectedStage, setSelectedStage] = useState<string>('follow_up');
  const [selectedCadence, setSelectedCadence] = useState<string>('14_day_nurture');
  const [notes, setNotes] = useState<string>('');
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedStage('follow_up');
      setSelectedCadence(initialMode === 'win_back' ? '7_day_blitz' : '14_day_nurture');
      setNotes('');
      setIsSubmitting(false);
    }
  }, [isOpen, initialMode, client?.id]);

  if (!isOpen || !client) return null;

  const activeCadenceOption = WIN_BACK_CADENCE_OPTIONS.find((c) => c.key === selectedCadence);

  const handleSubmit = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await onConfirm({
        pipelineStage: selectedStage,
        winBackCadence: selectedCadence,
        notes: notes.trim() || undefined,
        reactivateDeal: true,
      });
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] bg-slate-950/60 backdrop-blur-md modal-backdrop-enter flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-xl modal-glass-shell modal-spring-enter rounded-3xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 p-5 border-b border-slate-100 dark:border-white/10 bg-gradient-to-r from-emerald-50/70 via-sky-50/50 to-white dark:from-emerald-950/30 dark:via-slate-900 dark:to-slate-950">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-emerald-100 dark:bg-emerald-900/40 border border-emerald-200 dark:border-emerald-700/50 flex items-center justify-center text-emerald-600 dark:text-emerald-400 shrink-0">
              <RotateCcw size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <h3 className="font-black text-sm text-slate-900 dark:text-white">
                {initialMode === 'win_back'
                  ? 'Launch Win-Back Cadence & Reactivate'
                  : 'Reactivate Client & Start Win-Back Cadence'}
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                {client.name} · {client.city || 'North County'}
                {client.lossPostMortem?.lossReason ? ` · Previously lost (${client.lossPostMortem.lossReason})` : ''}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-7 h-7 rounded-full bg-slate-200/80 dark:bg-white/10 hover:bg-slate-300 dark:hover:bg-white/20 text-slate-600 dark:text-slate-300 flex items-center justify-center transition-colors cursor-pointer shrink-0"
            aria-label="Close modal"
          >
            <X size={13} />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[75vh] overflow-y-auto no-scrollbar">
          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[10.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <Layers size={12} className="text-sky-500" />
              <span>Restore to Active Pipeline Stage</span>
            </label>
            <div className="grid grid-cols-2 gap-1.5">
              {REACTIVATE_PIPELINE_STAGES.map((stage) => {
                const isSelected = selectedStage === stage.key;
                return (
                  <button
                    key={stage.key}
                    type="button"
                    onClick={() => setSelectedStage(stage.key)}
                    className={`p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/40 border-emerald-500 dark:border-emerald-500/80 text-emerald-950 dark:text-emerald-200 font-bold shadow-2xs ring-1 ring-emerald-300/60 dark:ring-emerald-800/50'
                        : 'bg-slate-50/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="text-xs font-bold truncate">{stage.label}</div>
                    <p className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 leading-snug font-normal line-clamp-1">
                      {stage.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="flex items-center gap-1.5 text-[10.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              <Calendar size={12} className="text-amber-500" />
              <span>Select Win-Back Follow-Up Cadence</span>
            </label>
            <div className="space-y-1.5">
              {WIN_BACK_CADENCE_OPTIONS.map((cadence) => {
                const isSelected = selectedCadence === cadence.key;
                return (
                  <button
                    key={cadence.key}
                    type="button"
                    onClick={() => setSelectedCadence(cadence.key)}
                    className={`w-full p-2.5 rounded-xl text-left border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-400 dark:border-amber-500/80 text-slate-900 dark:text-white shadow-2xs ring-1 ring-amber-300/60 dark:ring-amber-800/50'
                        : 'bg-slate-50/60 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-white dark:hover:bg-white/10'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold">{cadence.label}</span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-black uppercase tracking-wider ${
                          isSelected
                            ? 'bg-amber-500 text-slate-950'
                            : 'bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300'
                        }`}
                      >
                        {cadence.badge}
                      </span>
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{cadence.desc}</p>
                  </button>
                );
              })}
            </div>
          </div>

          {activeCadenceOption && activeCadenceOption.touchpoints.length > 0 && (
            <div className="p-3 rounded-2xl modal-inner-tile space-y-1.5">
              <div className="flex items-center gap-1.5 text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Sparkles size={11} className="text-amber-500" />
                <span>Scheduled Win-Back Touchpoints to Create</span>
              </div>
              <ul className="space-y-1">
                {activeCadenceOption.touchpoints.map((tp, idx) => (
                  <li key={idx} className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-2">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 shrink-0" />
                    <span>{tp}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="space-y-1.5">
            <label className="block text-[10.5px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider">
              Reactivation & Win-Back Notes <span className="text-slate-400 font-medium normal-case">(optional)</span>
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Homeowner called back asking for updated GAF Timberline HDZ pricing"
              className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-xs text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200/40 dark:focus:ring-emerald-900/40 transition-all"
            />
          </div>

          <div className="p-2.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/25 border border-emerald-200/70 dark:border-emerald-800/40 flex items-center gap-2 text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
            <ShieldCheck size={14} className="text-emerald-600 dark:text-emerald-400 shrink-0" />
            <span>All prior timeline events, quotes, roof specs, photos, and notes are preserved.</span>
          </div>

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl bg-slate-100 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/20 text-xs font-bold text-slate-700 dark:text-slate-300 transition-all cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting}
              className="btn-alive-sheen inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:scale-[0.98] disabled:opacity-60 text-white text-xs font-black transition-all cursor-pointer shadow-xs"
            >
              <CheckCircle2 size={14} className="stroke-[2.5]" />
              <span>{isSubmitting ? 'Reactivating...' : selectedCadence === 'none' ? 'Reactivate Deal' : 'Reactivate & Start Cadence'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
