import React from 'react';
import {
  Shield,
  ShieldCheck,
  Check,
  Mail,
  User,
  Phone,
  Camera,
  Sparkles,
  Lock,
  KeyRound,
  Building2,
} from 'lucide-react';
import { useCompany } from '@/context/CompanyContext';

export interface InvitationSummary {
  email: string;
  invited_by: string;
  roles: Array<{ id: number; name: string; description?: string }>;
  primary_role: string;
  expires_at?: string;
}

export interface InviteShowcaseColumnProps {
  step: number;
  name: string;
  email: string;
  phone: string;
  avatarPreview: string | null;
  invitation: InvitationSummary | null;
  isEmailVerified: boolean;
  onTriggerAvatarUpload: () => void;
}

const ONBOARDING_STEPS = [
  {
    id: 1,
    label: 'Profile & Identity',
    desc: 'Confirm your invited work email, name & photo',
    icon: User,
  },
  {
    id: 2,
    label: 'Security Credentials',
    desc: 'Create a strong password for your workspace',
    icon: Lock,
  },
  {
    id: 3,
    label: 'Inbox Verification',
    desc: 'Confirm the 6-digit code sent to your email',
    icon: KeyRound,
  },
  {
    id: 4,
    label: 'Workspace Activated',
    desc: 'Launch into Pipeline, Estimates & Dispatch',
    icon: Sparkles,
  },
];

