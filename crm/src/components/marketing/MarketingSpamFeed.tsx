import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldAlert,
  Terminal,
  Globe,
  FileCode,
  X,
  RefreshCw,
  User,
  MessageSquare,
  Cpu,
} from 'lucide-react';
import type { SpamAttemptItem } from '@/types/marketingTypes';

interface MarketingSpamFeedProps {
  recentAttempts: SpamAttemptItem[];
  loading?: boolean;
  onRefresh?: () => void;
}

function formatTimeAgo(isoString: string): string {
  try {
    const d = new Date(isoString);
    const now = new Date();
    const diffSec = Math.floor((now.getTime() - d.getTime()) / 1000);

    if (diffSec < 10) return 'Just now';
    if (diffSec < 60) return `${diffSec}s ago`;
    const diffMin = Math.floor(diffSec / 60);
    if (diffMin < 60) return `${diffMin}m ago`;
    const diffHours = Math.floor(diffMin / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;

    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  } catch {
    return 'Recently';
  }
}

const REASON_BADGES: Record<string, { label: string; badgeClass: string }> = {
  honeypot: {
    label: '🪤 Honeypot Decoy',
    badgeClass: 'bg-amber-100 dark:bg-amber-950/70 text-amber-800 dark:text-amber-300 border-amber-300 dark:border-amber-700/60',
  },
  speed_trap: {
    label: '⚡ Speed Trap',
    badgeClass: 'bg-sky-100 dark:bg-sky-950/70 text-sky-800 dark:text-sky-300 border-sky-300 dark:border-sky-700/60',
  },
  invalid_phone: {
    label: '📵 Invalid Phone',
    badgeClass: 'bg-indigo-100 dark:bg-indigo-950/70 text-indigo-800 dark:text-indigo-300 border-indigo-300 dark:border-indigo-700/60',
  },
  spam_content: {
    label: '🔍 B2B Solicitation',
    badgeClass: 'bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border-rose-300 dark:border-rose-700/60',
  },
  turnstile: {
    label: '🛡️ Turnstile Fail',
    badgeClass: 'bg-emerald-100 dark:bg-emerald-950/70 text-emerald-800 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700/60',
  },
};

const FIELD_LABELS: Record<string, string> = {
  fullName: 'Full Name',
  full_name: 'Full Name',
  name: 'Full Name',
  email: 'Email Address',
  phone: 'Phone Number',
  address: 'Street Address',
  city: 'City',
  state: 'State',
  zip: 'ZIP Code',
  zipCode: 'ZIP Code',
  zip_code: 'ZIP Code',
  serviceType: 'Service Type',
  service_type: 'Service Type',
  service: 'Service Type',
  subject: 'Subject',
  message: 'Inquiry Message',
  notes: 'Additional Notes',
  messages: 'Activity & Message Log',
  preferredContact: 'Preferred Contact Method',
  preferred_contact: 'Preferred Contact Method',
  formStartedAt: 'Form Opened At',
  form_started_at: 'Form Opened At',
  source_page: 'Source Page',
  sourcePage: 'Source Page',
  original_lead_id: 'Relocated From Lead',
  relocated_from_lead_id: 'Relocated From Lead',
  business_fax: 'Fax Honeypot Decoy',
  businessFax: 'Fax Honeypot Decoy',
  company_website: 'Website Honeypot Decoy',
  companyWebsite: 'Website Honeypot Decoy',
  contact_secondary_email: 'Secondary Email Decoy',
  secondary_email: 'Secondary Email Decoy',
  honeypot: 'Primary Honeypot Decoy',
};

const HONEYPOT_KEYS = new Set([
  'business_fax',
  'businessFax',
  'company_website',
  'companyWebsite',
  'contact_secondary_email',
  'secondary_email',
  'honeypot',
]);

export function humanizeFieldKey(key: string): string {
  if (FIELD_LABELS[key]) return FIELD_LABELS[key];
  return key
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase())
    .trim();
}

