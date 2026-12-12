import React, { useState, useMemo, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, X, Send, Save, Loader2, CheckCircle2, Sparkles, Lock } from 'lucide-react';
import { Client360Record, WarrantyTemplateKey } from '@/types/client360Types';
import { issueClientWarranty, getMyWarrantySignature } from '@/api/warrantiesApi';
import { useCompany } from '@/context/CompanyContext';
import { BrandedWarrantyCertificatePreview } from './BrandedWarrantyCertificatePreview';
import { WarrantyFormFields, WarrantyFormValues } from './WarrantyFormFields';

interface IssueWarrantyCertificateModalProps {
  isOpen: boolean;
  onClose: () => void;
  client: Client360Record;
  onWarrantyIssued: () => void;
}

const GENERIC_NAMES = new Set(['staff', 'admin', 'developer admin', 'unassigned', 'system']);

function cleanRepName(name?: string | null): string | null {
  if (!name) return null;
  const trimmed = name.trim();
  if (!trimmed || GENERIC_NAMES.has(trimmed.toLowerCase())) return null;
  return trimmed;
}

function getStoredUser(): { name?: string; email?: string } | null {
  try {
    const raw = localStorage.getItem('user_data');
    return raw ? (JSON.parse(raw) as { name?: string; email?: string }) : null;
  } catch {
    return null;
  }
}

const WARRANTY_OPTIONS: Array<{
  key: WarrantyTemplateKey;
  title: string;
  subtitle: string;
  enabled: boolean;
  badgeText: string;
}> = [
  {
    key: 'combined_30_10',
    title: 'Combined 30-Year + 10-Year',
    subtitle: '30-Yr Material + 10-Yr Workmanship',
    enabled: true,
    badgeText: 'Active Template',
  },
  {
    key: 'material_30',
    title: '30-Year Material Only',
    subtitle: 'Manufacturer Limited Material Coverage',
    enabled: false,
    badgeText: 'Next Phase',
  },
  {
    key: 'workmanship_10',
    title: '10-Year Workmanship Only',
    subtitle: 'Rise Up Labor & Installation Coverage',
    enabled: false,
    badgeText: 'Next Phase',
  },
];

