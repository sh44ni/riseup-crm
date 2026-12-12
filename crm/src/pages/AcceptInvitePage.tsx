import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import {
  ShieldCheck,
  Mail,
  User,
  Phone,
  AlertCircle,
  ArrowRight,
  Camera,
  Sun,
  Moon,
  LogIn,
} from 'lucide-react';
import { api } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useTheme } from '@/context/ThemeContext';
import { BrandLogo } from '@/components/common/BrandLogo';
import { AcceptInviteSkeleton } from '@/components/auth/invite/AcceptInviteSkeleton';
import { InviteShowcaseColumn, type InvitationSummary } from '@/components/auth/invite/InviteShowcaseColumn';
import { InviteSmsConsentTile } from '@/components/auth/invite/InviteSmsConsentTile';
import { InviteWizardSteps } from '@/components/auth/invite/InviteWizardSteps';

interface PublicInviteApiPayload {
  ok?: boolean;
  verified?: boolean;
  invitation?: InvitationSummary & { name?: string; phone?: string };
}

interface ResendOtpApiPayload {
  invitation?: {
    invited_by?: string;
    primary_role?: string;
  };
}

export function AcceptInvitePage() {
  const [searchParams] = useSearchParams();
  const urlToken = searchParams.get('token');
  const urlEmail = searchParams.get('email');
  const navigate = useNavigate();
  const { setSessionUser } = useAuth();
  const { isDark, toggleTheme } = useTheme();

  const [isLoading, setIsLoading] = useState(Boolean(urlToken));
  const [inviteToken, setInviteToken] = useState<string | null>(urlToken);
  const [invitation, setInvitation] = useState<InvitationSummary | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [isEmailVerified, setIsEmailVerified] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [resendLoading, setResendLoading] = useState(false);
  const [resendCountdown, setResendCountdown] = useState(0);
  const [resendSuccessMessage, setResendSuccessMessage] = useState<string | null>(null);

  const [step, setStep] = useState(1);
  const [formError, setFormError] = useState<string | null>(null);

  const [email, setEmail] = useState(urlEmail || '');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [smsOperationalConsent, setSmsOperationalConsent] = useState(false);
  const [smsAutomatedConsent, setSmsAutomatedConsent] = useState(false);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [avatarFile, setAvatarFile] = useState<File | null>(null);
  const [avatarPreview, setAvatarPreview] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (resendCountdown <= 0) return;
    const timer = setInterval(() => {
      setResendCountdown((prev) => prev - 1);
    }, 1000);
    return () => clearInterval(timer);
  }, [resendCountdown]);

  useEffect(() => {
    if (!urlToken) {
      setIsLoading(false);
      return;
    }

    const verifyToken = async () => {
      try {
        const res = (await api.getPublicInvitation(urlToken)) as PublicInviteApiPayload;
        if (res.ok && res.invitation) {
          setInvitation(res.invitation);
          setEmail(res.invitation.email || '');
          if (res.invitation.name) setName(res.invitation.name);
          if (res.invitation.phone) setPhone(res.invitation.phone);
          if (res.verified) setIsEmailVerified(true);
        } else {
          setLoadError('Invalid invitation link.');
        }
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Invitation link is invalid or has expired.';
        setLoadError(msg);
      } finally {
        setIsLoading(false);
      }
    };

    verifyToken();
  }, [urlToken]);

  useEffect(() => {
    return () => {
      if (avatarPreview) {
        URL.revokeObjectURL(avatarPreview);
      }
    };
  }, [avatarPreview]);

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAvatarFile(file);
      setAvatarPreview((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return URL.createObjectURL(file);
      });
    }
  };

  const handleNextToStep2 = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setFormError('Please enter the email address where you received your team invitation.');
      return;
    }
    if (!name.trim()) {
      setFormError('Please enter your full name.');
      return;
    }
    setFormError(null);
    setStep(2);
  };

  const completeAccountActivation = async (activeToken: string) => {
    const res = await api.acceptPublicInvitation(activeToken, {
      name: name.trim(),
      password,
      phone: phone.trim() || undefined,
      sms_opt_in: smsOperationalConsent || smsAutomatedConsent,
    });

    if (res.ok && res.token && res.user) {
      api.setToken(res.token);
      if (avatarFile) {
        try {
          await api.uploadAvatar(avatarFile);
        } catch (uploadErr) {
          console.error('Failed to upload avatar', uploadErr);
        }
      }
      setSessionUser(res.token, res.user);
      setStep(4);
    } else {
      throw new Error('Failed to activate account.');
    }
  };

  const handleStep2Submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (password.length < 6) {
      setFormError('Password must be at least 6 characters long.');
      return;
    }
    if (password !== confirmPassword) {
      setFormError('Passwords do not match. Please verify.');
      return;
    }

    const cleanEmail = email.trim().toLowerCase();
    setIsSubmitting(true);
    setFormError(null);

    try {
      if (isEmailVerified && inviteToken) {
        await completeAccountActivation(inviteToken);
        return;
      }

      const otpDispatch = (await api.resendOtp(cleanEmail)) as ResendOtpApiPayload;
      if (otpDispatch?.invitation) {
        setInvitation((prev) => ({
          email: cleanEmail,
          invited_by: otpDispatch.invitation?.invited_by || prev?.invited_by || 'Rise Up Roofing Team',
          roles: prev?.roles || [],
          primary_role: otpDispatch.invitation?.primary_role || prev?.primary_role || 'Team Member',
        }));
      }
      setResendCountdown(60);
      setOtpError(null);
      setOtpCode('');
      setStep(3);
    } catch (err: unknown) {
      const msg =
        err instanceof Error
          ? err.message
          : 'No pending invitation was found for this email address. Please verify your invited email.';
      setFormError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifyOtpAndActivate = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim().toLowerCase();
    const cleanOtp = otpCode.trim();
    if (!cleanOtp || cleanOtp.length < 6) {
      setOtpError('Please enter the 6-digit confirmation code sent to your email.');
      return;
    }

    setOtpError(null);
    setOtpLoading(true);
    try {
      const verifyRes = await api.verifyOtp(cleanEmail, cleanOtp);
      if (!verifyRes || !verifyRes.token) {
        throw new Error('Verification succeeded, but no invitation token was returned.');
      }
      setInviteToken(verifyRes.token);
      setIsEmailVerified(true);
      await completeAccountActivation(verifyRes.token);
    } catch (err: unknown) {
      setOtpError(err instanceof Error ? err.message : 'Invalid or expired confirmation code.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleResendOtp = async () => {
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || resendCountdown > 0 || resendLoading) return;
    setResendLoading(true);
    setOtpError(null);
    try {
      await api.resendOtp(cleanEmail);
      setResendSuccessMessage('A fresh 6-digit code has been emailed to you.');
      setResendCountdown(60);
      setTimeout(() => setResendSuccessMessage(null), 5000);
    } catch (err: unknown) {
      setOtpError(err instanceof Error ? err.message : 'Failed to resend code. Please try again.');
    } finally {
      setResendLoading(false);
    }
  };

  if (isLoading) {
    return <AcceptInviteSkeleton />;
  }

  return (
    <div className="h-screen w-full overflow-y-auto overflow-x-hidden kanban-column-scroll light-glass-canvas dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between transition-colors duration-300 select-none">
      {/* Ambient background gradients */}
      <div className="fixed -top-32 left-[8%] w-[540px] h-[540px] bg-gradient-to-br from-sky-400/20 via-blue-400/10 to-transparent rounded-full blur-[110px] pointer-events-none" />
      <div className="fixed bottom-[-12%] right-[10%] w-[480px] h-[480px] bg-gradient-to-tl from-amber-300/15 via-sky-300/10 to-transparent rounded-full blur-[110px] pointer-events-none" />

      {/* Hidden Avatar Input */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleAvatarChange}
        accept="image/*"
        className="hidden"
      />

      {/* Top Glass Header */}
      <header className="relative z-20 w-full border-b border-slate-200/60 dark:border-white/10 backdrop-blur-md shrink-0">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <BrandLogo size="md" themeMode={isDark ? 'dark' : 'light'} />
            <div className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold bg-sky-500/10 dark:bg-sky-400/15 text-sky-700 dark:text-sky-300 border border-sky-500/25">
              <ShieldCheck size={13} className="text-sky-500" />
              <span>Employee Account Activation</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={(e) => toggleTheme(e)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-full border text-xs font-semibold bg-white/80 dark:bg-slate-900/80 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:border-sky-400 transition-all"
              title="Toggle Light / Dark theme"
            >
              {isDark ? <Sun size={13} className="text-amber-400" /> : <Moon size={13} className="text-sky-600" />}
              <span className="hidden sm:inline">{isDark ? 'Coastal Light' : 'Obsidian Dark'}</span>
            </button>

            <Link
              to="/login"
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-full text-xs font-bold bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:opacity-90 transition-all"
            >
              <LogIn size={13} />
              <span>Sign In</span>
            </Link>
          </div>
        </div>
      </header>

      {/* Main Content Area (my-auto prevents top clipping on short viewports) */}
      <main className="relative z-10 w-full max-w-5xl mx-auto my-auto px-4 sm:px-6 py-5">
        {loadError ? (
          <div className="max-w-md mx-auto modal-glass-shell rounded-3xl p-8 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 flex items-center justify-center mx-auto">
              <AlertCircle size={24} />
            </div>
            <div className="space-y-1">
              <h3 className="text-base font-black text-slate-900 dark:text-white">Invitation Unavailable</h3>
              <p className="text-xs text-slate-600 dark:text-slate-400">{loadError}</p>
            </div>
            <button
              onClick={() => {
                setLoadError(null);
                setInviteToken(null);
                navigate('/accept-invite', { replace: true });
              }}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-brand-600 to-sky-500 text-xs font-bold text-white shadow-md btn-alive-sheen"
            >
              Sign Up With Invited Email Instead
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
            <InviteShowcaseColumn
              step={step}
              name={name}
              email={email}
              phone={phone}
              avatarPreview={avatarPreview}
              invitation={invitation}
              isEmailVerified={isEmailVerified}
              onTriggerAvatarUpload={() => fileInputRef.current?.click()}
            />

            <div className="lg:col-span-7 modal-glass-shell rounded-3xl p-5 sm:p-7 flex flex-col justify-between">
              {formError && (
                <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold flex items-center gap-2">
                  <AlertCircle size={15} className="shrink-0 text-rose-500" />
                  <span>{formError}</span>
                </div>
              )}

              {step === 1 ? (
                <form onSubmit={handleNextToStep2} className="space-y-4 animate-in fade-in duration-300">
                  {/* Card Header + Compact Photo Button */}
                  <div className="flex items-center justify-between gap-3 pb-2 border-b border-slate-200/60 dark:border-white/10">
                    <div>
                      <h1 className="text-lg sm:text-xl font-black text-slate-900 dark:text-white tracking-tight">
                        Complete Your Team Invitation
                      </h1>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Enter the exact work email where your Rise Up invitation was sent.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="px-3 py-2 rounded-xl modal-inner-tile text-[11px] font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 shrink-0"
                    >
                      <Camera size={14} className="text-sky-500" />
                      <span>{avatarPreview ? 'Change Photo' : 'Add Photo'}</span>
                    </button>
                  </div>

                  {/* Form Inputs */}
                  <div className="space-y-3.5">
                    <div>
                      <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                        Invited Work Email *
                      </label>
                      <div className="relative">
                        <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                        <input
                          type="email"
                          required
                          value={email}
                          disabled={Boolean(urlToken && invitation?.email)}
                          onChange={(e) => {
                            setEmail(e.target.value);
                            if (formError) setFormError(null);
                          }}
                          placeholder="Enter the email that received the invite"
                          className="w-full pl-10 pr-4 py-2.5 rounded-xl recessed-glass-input disabled:opacity-60 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                          Your Full Name *
                        </label>
                        <div className="relative">
                          <User size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="text"
                            required
                            value={name}
                            onChange={(e) => {
                              setName(e.target.value);
                              if (formError) setFormError(null);
                            }}
                            placeholder="e.g. Marc Sarellano"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl recessed-glass-input text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-1">
                          Phone Number <span className="text-slate-400 font-normal">(Optional)</span>
                        </label>
                        <div className="relative">
                          <Phone size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                          <input
                            type="tel"
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            placeholder="(760) 555-0199"
                            className="w-full pl-10 pr-4 py-2.5 rounded-xl recessed-glass-input text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none"
                          />
                        </div>
                      </div>
                    </div>

                    <InviteSmsConsentTile
                      smsOperationalConsent={smsOperationalConsent}
                      onOperationalChange={setSmsOperationalConsent}
                      smsAutomatedConsent={smsAutomatedConsent}
                      onAutomatedChange={setSmsAutomatedConsent}
                    />

                    <button
                      type="submit"
                      className="w-full py-3.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-brand-600 via-sky-500 to-sky-400 hover:opacity-95 shadow-lg shadow-sky-500/25 transition-all flex items-center justify-center gap-2 btn-alive-sheen"
                    >
                      <span>Continue to Security</span>
                      <ArrowRight size={15} />
                    </button>
                  </div>
                </form>
              ) : (
                <InviteWizardSteps
                  step={step}
                  setStep={setStep}
                  email={email}
                  name={name}
                  password={password}
                  setPassword={setPassword}
                  confirmPassword={confirmPassword}
                  setConfirmPassword={setConfirmPassword}
                  showPassword={showPassword}
                  setShowPassword={setShowPassword}
                  showConfirmPassword={showConfirmPassword}
                  setShowConfirmPassword={setShowConfirmPassword}
                  smsOperationalConsent={smsOperationalConsent}
                  setSmsOperationalConsent={setSmsOperationalConsent}
                  smsAutomatedConsent={smsAutomatedConsent}
                  setSmsAutomatedConsent={setSmsAutomatedConsent}
                  isSubmitting={isSubmitting}
                  isEmailVerified={isEmailVerified}
                  inviteToken={inviteToken}
                  invitation={invitation}
                  onStep2Submit={handleStep2Submit}
                  onClearFormError={() => setFormError(null)}
                  otpCode={otpCode}
                  setOtpCode={setOtpCode}
                  otpError={otpError}
                  setOtpError={setOtpError}
                  otpLoading={otpLoading}
                  resendLoading={resendLoading}
                  resendCountdown={resendCountdown}
                  resendSuccessMessage={resendSuccessMessage}
                  onVerifyOtp={handleVerifyOtpAndActivate}
                  onResendOtp={handleResendOtp}
                  onOpenApp={() => {
                    window.location.href = '/';
                  }}
                />
              )}
            </div>
          </div>
        )}
      </main>

      {/* Compact Footer */}
      <footer className="relative z-10 w-full py-3 px-6 text-center text-[11px] font-medium text-slate-500 dark:text-slate-400 shrink-0">
        <span>Rise Up Roofing &amp; Construction</span>
        <span className="mx-2 text-slate-300 dark:text-slate-700">•</span>
        <Link to="/sms-privacy-policy" className="text-sky-600 dark:text-sky-400 hover:underline">
          Internal Employee SMS Privacy Policy
        </Link>
      </footer>
    </div>
  );
}
