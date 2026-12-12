import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { MessageSquare, ExternalLink, ChevronDown, CheckCircle2 } from 'lucide-react';

export interface InviteSmsConsentTileProps {
  smsOperationalConsent: boolean;
  onOperationalChange: (checked: boolean) => void;
  smsAutomatedConsent: boolean;
  onAutomatedChange: (checked: boolean) => void;
}

export function InviteSmsConsentTile({
  smsOperationalConsent,
  onOperationalChange,
  smsAutomatedConsent,
  onAutomatedChange,
}: InviteSmsConsentTileProps) {
  const [expanded, setExpanded] = useState(false);
  const bothChecked = smsOperationalConsent && smsAutomatedConsent;

  const handleToggleAll = () => {
    const next = !bothChecked;
    onOperationalChange(next);
    onAutomatedChange(next);
  };

  return (
    <div className="modal-inner-tile rounded-2xl p-3.5 space-y-2.5 transition-all">
      {/* Header Row */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-sky-500/10 dark:bg-sky-400/10 border border-sky-500/20 flex items-center justify-center text-sky-600 dark:text-sky-400 shrink-0">
            <MessageSquare size={13} />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-xs font-bold text-slate-800 dark:text-slate-100">
                SMS Operational Notifications
              </span>
              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-slate-300">
                Optional
              </span>
            </div>
            <p className="text-[10px] text-slate-500 dark:text-slate-400">
              Instant dispatch alerts, lead assignments &amp; urgent field updates
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleToggleAll}
            className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border transition-all inline-flex items-center gap-1 ${
              bothChecked
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-white/70 dark:bg-white/5 border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300 hover:border-sky-400'
            }`}
          >
            <CheckCircle2 size={11} className={bothChecked ? 'text-emerald-500' : 'text-slate-400'} />
            <span>{bothChecked ? 'Opted In' : 'Select Both'}</span>
          </button>
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-200/50 dark:hover:bg-white/10 transition-colors"
            title={expanded ? 'Compact view' : 'Expand full disclosure'}
          >
            <ChevronDown
              size={14}
              className={`transition-transform duration-200 ${expanded ? 'rotate-180' : ''}`}
            />
          </button>
        </div>
      </div>

      {/* Scrollable / Expandable Consent Checkboxes (100% present in DOM for carrier compliance) */}
      <div
        className={`space-y-2.5 pr-1 transition-all ${
          expanded ? 'max-h-80' : 'max-h-32 overflow-y-auto kanban-column-scroll'
        }`}
      >
        {/* Consent Box 1: Pingram Digital Signup Form Disclosure */}
        <label className="flex items-start gap-2.5 p-2 rounded-xl bg-white/55 dark:bg-slate-900/40 border border-slate-200/70 dark:border-white/5 cursor-pointer group select-text">
          <input
            type="checkbox"
            checked={smsOperationalConsent}
            onChange={(e) => onOperationalChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-sky-600 focus:ring-sky-500 shrink-0"
          />
          <span className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-snug group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
            By providing your phone number, you agree to receive SMS internal operational notifications from
            Rise Up Roofing &amp; Construction. Message frequency may vary. Standard Message and Data Rates may
            apply. Reply STOP to opt out. Reply HELP for help. We will not share mobile information with third
            parties for promotional or marketing purposes.
          </span>
        </label>

        {/* Consent Box 2: Internal Employee SMS Privacy Policy Disclosure */}
        <label className="flex items-start gap-2.5 p-2 rounded-xl bg-white/55 dark:bg-slate-900/40 border border-slate-200/70 dark:border-white/5 cursor-pointer group select-text">
          <input
            type="checkbox"
            checked={smsAutomatedConsent}
            onChange={(e) => onAutomatedChange(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-slate-300 dark:border-slate-600 text-sky-600 focus:ring-sky-500 shrink-0"
          />
          <span className="text-[10.5px] text-slate-600 dark:text-slate-300 leading-snug group-hover:text-slate-900 dark:group-hover:text-white transition-colors">
            By opting in, I agree to receive automated internal SMS notifications from Rise Up Roofing &amp;
            Construction, including new lead alerts, lead assignments, follow-up reminders, and urgent
            operational notifications. Message frequency may vary. Message and data rates may apply. Reply STOP
            to opt out or HELP for help. My mobile information and SMS consent will not be shared with third
            parties for promotional or marketing purposes.
          </span>
        </label>
      </div>

      {/* Footer Compliance Bar */}
      <div className="pt-1.5 border-t border-slate-200/60 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[10px]">
        <span className="text-slate-500 dark:text-slate-400">
          Optional — not required to activate your CRM account.
        </span>
        <Link
          to="/sms-privacy-policy"
          target="_blank"
          rel="noopener noreferrer"
          className="font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 inline-flex items-center gap-1 underline underline-offset-2"
        >
          <span>Internal Employee SMS Privacy Policy</span>
          <ExternalLink size={10} />
        </Link>
      </div>
    </div>
  );
}
