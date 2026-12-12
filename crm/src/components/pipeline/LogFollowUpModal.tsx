import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Phone, MessageSquare, Mail, Users, Clock, CheckCircle2, X, RotateCcw, Loader2 } from 'lucide-react';
import { PipelineDealItem } from './pipelineTypes';
import { useAuth } from '@/context/AuthContext';
import { cleanseAuthor, serializeProfileNote } from '@/lib/noteUtils';

export interface LogFollowUpModalProps {
  deal: PipelineDealItem | null;
  isOpen: boolean;
  isSaving: boolean;
  onClose: () => void;
  onSubmitFollowUp: (payload: {
    method: 'call' | 'sms' | 'email' | 'in_person';
    notes: string;
    outcome?: string;
  }) => Promise<void>;
}

const QUICK_NOTES = [
  'Spoke with homeowner — reviewing proposal tiers',
  'Left voicemail regarding scope & warranties',
  'Sent SMS follow-up with estimate link',
  'Discussing options with spouse; scheduled callback',
  'Answering questions on manufacturer financing',
  'Insurance claim adjuster inspection pending',
];

const CONTACT_METHODS: Array<{ id: 'call' | 'sms' | 'email' | 'in_person'; label: string; icon: React.ComponentType<{ size?: number; className?: string }> }> = [
  { id: 'call', label: 'Phone Call', icon: Phone },
  { id: 'sms', label: 'SMS / Text', icon: MessageSquare },
  { id: 'email', label: 'Email', icon: Mail },
  { id: 'in_person', label: 'Meeting', icon: Users },
];

const OUTCOMES = [
  { id: 'spoke_with_client', label: 'Connected with Client' },
  { id: 'left_voicemail', label: 'Left Voicemail' },
  { id: 'sent_text_link', label: 'Sent Text / Link' },
  { id: 'no_answer', label: 'No Answer / Busy' },
];