export function InviteShowcaseColumn({
  step,
  name,
  email,
  phone,
  avatarPreview,
  invitation,
  isEmailVerified,
  onTriggerAvatarUpload,
}: InviteShowcaseColumnProps) {
  const { licenseNumber, city } = useCompany();

  const initials = name.trim()
    ? name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((part) => part.charAt(0).toUpperCase())
        .join('')
    : '';

  const roleLabel = invitation?.primary_role || 'Team Member';
  const invitedByLabel = invitation?.invited_by || 'Rise Up Command';

  return (
    <div className="lg:col-span-5 light-glass-panel glossy-sheen rounded-3xl p-5 sm:p-6 flex flex-col justify-between gap-5 relative overflow-hidden">
      {/* Decorative subtle glow inside panel */}
      <div className="absolute -top-20 -right-20 w-52 h-52 bg-sky-400/15 dark:bg-sky-500/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute -bottom-20 -left-20 w-52 h-52 bg-amber-400/15 dark:bg-amber-500/10 rounded-full blur-3xl pointer-events-none" />

      <div className="space-y-4 relative z-10">
        {/* Top Badge Header */}
        <div className="flex items-center justify-between gap-2">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-sky-500/10 dark:bg-sky-400/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
            <ShieldCheck size={13} className="text-sky-500" />
            <span>Team Onboarding Portal</span>
          </div>
          <span className="text-[10px] font-extrabold uppercase tracking-widest text-slate-400 dark:text-slate-500">
            Step {step} of 4
          </span>
        </div>

        {/* Live Interactive Employee Digital ID Card */}
        <div className="modal-inner-tile rounded-2xl p-4 space-y-3.5 relative overflow-hidden">
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 pb-2 border-b border-slate-200/60 dark:border-white/10">
            <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
              <Building2 size={12} className="text-sky-500" />
              <span>Digital Crew Credential</span>
            </span>
            <span className="font-mono text-[10px] text-sky-600 dark:text-sky-400">{licenseNumber}</span>
          </div>

          <div className="flex items-center gap-3.5">
            {/* Avatar Upload Trigger */}
            <button
              type="button"
              onClick={onTriggerAvatarUpload}
              className="w-16 h-16 rounded-2xl bg-gradient-to-tr from-brand-600 via-sky-500 to-amber-400 p-0.5 shadow-md shadow-sky-500/20 relative group shrink-0 transition-transform hover:scale-105"
              title="Click to upload profile photo"
            >
              <div className="w-full h-full rounded-[14px] bg-white dark:bg-slate-900 overflow-hidden flex items-center justify-center relative">
                {avatarPreview ? (
                  <img src={avatarPreview} alt="Profile preview" className="w-full h-full object-cover" />
                ) : initials ? (
                  <span className="text-xl font-black bg-gradient-to-br from-brand-600 to-sky-500 bg-clip-text text-transparent">
                    {initials}
                  </span>
                ) : (
                  <User size={26} className="text-slate-300 dark:text-slate-600" />
                )}
                <div className="absolute inset-0 bg-slate-950/60 flex flex-col items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity">
                  <Camera size={15} className="text-white" />
                  <span className="text-[8px] font-bold text-white uppercase tracking-wider mt-0.5">Photo</span>
                </div>
              </div>
            </button>

            <div className="min-w-0 flex-1 space-y-1">
              <div className="text-sm font-black text-slate-900 dark:text-white truncate">
                {name.trim() || 'Your Full Name'}
              </div>
              <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate flex items-center gap-1">
                <Mail size={11} className="text-sky-500 shrink-0" />
                <span className="truncate">{email.trim() || 'your.email@riseuprac.com'}</span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase tracking-wider bg-sky-500/15 text-sky-700 dark:text-sky-300 border border-sky-500/25 inline-flex items-center gap-1">
                  <Shield size={10} />
                  {roleLabel}
                </span>
                {phone.trim() && (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-semibold bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                    <Phone size={9} />
                    {phone.trim()}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Credential Metadata Bar */}
          <div className="pt-2.5 border-t border-slate-200/60 dark:border-white/10 grid grid-cols-2 gap-2 text-[10px]">
            <div className="px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
              <div className="text-slate-400 dark:text-slate-500 font-semibold">Invited By</div>
              <div className="font-bold text-slate-800 dark:text-slate-200 truncate">{invitedByLabel}</div>
            </div>
            <div className="px-2.5 py-1.5 rounded-xl bg-white/60 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/5">
              <div className="text-slate-400 dark:text-slate-500 font-semibold">Status</div>
              <div className="font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                <span>{step === 4 ? 'Active Member' : isEmailVerified ? 'Email Verified' : 'Invite Ready'}</span>
              </div>
            </div>
          </div>
        </div>

        {/* 4-Step Vertical Journey Tracker */}
        <div className="space-y-2">
          <div className="flex items-center justify-between text-[10px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500 px-1">
            <span>Activation Progress</span>
            <span className="text-sky-600 dark:text-sky-400">{Math.round(((step - 1) / 3) * 100)}% Complete</span>
          </div>

          <div className="space-y-1.5">
            {ONBOARDING_STEPS.map((s) => {
              const Icon = s.icon;
              const isActive = step === s.id;
              const isCompleted = step > s.id;

              return (
                <div
                  key={s.id}
                  className={`flex items-center gap-3 p-2.5 rounded-2xl border transition-all duration-300 ${
                    isActive
                      ? 'bg-white/90 dark:bg-slate-900/80 border-sky-400/60 dark:border-sky-500/40 shadow-sm'
                      : isCompleted
                        ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.08] border-emerald-500/25'
                        : 'bg-white/40 dark:bg-white/[0.02] border-slate-200/50 dark:border-white/5 opacity-65'
                  }`}
                >
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 transition-all ${
                      isActive
                        ? 'bg-gradient-to-br from-brand-600 to-sky-500 text-white shadow-md shadow-sky-500/25'
                        : isCompleted
                          ? 'bg-emerald-500 text-white shadow-sm shadow-emerald-500/20'
                          : 'bg-slate-200/70 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                    }`}
                  >
                    {isCompleted ? <Check size={15} /> : <Icon size={15} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`text-xs font-bold truncate ${
                          isActive
                            ? 'text-slate-900 dark:text-white'
                            : isCompleted
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {s.label}
                      </span>
                      {isActive && (
                        <span className="px-2 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider bg-sky-500/15 text-sky-600 dark:text-sky-300">
                          Current
                        </span>
                      )}
                    </div>
                    <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate">{s.desc}</p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom Security Footer */}
      <div className="relative z-10 pt-3 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1.5 font-semibold">
          <Lock size={12} className="text-sky-500" />
          <span>Role-Based Access Control</span>
        </span>
        <span className="font-medium">{city}, CA</span>
      </div>
    </div>
  );
}