export function isMissingPayloadValue(value: unknown): boolean {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string' && value.trim() === '') return true;
  if (Array.isArray(value) && value.length === 0) return true;
  return false;
}

export function formatPayloadValue(key: string, value: unknown, submittedAt?: string): string {
  if (isMissingPayloadValue(value)) return '';

  if (key === 'formStartedAt' || key === 'form_started_at') {
    const num = Number(value);
    if (!Number.isNaN(num) && num > 0) {
      const ms = num < 1e11 ? num * 1000 : num;
      const dateStr = new Date(ms).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        second: '2-digit',
      });
      if (submittedAt) {
        const subMs = new Date(submittedAt).getTime();
        const diffSec = (subMs - ms) / 1000;
        if (!Number.isNaN(diffSec) && diffSec >= 0 && diffSec < 86400) {
          return `${dateStr} (${diffSec.toFixed(1)}s fill time)`;
        }
      }
      return dateStr;
    }
  }

  if (key === 'original_lead_id' || key === 'relocated_from_lead_id') {
    return `Lead #${value}`;
  }

  if (key === 'serviceType' || key === 'service_type' || key === 'preferredContact') {
    const s = String(value).trim();
    return s.charAt(0).toUpperCase() + s.slice(1);
  }

  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }

  if (Array.isArray(value)) {
    return value
      .map((item) => (typeof item === 'object' ? JSON.stringify(item) : String(item)))
      .join('\n\n');
  }

  if (typeof value === 'object') {
    return JSON.stringify(value, null, 2);
  }

  return String(value).trim();
}

export function formatBlockDetail(detail?: string | null): string {
  if (!detail) return 'Blocked by security policy';
  if (detail.startsWith('spam_phrase_matched_')) {
    return `Matched spam pattern: "${detail.replace('spam_phrase_matched_', '')}"`;
  }
  if (detail.startsWith('spam_email_domain_')) {
    return `Blocked sender domain: ${detail.replace('spam_email_domain_', '')}`;
  }
  if (detail.startsWith('invalid_nanp_phone_')) {
    return `Invalid US/NANP phone: ${detail.replace('invalid_nanp_phone_', '')}`;
  }
  if (detail.startsWith('speed_trap_triggered_')) {
    return `Submitted too fast (${detail.replace('speed_trap_triggered_', '')})`;
  }
  return detail.replace(/_/g, ' ');
}

interface PayloadFieldTileProps {
  label: string;
  value: unknown;
  fieldKey: string;
  submittedAt?: string;
  fullWidth?: boolean;
  isHoneypot?: boolean;
}

const PayloadFieldTile: React.FC<PayloadFieldTileProps> = ({
  label,
  value,
  fieldKey,
  submittedAt,
  fullWidth = false,
  isHoneypot = false,
}) => {
  const missing = isMissingPayloadValue(value);
  const formatted = formatPayloadValue(fieldKey, value, submittedAt);

  return (
    <div
      className={`rounded-xl p-3 min-w-0 border transition-colors ${
        fullWidth ? 'col-span-1 sm:col-span-2' : ''
      } ${
        missing
          ? 'bg-slate-50/60 dark:bg-slate-900/30 border-dashed border-slate-200/80 dark:border-white/10'
          : isHoneypot
          ? 'bg-rose-50/70 dark:bg-rose-950/30 border-rose-300 dark:border-rose-800/60'
          : 'bg-white/90 dark:bg-slate-900/70 border-slate-200/90 dark:border-white/10 shadow-2xs'
      }`}
    >
      <div className="flex items-center justify-between gap-2 mb-1">
        <span className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          {label}
        </span>
        {missing ? (
          <span className="px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400 text-[9.5px] font-semibold italic">
            Missing
          </span>
        ) : isHoneypot ? (
          <span className="px-1.5 py-0.5 rounded bg-rose-200/80 dark:bg-rose-900/70 text-rose-800 dark:text-rose-200 text-[9.5px] font-bold">
            Decoy Triggered
          </span>
        ) : null}
      </div>

      {missing ? (
        <div className="text-xs text-slate-400 dark:text-slate-500 italic">
          {isHoneypot ? 'Empty (Decoy untouched)' : 'Not provided'}
        </div>
      ) : (
        <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 whitespace-pre-wrap break-words [overflow-wrap:anywhere] leading-relaxed">
          {formatted}
        </div>
      )}
    </div>
  );
};