export function LogFollowUpModal({
  deal,
  isOpen,
  isSaving,
  onClose,
  onSubmitFollowUp,
}: LogFollowUpModalProps) {
  const { user } = useAuth();
  const clean = cleanseAuthor(user?.name, user?.role);
  const authorName = clean.name;
  const authorRole = clean.role || 'Owner';

  const [method, setMethod] = useState<'call' | 'sms' | 'email' | 'in_person'>('call');
  const [outcome, setOutcome] = useState<string>('spoke_with_client');
  const [notes, setNotes] = useState<string>('');

  useEffect(() => {
    if (isOpen) {
      setMethod('call');
      setOutcome('spoke_with_client');
      setNotes('');
    }
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
        e.preventDefault();
        handleSubmit();
      }
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, method, notes, outcome]);

  if (!isOpen || !deal) return null;

  const handleSubmit = async () => {
    const serializedNotes = notes.trim()
      ? serializeProfileNote(notes.trim(), authorName, authorRole)
      : '';
    await onSubmitFollowUp({ method, notes: serializedNotes, outcome });
  };

  const formattedNextDate = new Date(Date.now() + 48 * 60 * 60 * 1000).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-md overflow-y-auto modal-backdrop-enter"
    >
      <div
        className="w-full max-w-lg rounded-3xl modal-glass-shell modal-spring-enter overflow-hidden flex flex-col max-h-[90vh] my-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="shrink-0 p-4 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-purple-500/10 via-indigo-500/5 to-white dark:to-transparent flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-purple-600 text-white flex items-center justify-center shadow-xs">
              <RotateCcw size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-extrabold text-sm text-slate-900 dark:text-white">Log Follow-Up Contact</h3>
                <span className="text-[10px] font-black px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-300 border border-purple-200 dark:border-purple-800/50">
                  Resets 48-Hour SLA
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 font-medium">
                Record interaction for <strong className="text-slate-800 dark:text-slate-200">{deal.name}</strong>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="p-4 space-y-4 flex-1 overflow-y-auto">
          <div className="p-2.5 rounded-xl modal-inner-tile flex items-center justify-between text-xs">
            <div>
              <span className="font-black text-slate-900 dark:text-white">{deal.name}</span>
              <span className="text-slate-500 dark:text-slate-400 ml-1.5">({deal.service})</span>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5">{deal.address}, {deal.city}</div>
            </div>
            <div className="text-right shrink-0">
              <span className="text-xs font-black text-slate-900 dark:text-white">${deal.value.toLocaleString()}</span>
              {deal.isFollowupOverdue ? (
                <span className="block text-[9.5px] font-black text-rose-600 dark:text-rose-400 mt-0.5">⚠️ Overdue</span>
              ) : (
                <span className="block text-[9.5px] font-bold text-purple-700 dark:text-purple-300 mt-0.5">
                  Due in {deal.followupHoursRemaining !== undefined && deal.followupHoursRemaining <= 48 ? `${deal.followupHoursRemaining}h` : `${deal.followupDaysRemaining ?? 0}d`}
                </span>
              )}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              Contact Method
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {CONTACT_METHODS.map((m) => {
                const Icon = m.icon;
                const isSelected = method === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setMethod(m.id)}
                    className={`py-2 px-2 rounded-xl text-xs font-bold flex flex-col items-center gap-1 border transition-all cursor-pointer ${
                      isSelected
                        ? 'bg-purple-50 dark:bg-purple-900/40 text-purple-900 dark:text-purple-200 border-purple-400 dark:border-purple-500 ring-2 ring-purple-300 dark:ring-purple-700/50 shadow-2xs'
                        : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    <Icon size={14} className={isSelected ? 'text-purple-600 dark:text-purple-400' : 'text-slate-400'} />
                    <span className="text-[10.5px]">{m.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              Outcome
            </label>
            <div className="flex flex-wrap gap-1.5 text-xs">
              {OUTCOMES.map((o) => {
                const isSel = outcome === o.id;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setOutcome(o.id)}
                    className={`px-2.5 py-1 rounded-lg text-[11px] font-bold border transition-all cursor-pointer ${
                      isSel
                        ? 'bg-sky-50 dark:bg-sky-950/40 text-sky-600 dark:text-sky-300 border-sky-400 dark:border-sky-500 ring-1 ring-sky-300 dark:ring-sky-700/50'
                        : 'bg-white dark:bg-white/5 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-white/10 hover:bg-slate-50 dark:hover:bg-white/10'
                    }`}
                  >
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider flex items-center justify-between">
              <span>Quick Note Snippets</span>
              <span className="text-[9.5px] font-normal text-slate-400">Click to insert</span>
            </label>
            <div className="flex flex-wrap gap-1">
              {QUICK_NOTES.map((q, idx) => (
                <button
                  key={idx}
                  type="button"
                  onClick={() => setNotes(q)}
                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 hover:bg-purple-100 dark:hover:bg-purple-900/40 hover:text-purple-900 dark:hover:text-purple-200 text-slate-600 dark:text-slate-300 transition-colors border border-slate-200/60 dark:border-white/10 text-left cursor-pointer"
                >
                  + {q}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="text-[11px] font-extrabold text-slate-700 dark:text-slate-300 uppercase tracking-wider block">
              Follow-Up Details &amp; Notes
            </label>
            <textarea
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="E.g. Spoke to homeowner, answered questions regarding Owens Corning shingles warranty, callback on Thursday..."
              className="w-full p-2.5 rounded-xl border border-slate-300 dark:border-white/10 focus:border-purple-500 focus:ring-2 focus:ring-purple-200 dark:focus:ring-purple-900/50 outline-none text-xs text-slate-800 dark:text-white transition-all placeholder:text-slate-400 dark:placeholder:text-slate-500 bg-white dark:bg-white/5"
            />
          </div>

          <div className="p-3 rounded-xl modal-inner-tile bg-purple-50/80 dark:bg-purple-950/30 border border-purple-200/80 dark:border-purple-800/40 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Clock size={16} className="text-purple-600 dark:text-purple-400 shrink-0" />
              <div>
                <span className="font-bold text-purple-950 dark:text-purple-200 block">Resets 48-Hour Follow-Up Window</span>
                <span className="text-[10.5px] text-purple-700 dark:text-purple-300">
                  Next follow-up deadline will be <strong>{formattedNextDate}</strong>
                </span>
              </div>
            </div>
            <span className="text-xs font-black text-purple-700 dark:text-purple-300 px-2 py-0.5 bg-white dark:bg-white/10 rounded-md border border-purple-200 dark:border-purple-800/50">
              +48 Hours
            </span>
          </div>
        </div>

        <div className="shrink-0 p-4 bg-slate-50/60 dark:bg-slate-950/60 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between text-xs">
          <button
            type="button"
            onClick={onClose}
            disabled={isSaving}
            className="px-3 py-1.5 rounded-xl text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 font-bold transition-all cursor-pointer"
          >
            Cancel (Esc)
          </button>

          <button
            type="button"
            onClick={handleSubmit}
            disabled={isSaving}
            className="btn-alive-sheen px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-indigo-600 hover:from-purple-700 hover:to-indigo-700 text-white font-black shadow-md shadow-purple-500/25 flex items-center gap-1.5 transition-all cursor-pointer hover:scale-[1.02] active:scale-[0.98]"
          >
            {isSaving ? (
              <>
                <Loader2 size={14} className="animate-spin" />
                <span>Saving Follow-Up...</span>
              </>
            ) : (
              <>
                <CheckCircle2 size={14} />
                <span>Reset 48h SLA &amp; Save</span>
                <span className="text-[10px] text-white/70 font-normal hidden sm:inline">(⌘↵)</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
}
