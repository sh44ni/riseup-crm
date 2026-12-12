'use client';

import { useRef, useState } from 'react';
import { AlertCircle, ArrowRight, CheckCircle2, Phone, RotateCw, ShieldCheck, X } from 'lucide-react';

import {
  BALLPARK_SERVICES,
  formatPhone,
  isValidEmail,
  isValidUsPhone,
  submitLead,
  type BallparkServiceId,
} from '@/lib/ballpark';
import { useLeadSubmission } from '@/lib/leadSubmission';
import {
  formatPantherLeadBrief,
  type PantherBallparkCard,
  type PantherRequestReceived,
  type PantherLeadPrefill,
} from '@/lib/panther/tools';
import { checkZip } from '@/lib/zip';
import { PHONE_HREF, PHONE_NUMBER } from '@/lib/utils';

interface PantherLeadCardProps {
  beforeSubmit?: () => Promise<void>;
  prefill: PantherLeadPrefill | null;
  ballpark: PantherBallparkCard | null;
  visionNotes: string[];
  onSuccess: (captured: PantherRequestReceived) => void;
  onClose: () => void;
}

export function PantherLeadCard({
  prefill,
  ballpark,
  visionNotes,
  onSuccess,
  onClose,
  beforeSubmit,
}: PantherLeadCardProps) {
  const [name, setName] = useState(prefill?.fullName || '');
  const [phone, setPhone] = useState(prefill?.phone || '');
  const [email, setEmail] = useState(prefill?.email || '');
  const [zip, setZip] = useState(prefill?.zip || ballpark?.zip || '');
  const [service, setService] = useState<BallparkServiceId>(
    prefill?.service || ballpark?.service || 'replacement',
  );




  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const submittingRef = useRef(false);
  const { submissionKey, resetSubmissionKey } = useLeadSubmission();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submittingRef.current) return;

    const cleanName = name.trim();
    const cleanZip = zip.replace(/\D/g, '').slice(0, 5);
    const cleanEmail = email.trim();

    if (!cleanName) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!isValidUsPhone(phone)) {
      setErrorMsg('Enter a valid 10-digit US phone number (with area code).');
      return;
    }
    if (cleanEmail && !isValidEmail(cleanEmail)) {
      setErrorMsg('Please enter a valid email address or leave it blank.');
      return;
    }

    const zipRes = cleanZip ? checkZip(cleanZip) : ({ state: 'empty' } as const);
    if (zipRes.state === 'outside') {
      setErrorMsg(
        `${zipRes.zip} is outside San Diego, Orange & Riverside Counties. Call ${PHONE_NUMBER} to check.`,
      );
      return;
    }

    submittingRef.current = true;
    setSubmitting(true);
    setErrorMsg(null);

    try {
      await beforeSubmit?.();

      const serviceLabel =
        BALLPARK_SERVICES.find((s) => s.value === service)?.label || 'Roof Replacement';
      const visionText = prefill?.visionFindings || visionNotes.join(' · ');
      const visionAnalyzed = Boolean(prefill?.visionAnalyzed || visionNotes.length > 0);
      const city = zipRes.state === 'served' ? zipRes.city : prefill?.city || null;

      const notes = formatPantherLeadBrief({
        serviceLabel,
        urgency: prefill?.urgency || (service === 'repair' ? 'urgent' : 'planned'),
        city,
        zip: cleanZip,
        homeSize: prefill?.homeSize || ballpark?.homeSize || '1500-2500',
        ballpark,
        visionFindings: visionText,
        homeownerGoal: prefill?.homeownerGoal || 'Requested follow-up from RiseUp Panther v1.0',
      });

      const saved = await submitLead({
        submissionKey: submissionKey(),
        service,
        size: prefill?.homeSize || ballpark?.homeSize || '1500-2500',
        zip: cleanZip || '92054',
        city,
        name: cleanName,
        phone: formatPhone(phone),
        email: cleanEmail || undefined,
        low: prefill?.low ?? ballpark?.low,
        high: prefill?.high ?? ballpark?.high,
        monthly: prefill?.monthly ?? ballpark?.monthly,
        formType: 'ai_panther',
        leadSource: 'website_ai_panther',
        leadSourceDetail: visionAnalyzed
          ? '🐾 RiseUp Panther AI (📸 Vision)'
          : '🐾 RiseUp Panther AI',
        notes,

      }, '/api/panther/lead');

      resetSubmissionKey();
      onSuccess({ submissionId: saved.submissionId });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : `Could not send right now. Please retry or call ${PHONE_NUMBER}.`;
      setErrorMsg(msg);
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}

      className="mx-3 mb-2.5 rounded-xl border border-[#0B1B2B]/15 bg-white p-3.5 shadow-[0_8px_24px_-10px_rgba(11,27,43,0.14)]"
    >
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-[#0F5C8C]" aria-hidden="true" />
          <span className="font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-[0.04em] text-[#0B1B2B]">
            Lock In Free Inspection &amp; Quote
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close lead form"
          className="flex h-8 w-8 items-center justify-center rounded-lg text-[#3D566E] hover:bg-[#E8F1F8] hover:text-[#0B1B2B]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <label className="block">
          <span className="sr-only">Full name</span>
          <input
            type="text"
            required
            value={name}

            onChange={(e) => setName(e.target.value)}
            placeholder="Your full name *"
            className="h-11 w-full rounded-lg border border-[#0B1B2B]/22 bg-white px-3 text-sm text-[#0B1B2B] placeholder:text-[#3D566E] focus:border-[#0F5C8C] focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="sr-only">Phone number</span>
          <input
            type="tel"
            required
            value={phone}

            onChange={(e) => setPhone(formatPhone(e.target.value))}
            placeholder="(760) 000-0000 *"
            className="h-11 w-full rounded-lg border border-[#0B1B2B]/22 bg-white px-3 text-sm tabular-nums text-[#0B1B2B] placeholder:text-[#3D566E] focus:border-[#0F5C8C] focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="sr-only">ZIP code</span>
          <input
            type="text"
            inputMode="numeric"
            maxLength={5}
            value={zip}
            onChange={(e) => setZip(e.target.value.replace(/\D/g, '').slice(0, 5))}
            placeholder="ZIP (e.g. 92054)"
            className="h-11 w-full rounded-lg border border-[#0B1B2B]/22 bg-white px-3 text-sm tabular-nums text-[#0B1B2B] placeholder:text-[#3D566E] focus:border-[#0F5C8C] focus:outline-none"
          />
        </label>
        <label className="block">
          <span className="sr-only">Service type</span>
          <select
            value={service}
            onChange={(e) => setService(e.target.value as BallparkServiceId)}
            className="h-11 w-full rounded-lg border border-[#0B1B2B]/22 bg-white px-2.5 text-sm text-[#0B1B2B] focus:border-[#0F5C8C] focus:outline-none"
          >
            {BALLPARK_SERVICES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="mt-2 block">
        <span className="sr-only">Email optional</span>
        <input
          type="email"
          value={email}

          onChange={(e) => setEmail(e.target.value)}
          placeholder="Email (optional, for written quote)"
          className="h-11 w-full rounded-lg border border-[#0B1B2B]/22 bg-white px-3 text-sm text-[#0B1B2B] placeholder:text-[#3D566E] focus:border-[#0F5C8C] focus:outline-none"
        />
      </label>

      {errorMsg && (
        <div
          role="alert"
          className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#C92D20]/35 bg-rose-50 px-2.5 py-2 text-xs text-[#0B1B2B]"
        >
          <span className="flex items-center gap-1.5 font-medium">
            <AlertCircle className="h-3.5 w-3.5 shrink-0 text-[#C92D20]" aria-hidden="true" />
            <span>{errorMsg}</span>
          </span>
          <span className="flex items-center gap-2">
            <button
              type="submit"
              className="inline-flex items-center gap-1 font-bold text-[#C92D20] underline"
            >
              <RotateCw className="h-3 w-3" aria-hidden="true" />
              Retry
            </button>
            <a
              href={PHONE_HREF}
              className="inline-flex items-center gap-1 font-bold tabular-nums text-[#0F5C8C] underline"
            >
              <Phone className="h-3 w-3" aria-hidden="true" />
              {PHONE_NUMBER}
            </a>
          </span>
        </div>
      )}

      <button
        type="submit"
        disabled={submitting}
        className="mt-2.5 flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-[#C92D20] px-4 font-[family-name:var(--font-display)] text-xs font-extrabold uppercase tracking-[0.05em] text-white transition-colors hover:bg-[#B02419] disabled:opacity-60"
      >
        {submitting ? (
          <span>Sending to Rise Up Team...</span>
        ) : (
          <>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            <span>Send My Quote Request</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </>
        )}
      </button>
    </form>
  );
}