export const MarketingSpamFeed: React.FC<MarketingSpamFeedProps> = ({
  recentAttempts,
  loading,
  onRefresh,
}) => {
  const [selectedAttempt, setSelectedAttempt] = useState<SpamAttemptItem | null>(null);
  const [filterReason, setFilterReason] = useState<string>('all');

  const filtered = recentAttempts.filter((item) => {
    if (filterReason === 'all') return true;
    return item.block_reason === filterReason;
  });

  const renderSnapshotSections = (attempt: SpamAttemptItem) => {
    const snap = attempt.payload_snapshot || {};
    const usedKeys = new Set<string>();

    const takeValue = (...keys: string[]) => {
      for (const k of keys) {
        if (k in snap) {
          usedKeys.add(k);
          return { key: k, value: snap[k] };
        }
      }
      usedKeys.add(keys[0]);
      return { key: keys[0], value: undefined };
    };

    const nameField = takeValue('fullName', 'full_name', 'name');
    const emailField = takeValue('email');
    const phoneField = takeValue('phone');
    const addressField = takeValue('address');
    const cityField = takeValue('city');
    const stateField = takeValue('state');
    const zipField = takeValue('zip', 'zipCode', 'zip_code');

    const serviceField = takeValue('serviceType', 'service_type', 'service');
    const subjectField = takeValue('subject');
    const messageField = takeValue('message');
    const notesField = takeValue('notes');

    // Mark duplicate 'messages' array as used if 'message' is already populated
    if (!isMissingPayloadValue(messageField.value) && 'messages' in snap) {
      usedKeys.add('messages');
    }

    const startedAtField = takeValue('formStartedAt', 'form_started_at');
    const sourcePageField = takeValue('source_page', 'sourcePage');
    const relocatedLeadField = takeValue('original_lead_id', 'relocated_from_lead_id');

    const honeypotEntries = Array.from(HONEYPOT_KEYS)
      .filter((k) => k in snap)
      .map((k) => {
        usedKeys.add(k);
        return { key: k, label: humanizeFieldKey(k), value: snap[k] };
      });

    const extraEntries = Object.entries(snap).filter(([k]) => !usedKeys.has(k));

    const hasLocationExtras =
      !isMissingPayloadValue(cityField.value) ||
      !isMissingPayloadValue(stateField.value) ||
      !isMissingPayloadValue(zipField.value);

    return (
      <div className="space-y-4">
        {/* Group 1: Contact & Location Details */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <User size={13} className="text-sky-500" />
            <span>Contact &amp; Location Details</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <PayloadFieldTile
              label="Full Name"
              fieldKey={nameField.key}
              value={nameField.value}
            />
            <PayloadFieldTile
              label="Phone Number"
              fieldKey={phoneField.key}
              value={phoneField.value}
            />
            <PayloadFieldTile
              label="Email Address"
              fieldKey={emailField.key}
              value={emailField.value}
            />
            <PayloadFieldTile
              label="Street Address"
              fieldKey={addressField.key}
              value={addressField.value}
            />
            {hasLocationExtras && (
              <>
                <PayloadFieldTile
                  label="City"
                  fieldKey={cityField.key}
                  value={cityField.value}
                />
                <PayloadFieldTile
                  label="ZIP Code"
                  fieldKey={zipField.key}
                  value={zipField.value}
                />
              </>
            )}
          </div>
        </div>

        {/* Group 2: Inquiry & Message Content */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <MessageSquare size={13} className="text-indigo-500" />
            <span>Inquiry &amp; Message Content</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <PayloadFieldTile
              label="Service Type"
              fieldKey={serviceField.key}
              value={serviceField.value}
            />
            <PayloadFieldTile
              label="Subject"
              fieldKey={subjectField.key}
              value={subjectField.value}
            />
            <PayloadFieldTile
              label="Inquiry Message"
              fieldKey={messageField.key}
              value={messageField.value}
              fullWidth
            />
            {!isMissingPayloadValue(notesField.value) && (
              <PayloadFieldTile
                label="Additional Notes"
                fieldKey={notesField.key}
                value={notesField.value}
                fullWidth
              />
            )}
          </div>
        </div>

        {/* Group 3: Telemetry & Anti-Spam Signals */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
            <Cpu size={13} className="text-amber-500" />
            <span>Telemetry &amp; Security Signals</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <PayloadFieldTile
              label="Form Opened At"
              fieldKey={startedAtField.key}
              value={startedAtField.value}
              submittedAt={attempt.submitted_at}
            />
            <PayloadFieldTile
              label="Source / Referer Page"
              fieldKey={sourcePageField.key}
              value={sourcePageField.value ?? attempt.page_referer}
            />
            {!isMissingPayloadValue(relocatedLeadField.value) && (
              <PayloadFieldTile
                label="Relocated From Lead"
                fieldKey={relocatedLeadField.key}
                value={relocatedLeadField.value}
              />
            )}
            {honeypotEntries.map((hp) => (
              <PayloadFieldTile
                key={hp.key}
                label={hp.label}
                fieldKey={hp.key}
                value={hp.value}
                isHoneypot
              />
            ))}
          </div>
        </div>

        {/* Group 4: Any Additional Custom Fields */}
        {extraEntries.length > 0 && (
          <div className="space-y-2">
            <div className="flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-slate-600 dark:text-slate-300">
              <FileCode size={13} className="text-emerald-500" />
              <span>Additional Payload Fields</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {extraEntries.map(([k, val]) => (
                <PayloadFieldTile
                  key={k}
                  label={humanizeFieldKey(k)}
                  fieldKey={k}
                  value={val}
                  submittedAt={attempt.submitted_at}
                  fullWidth={typeof val === 'string' && val.length > 80}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="light-glass-panel glossy-sheen rounded-2xl p-4 shadow-sm space-y-3">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/10">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-rose-500/10 text-rose-600 dark:text-rose-400 flex items-center justify-center">
            <ShieldAlert size={15} />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              Real-time Bot Catch Log
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
              Inspect caught submissions in quarantine — safe and isolated from CRM database
            </p>
          </div>
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 flex-wrap">
          {['all', 'honeypot', 'speed_trap', 'invalid_phone', 'spam_content', 'turnstile'].map((key) => {
            const active = filterReason === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => setFilterReason(key)}
                className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition-all cursor-pointer ${
                  active
                    ? 'bg-slate-800 dark:bg-white text-white dark:text-slate-900 shadow-2xs'
                    : 'bg-white/60 dark:bg-slate-800/60 text-slate-600 dark:text-slate-400 hover:bg-white dark:hover:bg-slate-700'
                }`}
              >
                {key === 'all' ? 'All Catches' : key.replace('_', ' ')}
              </button>
            );
          })}
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              className="p-1 rounded-lg bg-white/70 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-white dark:hover:bg-slate-700 transition-colors"
              title="Refresh log"
            >
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
            </button>
          )}
        </div>
      </div>

      {/* Attempts List */}
      <div className="divide-y divide-slate-100 dark:divide-white/5 overflow-y-auto max-h-[380px] no-scrollbar pr-1">
        {filtered.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs font-medium space-y-1">
            <ShieldAlert size={20} className="mx-auto text-slate-300 dark:text-slate-600" />
            <div>No bot attacks recorded under this filter</div>
          </div>
        ) : (
          filtered.map((item) => {
            const badge = REASON_BADGES[item.block_reason] || {
              label: item.block_reason,
              badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
            };
            const snapName =
              item.payload_snapshot?.fullName ||
              item.payload_snapshot?.full_name ||
              item.payload_snapshot?.name;
            const snapEmail = item.payload_snapshot?.email;

            return (
              <div
                key={item.id}
                className="py-2.5 px-2 hover:bg-white/60 dark:hover:bg-slate-800/40 rounded-xl transition-colors flex items-start justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${badge.badgeClass}`}
                    >
                      {badge.label}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/5 text-[9.5px] font-bold text-slate-600 dark:text-slate-400 uppercase">
                      {item.form_type || 'form'}
                    </span>
                    {snapName && (
                      <span className="text-[11px] font-bold text-slate-700 dark:text-slate-200">
                        {String(snapName)}
                        {snapEmail ? ` (${String(snapEmail)})` : ''}
                      </span>
                    )}
                    <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium">
                      {formatTimeAgo(item.submitted_at)}
                    </span>
                  </div>

                  <div className="text-[11px] font-semibold text-slate-800 dark:text-slate-200 break-words">
                    {formatBlockDetail(item.block_detail)}
                  </div>

                  <div className="flex items-center gap-3 flex-wrap text-[10px] text-slate-400 dark:text-slate-500">
                    {item.ip_address && (
                      <span className="font-mono flex items-center gap-1">
                        <Terminal size={10} />
                        <span>IP: {item.ip_address}</span>
                      </span>
                    )}
                    {item.page_referer && (
                      <span className="break-all flex items-center gap-1">
                        <Globe size={10} />
                        <span>{item.page_referer}</span>
                      </span>
                    )}
                  </div>
                </div>

                {item.payload_snapshot && (
                  <button
                    type="button"
                    onClick={() => setSelectedAttempt(item)}
                    className="px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 text-[10px] font-bold shrink-0 transition-colors flex items-center gap-1 cursor-pointer"
                    title="Inspect intercepted payload snapshot"
                  >
                    <FileCode size={11} />
                    <span>Payload</span>
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {/* Reorganized Structured Payload Modal */}
      {selectedAttempt &&
        createPortal(
          <div
            className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md modal-backdrop-enter"
            onClick={() => setSelectedAttempt(null)}
          >
            <div
              className="relative w-full max-w-2xl max-h-[88vh] flex flex-col rounded-2xl modal-glass-shell modal-spring-enter p-5 space-y-4 overflow-hidden"
              onClick={(e) => e.stopPropagation()}
              role="dialog"
              aria-modal="true"
              aria-label="Quarantined Bot Payload Snapshot"
            >
              {/* Modal Header */}
              <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200 dark:border-white/10 shrink-0">
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <FileCode size={16} className="text-brand-600 dark:text-sky-400 shrink-0" />
                    <h4 className="text-sm font-black text-slate-900 dark:text-white">
                      Quarantined Bot Payload Snapshot
                    </h4>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[10px] font-black border ${
                        (REASON_BADGES[selectedAttempt.block_reason] || {
                          badgeClass: 'bg-slate-100 text-slate-700 border-slate-200',
                        }).badgeClass
                      }`}
                    >
                      {(REASON_BADGES[selectedAttempt.block_reason] || {
                        label: selectedAttempt.block_reason,
                      }).label}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {formatBlockDetail(selectedAttempt.block_detail)} • Intercepted{' '}
                    {new Date(selectedAttempt.submitted_at).toLocaleString('en-US', {
                      month: 'short',
                      day: 'numeric',
                      year: 'numeric',
                      hour: 'numeric',
                      minute: '2-digit',
                    })}
                    {selectedAttempt.ip_address ? ` • IP ${selectedAttempt.ip_address}` : ''}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedAttempt(null)}
                  className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-white shrink-0 cursor-pointer"
                  aria-label="Close payload modal"
                >
                  <X size={16} />
                </button>
              </div>

              {/* Scrollable Grouped Field View */}
              <div className="overflow-y-auto pr-1 space-y-4 flex-1 min-h-0">
                {renderSnapshotSections(selectedAttempt)}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