export function IssueWarrantyCertificateModal({
  isOpen,
  onClose,
  client,
  onWarrantyIssued,
}: IssueWarrantyCertificateModalProps) {
  const user = useMemo(() => getStoredUser(), []);
  const { licenseNumber, primaryEmail } = useCompany();
  const repEmail = user?.email || primaryEmail || 'marc@riseuprac.com';
  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);

  const defaultAddress = useMemo(() => {
    const parts = [client.address, client.city].filter((p) => p && p.toLowerCase() !== 'address pending');
    const base = parts.join(', ');
    if (base && client.zip) return base.includes('CA') ? `${base} ${client.zip}` : `${base}, CA ${client.zip}`;
    return base || client.roofSpecs?.address || 'San Diego County, CA';
  }, [client]);

  const defaultProjectTitle = useMemo(() => {
    const mat = client.roofSpecs?.roofMaterial;
    if (mat && mat.toLowerCase() !== 'unknown' && mat.toLowerCase() !== 'not specified') {
      return `${mat} Roof Re-Layment & Underlayment System`;
    }
    return 'Tile Roof Re-Layment & Underlayment System';
  }, [client]);

  const defaultRepName = useMemo(
    () => cleanRepName(client.assignedRep?.name) || cleanRepName(user?.name) || 'Marc Sarellano',
    [client, user]
  );

  const [templateKey, setTemplateKey] = useState<WarrantyTemplateKey>('combined_30_10');
  const [formValues, setFormValues] = useState<WarrantyFormValues>({
    customerName: client.name || '',
    propertyAddress: defaultAddress,
    customerEmail: client.email && client.email.toLowerCase() !== 'no email' ? client.email : '',
    customerPhone: client.phone && client.phone.toLowerCase() !== 'no phone' ? client.phone : '',
    projectTitle: defaultProjectTitle,
    materialSubtitle: 'WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT',
    representativeName: defaultRepName,
    signatureType: 'typed',
    signatureData: null,
    startDate: todayIso,
    customMessage: '',
  });
  const [submittingMode, setSubmittingMode] = useState<'save' | 'send' | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    getMyWarrantySignature()
      .then((profile) => {
        if (cancelled || !profile) return;
        setFormValues((prev) => ({
          ...prev,
          representativeName: cleanRepName(profile.signerName) || prev.representativeName || 'Marc Sarellano',
          signatureType: profile.signatureType === 'drawn' ? 'drawn' : 'typed',
          signatureData: profile.signatureData || null,
        }));
      })
      .catch(() => {
        // Ignore if endpoint is not yet seeded or offline
      });
    return () => {
      cancelled = true;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const updateField = <K extends keyof WarrantyFormValues>(key: K, val: WarrantyFormValues[K]) => {
    setFormValues((prev) => ({ ...prev, [key]: val }));
  };

  const formattedIssueDate = (() => {
    const d = new Date(`${formValues.startDate}T12:00:00`);
    return isNaN(d.getTime()) ? formValues.startDate : d.toLocaleDateString('en-US');
  })();

  const formattedExpDate = (() => {
    const d = new Date(`${formValues.startDate}T12:00:00`);
    if (isNaN(d.getTime())) return '30 Years';
    d.setFullYear(d.getFullYear() + 30);
    return d.toLocaleDateString('en-US');
  })();

  const handleSubmit = async (sendNow: boolean) => {
    setErrorMsg(null);
    setSuccessMsg(null);
    if (sendNow && !formValues.customerEmail.trim()) {
      setErrorMsg('Please enter a valid client email address to send the certificate.');
      return;
    }

    setSubmittingMode(sendNow ? 'send' : 'save');
    try {
      const res = await issueClientWarranty(client.id, {
        templateKey,
        warrantyType: '30-Year Material + 10-Year Workmanship Warranty',
        yearsDuration: 30,
        startDate: formValues.startDate,
        projectTitle: formValues.projectTitle.trim(),
        materialSubtitle: formValues.materialSubtitle.trim(),
        representativeName: cleanRepName(formValues.representativeName) || defaultRepName,
        representativeEmail: repEmail,
        signatureType: formValues.signatureType,
        signatureData: formValues.signatureData,
        customerName: formValues.customerName.trim(),
        customerEmail: formValues.customerEmail.trim(),
        customerPhone: formValues.customerPhone.trim(),
        propertyAddress: formValues.propertyAddress.trim(),
        sendNow,
        customMessage: formValues.customMessage.trim() || undefined,
      });

      onWarrantyIssued();
      setSuccessMsg(
        sendNow
          ? `Warranty Certificate saved to profile & sent via Email to ${formValues.customerEmail.trim()} (SMS queued).`
          : 'Warranty Certificate PDF generated and saved to Client 360 profile.'
      );
      if (res.pdfUrl) window.open(res.pdfUrl, '_blank', 'noopener');
      window.setTimeout(() => onClose(), 1100);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to issue warranty certificate.');
    } finally {
      setSubmittingMode(null);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/70 backdrop-blur-md overflow-y-auto modal-backdrop-enter"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="modal-glass-shell modal-spring-enter rounded-3xl border border-slate-200 dark:border-white/10 w-full max-w-6xl shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col"
      >
        <div className="px-6 py-4 bg-gradient-to-r from-slate-950 via-slate-900 to-sky-950 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/40 flex items-center justify-center text-amber-300">
              <ShieldCheck size={22} />
            </div>
            <div>
              <h2 className="text-base font-black tracking-tight flex items-center gap-2">
                <span>Issue Official Warranty Certificate</span>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-400/20 text-amber-300 border border-amber-400/30">
                  {licenseNumber}
                </span>
              </h2>
              <p className="text-xs text-sky-200/80">
                Auto-populated from {client.name}&apos;s Client 360 profile &bull; Generates branded Letter PDF
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          <div>
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                <Sparkles size={13} className="text-sky-600 dark:text-sky-400" />
                <span>1. Select Warranty Coverage Option (3 Templates)</span>
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {WARRANTY_OPTIONS.map((opt) => {
                const isSelected = templateKey === opt.key;
                return (
                  <button
                    key={opt.key}
                    type="button"
                    disabled={!opt.enabled}
                    onClick={() => opt.enabled && setTemplateKey(opt.key)}
                    className={`text-left p-3.5 rounded-2xl border transition-all relative ${
                      isSelected
                        ? 'bg-sky-50/90 dark:bg-sky-950/40 border-2 border-sky-600 dark:border-sky-400 shadow-sm cursor-pointer'
                        : opt.enabled
                        ? 'bg-white dark:bg-slate-800/60 border-slate-200 dark:border-white/10 hover:border-sky-400 cursor-pointer'
                        : 'bg-slate-50/80 dark:bg-slate-800/30 border-slate-200/70 dark:border-white/5 opacity-65 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-black uppercase tracking-wider ${
                          opt.enabled
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300'
                            : 'bg-slate-200 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {opt.badgeText}
                      </span>
                      {!opt.enabled ? <Lock size={13} className="text-slate-400" /> : <CheckCircle2 size={15} className="text-sky-600 dark:text-sky-400" />}
                    </div>
                    <div className="font-black text-xs text-slate-900 dark:text-white">{opt.title}</div>
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{opt.subtitle}</div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <WarrantyFormFields
              values={formValues}
              onChange={updateField}
              errorMsg={errorMsg}
              successMsg={successMsg}
            />

            <div className="lg:col-span-7">
              <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
                <span>Live Branded PDF Preview (Rise Up CRM Identity)</span>
                <span className="text-sky-600 dark:text-sky-400">1-Page Letter PDF</span>
              </div>
              <BrandedWarrantyCertificatePreview
                data={{
                  certNumber: `WAR-${new Date().getFullYear()}-AUTO`,
                  templateKey,
                  customerName: formValues.customerName,
                  propertyAddress: formValues.propertyAddress,
                  projectTitle: formValues.projectTitle,
                  materialSubtitle: formValues.materialSubtitle,
                  representativeName: formValues.representativeName,
                  representativeEmail: repEmail,
                  signatureType: formValues.signatureType,
                  signatureData: formValues.signatureData,
                  issueDate: formattedIssueDate,
                  expirationDate: formattedExpDate,
                }}
              />
            </div>
          </div>
        </div>

        <div className="px-6 py-4 bg-slate-50 dark:bg-slate-950/80 border-t border-slate-200 dark:border-white/10 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Saves PDF to <strong>{client.name}</strong>&apos;s Client 360 profile &amp; logs timeline activity.
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={submittingMode !== null}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(false)}
              disabled={submittingMode !== null}
              className="px-4 py-2.5 rounded-xl text-xs font-bold text-slate-800 dark:text-white bg-white dark:bg-slate-800 border border-slate-300 dark:border-white/15 hover:bg-slate-100 flex items-center gap-1.5 shadow-xs transition-all cursor-pointer disabled:opacity-50"
            >
              {submittingMode === 'save' ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>Save to Profile Only</span>
            </button>
            <button
              type="button"
              onClick={() => handleSubmit(true)}
              disabled={submittingMode !== null}
              className="btn-alive-sheen px-5 py-2.5 rounded-xl text-xs font-black text-white bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 flex items-center gap-2 shadow-md transition-all cursor-pointer disabled:opacity-50"
            >
              {submittingMode === 'send' ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              <span>Send via SMS &amp; Email</span>
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
