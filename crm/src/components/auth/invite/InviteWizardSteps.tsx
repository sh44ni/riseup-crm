import React from 'react';
import {
  ShieldCheck,
  Check,
  Lock,
  AlertCircle,
  ArrowRight,
  Sparkles,
  RotateCcw,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { InviteSmsConsentTile } from './InviteSmsConsentTile';
import type { InvitationSummary } from './InviteShowcaseColumn';

export interface InviteWizardStepsProps {
  step: number;
  setStep: (step: number) => void;
  email: string;
  name: string;
  password: string;
  setPassword: (val: string) => void;
  confirmPassword: string;
  setConfirmPassword: (val: string) => void;
  showPassword: boolean;
  setShowPassword: (val: boolean) => void;
  showConfirmPassword: boolean;
  setShowConfirmPassword: (val: boolean) => void;
  smsOperationalConsent: boolean;
  setSmsOperationalConsent: (val: boolean) => void;
  smsAutomatedConsent: boolean;
  setSmsAutomatedConsent: (val: boolean) => void;
  isSubmitting: boolean;
  isEmailVerified: boolean;
  inviteToken: string | null;
  invitation: InvitationSummary | null;
  onStep2Submit: (e: React.FormEvent) => void;
  onClearFormError: () => void;
  otpCode: string;
  setOtpCode: (val: string) => void;
  otpError: string | null;
  setOtpError: (val: string | null) => void;
  otpLoading: boolean;
  resendLoading: boolean;
  resendCountdown: number;
  resendSuccessMessage: string | null;
  onVerifyOtp: (e: React.FormEvent) => void;
  onResendOtp: () => void;
  onOpenApp: () => void;
}

export function InviteWizardSteps({
  step,
  setStep,
  email,
  name,
  password,
  setPassword,
  confirmPassword,
  setConfirmPassword,
  showPassword,
  setShowPassword,
  showConfirmPassword,
  setShowConfirmPassword,
  smsOperationalConsent,
  setSmsOperationalConsent,
  smsAutomatedConsent,
  setSmsAutomatedConsent,
  isSubmitting,
  isEmailVerified,
  inviteToken,
  invitation,
  onStep2Submit,
  onClearFormError,
  otpCode,
  setOtpCode,
  otpError,
  setOtpError,
  otpLoading,
  resendLoading,
  resendCountdown,
  resendSuccessMessage,
  onVerifyOtp,
  onResendOtp,
  onOpenApp,
}: InviteWizardStepsProps) {
  const hasMinLength = password.length >= 6;
  const passwordsMatch = Boolean(password && confirmPassword && password === confirmPassword);

  if (step === 2) {
    return (
      <form
        onSubmit={onStep2Submit}
        className="space-y-4 animate-in fade-in slide-in-from-right-4 duration-300"
      >
        <div className="space-y-1">
          <h2 className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
            Secure Your Workspace Account
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Create a strong password for{' '}
            <strong className="text-slate-800 dark:text-slate-200 font-mono">{email}</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Create Password *
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showPassword ? 'text' : 'password'}
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="At least 6 characters"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl recessed-glass-input text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1.5">
              Confirm Password *
            </label>
            <div className="relative">
              <Lock size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type={showConfirmPassword ? 'text' : 'password'}
                required
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repeat password"
                className="w-full pl-10 pr-10 py-2.5 rounded-xl recessed-glass-input text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 transition-colors"
              >
                {showConfirmPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
          </div>
        </div>

        {/* Password Requirements Checklist */}
        <div className="modal-inner-tile p-3 rounded-xl flex flex-wrap items-center gap-4">
          <div
            className={`flex items-center gap-2 text-xs font-semibold ${
              hasMinLength ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {hasMinLength ? (
              <Check size={14} className="shrink-0" />
            ) : (
              <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
            )}
            <span>At least 6 characters</span>
          </div>
          <div
            className={`flex items-center gap-2 text-xs font-semibold ${
              passwordsMatch ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-500 dark:text-slate-400'
            }`}
          >
            {passwordsMatch ? (
              <Check size={14} className="shrink-0" />
            ) : (
              <div className="w-3.5 h-3.5 rounded-full border border-slate-300 dark:border-slate-600 shrink-0" />
            )}
            <span>Passwords match</span>
          </div>
        </div>

        <InviteSmsConsentTile
          smsOperationalConsent={smsOperationalConsent}
          onOperationalChange={setSmsOperationalConsent}
          smsAutomatedConsent={smsAutomatedConsent}
          onAutomatedChange={setSmsAutomatedConsent}
        />

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            onClick={() => {
              onClearFormError();
              setStep(1);
            }}
            disabled={isSubmitting}
            className="px-5 py-3 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-200/70 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors disabled:opacity-50"
          >
            Back
          </button>
          <button
            type="submit"
            disabled={isSubmitting || !hasMinLength || !passwordsMatch}
            className="flex-1 py-3 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-brand-600 via-sky-500 to-sky-400 hover:opacity-95 shadow-lg shadow-sky-500/25 transition-all flex items-center justify-center gap-2 btn-alive-sheen disabled:opacity-50 disabled:grayscale"
          >
            {isSubmitting ? (
              <>
                <RotateCcw size={15} className="animate-spin" />
                <span>Sending Verification Code...</span>
              </>
            ) : isEmailVerified && inviteToken ? (
              <>
                <span>Create Account</span>
                <Sparkles size={15} />
              </>
            ) : (
              <>
                <span>Verify Email &amp; Continue</span>
                <ArrowRight size={15} />
              </>
            )}
          </button>
        </div>
      </form>
    );
  }

  if (step === 3) {
    return (
      <div className="space-y-5 animate-in fade-in slide-in-from-right-4 duration-300">
        <div className="text-center space-y-1.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-brand-600 to-sky-400 flex items-center justify-center text-white shadow-md shadow-sky-600/20 mx-auto mb-2">
            <ShieldCheck size={24} />
          </div>
          <h2 className="text-xl font-black text-slate-900 dark:text-white">Confirm Your Invited Email</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed max-w-sm mx-auto">
            We sent a 6-digit verification code to{' '}
            <strong className="text-slate-900 dark:text-white font-semibold font-mono">
              {email.trim().toLowerCase()}
            </strong>
            . Enter it below to finish activating your account.
          </p>
        </div>

        {otpError && (
          <div className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-start gap-2.5">
            <AlertCircle size={15} className="shrink-0 mt-0.5 text-rose-500" />
            <span className="flex-1">{otpError}</span>
          </div>
        )}

        {resendSuccessMessage && (
          <div className="p-3.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs font-semibold flex items-center gap-2">
            <CheckCircle2 size={15} className="text-emerald-500 shrink-0" />
            <span>{resendSuccessMessage}</span>
          </div>
        )}

        <form onSubmit={onVerifyOtp} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-2 text-center">
              6-Digit Verification Code
            </label>
            <input
              type="text"
              inputMode="numeric"
              autoFocus
              maxLength={6}
              value={otpCode}
              onChange={(e) => {
                const val = e.target.value.replace(/\D/g, '').slice(0, 6);
                setOtpCode(val);
                if (otpError) setOtpError(null);
              }}
              placeholder="• • • • • •"
              className="w-full py-3.5 text-center text-2xl font-mono font-bold tracking-[0.4em] rounded-xl recessed-glass-input text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
            />
          </div>

          <div className="flex gap-3">
            <button
              type="button"
              onClick={() => setStep(2)}
              disabled={otpLoading}
              className="px-5 py-3.5 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-200/70 dark:bg-white/10 hover:bg-slate-200 dark:hover:bg-white/15 transition-colors disabled:opacity-50"
            >
              Back
            </button>
            <button
              type="submit"
              disabled={otpLoading || otpCode.trim().length < 6}
              className="flex-1 py-3.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-brand-600 via-sky-500 to-sky-400 hover:opacity-95 shadow-lg shadow-sky-500/25 transition-all flex items-center justify-center gap-2 btn-alive-sheen disabled:opacity-50 disabled:grayscale"
            >
              {otpLoading ? (
                <>
                  <RotateCcw size={15} className="animate-spin" />
                  <span>Activating Account...</span>
                </>
              ) : (
                <>
                  <span>Verify &amp; Create Account</span>
                  <Sparkles size={15} />
                </>
              )}
            </button>
          </div>
        </form>

        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 flex items-center justify-between text-xs">
          <span className="text-slate-500 dark:text-slate-400">Didn&apos;t receive the code?</span>
          <button
            type="button"
            onClick={onResendOtp}
            disabled={resendCountdown > 0 || resendLoading}
            className="font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 disabled:text-slate-400 transition-colors"
          >
            {resendLoading
              ? 'Sending...'
              : resendCountdown > 0
                ? `Resend in ${resendCountdown}s`
                : 'Resend Code'}
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="text-center space-y-5 py-4 animate-in zoom-in-95 duration-300">
      <div className="relative mx-auto w-20 h-20">
        <div className="absolute inset-0 bg-emerald-400 rounded-full animate-ping opacity-20" />
        <div className="relative w-full h-full bg-emerald-500/15 rounded-full flex items-center justify-center border-2 border-emerald-500/40 shadow-xl shadow-emerald-500/20">
          <Check size={36} className="text-emerald-500" />
        </div>
      </div>

      <div className="space-y-1.5">
        <h2 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
          Welcome to Rise Up Roofing!
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Your employee workspace account is active and ready for dispatch.
        </p>
      </div>

      <div className="inline-flex items-center gap-3 p-3.5 rounded-2xl modal-inner-tile mx-auto text-left min-w-[220px]">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-tr from-brand-600 to-sky-500 flex items-center justify-center font-black text-white text-sm shrink-0 shadow-sm">
          {name ? name.charAt(0).toUpperCase() : 'R'}
        </div>
        <div>
          <div className="font-bold text-slate-900 dark:text-white text-sm">{name}</div>
          <div className="text-[10px] font-bold text-sky-600 dark:text-sky-400 uppercase tracking-wider">
            {invitation?.primary_role || 'Team Member'}
          </div>
        </div>
      </div>

      <div className="pt-2 space-y-2.5">
        <button
          onClick={onOpenApp}
          className="w-full py-3.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-brand-600 via-sky-500 to-sky-400 hover:shadow-lg hover:shadow-sky-500/25 transition-all flex items-center justify-center gap-2 btn-alive-sheen"
        >
          <span>Launch Rise Up CRM</span>
          <ArrowRight size={15} />
        </button>
      </div>
    </div>
  );
}
