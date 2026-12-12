import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { X, User, Mail, Phone, MapPin, Check, AlertCircle, PhoneCall, Send, ShieldCheck } from 'lucide-react';
import {
  validateEmail,
  validatePhone,
  validateAddress,
  formatPhoneNumber,
  getTelUrl,
  getMailtoUrl,
  ContactValidationErrors,
} from '@/utils/contactValidation';
import { checkClientContact } from '@/api/clientsApi';
import {
  formatPersonName,
  formatStreetAddress,
  formatCityName,
  formatStateCode,
  formatZipCode,
} from '@/utils/formatters';
import {
  CUSTOM_STORIES_OPTION_VALUE,
  normalizeStoriesValue,
  normalizeHoaValue,
  isPresetStoriesValue,
} from '@/utils/propertySpecsUtils';
import { EditContactPropertySpecsFields } from './EditContactPropertySpecsFields';

export interface ClientContactData {
  name: string;
  email: string;
  phone: string;
  address: string;
  city: string;
  state?: string;
  zip: string;
  stories?: string;
  hoaCommunity?: string;
  roofMaterial?: string;
  roofAreaSqFt?: number;
  roofAgeYears?: number;
  pitch?: string;
  deckingCondition?: string;
  dealValue?: number;
}

interface ClientEditContactModalProps {
  isOpen: boolean;
  onClose: () => void;
  clientName: string;
  clientId?: number | string;
  initialData: ClientContactData;
  onSave: (data: ClientContactData) => Promise<void>;
}

export function ClientEditContactModal({
  isOpen,
  onClose,
  clientId,
  initialData,
  onSave,
}: ClientEditContactModalProps) {
  const [formData, setFormData] = useState<ClientContactData>({ ...initialData });
  const [isCustomStories, setIsCustomStories] = useState(false);
  const [customStoriesText, setCustomStoriesText] = useState('');
  const [modifiedSpecs, setModifiedSpecs] = useState<Record<string, boolean>>({});
  const [errors, setErrors] = useState<ContactValidationErrors>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      const normStories = normalizeStoriesValue(initialData.stories);
      const normHoa = normalizeHoaValue(initialData.hoaCommunity);
      const preset = isPresetStoriesValue(normStories);
      setFormData({
        name: formatPersonName(initialData.name || ''),
        email: initialData.email || '',
        phone: initialData.phone || '',
        address: formatStreetAddress(initialData.address || ''),
        city: formatCityName(initialData.city || ''),
        state: formatStateCode(initialData.state) || 'CA',
        zip: formatZipCode(initialData.zip || ''),
        stories: normStories,
        hoaCommunity: normHoa,
        roofMaterial: initialData.roofMaterial,
        roofAreaSqFt: initialData.roofAreaSqFt,
        roofAgeYears: initialData.roofAgeYears,
        pitch: initialData.pitch,
        deckingCondition: initialData.deckingCondition,
        dealValue: initialData.dealValue,
      });
      setIsCustomStories(!preset);
      setCustomStoriesText(preset ? '' : normStories);
      setModifiedSpecs({});
      setErrors({});
      setSubmitError(null);
    }
  }, [isOpen, initialData]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const markModified = (key: string) => setModifiedSpecs((prev) => ({ ...prev, [key]: true }));

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value;
    setFormData((prev) => ({ ...prev, phone: formatPhoneNumber(raw) }));
    if (errors.phone && validatePhone(raw, false).isValid) {
      setErrors((prev) => ({ ...prev, phone: undefined }));
    }
  };

  const handleEmailChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = e.target.value;
    setFormData((prev) => ({ ...prev, email: val }));
    if (errors.email && validateEmail(val, false).isValid) {
      setErrors((prev) => ({ ...prev, email: undefined }));
    }
  };

  const handleStoriesDropdownChange = (val: string) => {
    markModified('stories');
    if (val === CUSTOM_STORIES_OPTION_VALUE) {
      setIsCustomStories(true);
      setFormData((prev) => ({ ...prev, stories: customStoriesText.trim() || prev.stories || '1-story' }));
    } else {
      setIsCustomStories(false);
      setCustomStoriesText('');
      setFormData((prev) => ({ ...prev, stories: val }));
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    const newErrors: ContactValidationErrors = {};
    if (!formData.name.trim()) newErrors.name = 'Contact name is required.';
    if (formData.email.trim()) {
      const emailVal = validateEmail(formData.email, false);
      if (!emailVal.isValid) newErrors.email = emailVal.error;
    }
    if (formData.phone.trim()) {
      const phoneVal = validatePhone(formData.phone, false);
      if (!phoneVal.isValid) newErrors.phone = phoneVal.error;
    }
    const addrVal = validateAddress(formData.address, formData.city, formData.zip, false);
    if (!addrVal.isValid) Object.assign(newErrors, addrVal.errors);
    if (Object.keys(newErrors).length > 0) {
      setErrors(newErrors);
      return;
    }

    setIsSubmitting(true);
    const emailChanged = Boolean(
      formData.email.trim() &&
      formData.email.trim().toLowerCase() !== (initialData.email || '').trim().toLowerCase()
    );
    const initialPhoneDigits = (initialData.phone || '').replace(/\D/g, '');
    const formPhoneDigits = (formData.phone || '').replace(/\D/g, '');
    const phoneChanged = Boolean(
      formPhoneDigits && formPhoneDigits !== initialPhoneDigits && formPhoneDigits.length >= 7
    );

    if (emailChanged || phoneChanged) {
      try {
        const checkRes = await checkClientContact({
          email: emailChanged ? formData.email.trim() : undefined,
          phone: phoneChanged ? formData.phone.trim() : undefined,
          excludeClientId: clientId ? Number(clientId) : undefined,
        });
        const currentCid = clientId != null && !isNaN(Number(clientId)) ? Number(clientId) : null;
        const matchedCid = checkRes.client?.id != null ? Number(checkRes.client.id) : null;
        if (checkRes.exists && checkRes.client && (!currentCid || matchedCid !== currentCid)) {
          const msg = checkRes.field === 'phone'
            ? `A client with this phone number already exists: "${checkRes.client.full_name}" (Client #${checkRes.client.id}). Please use a unique phone number.`
            : `A client with this email already exists: "${checkRes.client.full_name}" (Client #${checkRes.client.id}). Please use a unique email.`;
          setSubmitError(msg);
          setIsSubmitting(false);
          return;
        }
      } catch {
        // Backend enforces check
      }
    }

    try {
      const payload: ClientContactData = {
        name: formatPersonName(formData.name),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        address: formatStreetAddress(formData.address),
        city: formatCityName(formData.city),
        state: formatStateCode(formData.state) || 'CA',
        zip: formatZipCode(formData.zip),
      };
      if (initialData.stories !== undefined || modifiedSpecs.stories) {
        payload.stories = isCustomStories ? customStoriesText.trim() || '1-story' : normalizeStoriesValue(formData.stories);
      }
      if (initialData.hoaCommunity !== undefined || modifiedSpecs.hoaCommunity) {
        payload.hoaCommunity = normalizeHoaValue(formData.hoaCommunity);
      }
      if (initialData.roofMaterial !== undefined || modifiedSpecs.roofMaterial) {
        payload.roofMaterial = formData.roofMaterial;
      }
      if (initialData.roofAreaSqFt !== undefined || modifiedSpecs.roofAreaSqFt) {
        payload.roofAreaSqFt = formData.roofAreaSqFt;
      }
      if (initialData.roofAgeYears !== undefined || modifiedSpecs.roofAgeYears) {
        payload.roofAgeYears = formData.roofAgeYears;
      }
      if (initialData.pitch !== undefined || modifiedSpecs.pitch) {
        payload.pitch = formData.pitch;
      }
      if (initialData.deckingCondition !== undefined || modifiedSpecs.deckingCondition) {
        payload.deckingCondition = formData.deckingCondition;
      }
      if ((initialData.dealValue !== undefined || modifiedSpecs.dealValue) && formData.dealValue !== undefined && formData.dealValue > 0) {
        payload.dealValue = formData.dealValue;
      }
      await onSave(payload);
      onClose();
    } catch (err: unknown) {
      setSubmitError(err instanceof Error ? err.message : 'Failed to update contact info. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:border-sky-600 dark:focus:border-sky-500 transition-all';

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-md overflow-y-auto modal-backdrop-enter"
    >
      <div
        className="modal-glass-shell modal-spring-enter rounded-3xl w-full max-w-lg overflow-hidden my-auto flex flex-col max-h-[90vh]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="edit-contact-title"
      >
        <div className="shrink-0 p-5 border-b border-slate-200/80 dark:border-white/10 bg-gradient-to-r from-sky-50/70 dark:from-sky-950/30 to-white dark:to-transparent flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-sky-600/10 dark:bg-sky-500/15 border border-sky-600/20 dark:border-sky-500/30 flex items-center justify-center text-sky-600 dark:text-sky-400">
              <User size={18} />
            </div>
            <div>
              <h3 id="edit-contact-title" className="font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                Edit Contact & Property Info
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Client 360 Source of Truth • Syncs across related views
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-white/10 text-slate-400 dark:text-slate-500 hover:text-slate-700 dark:hover:text-white transition-all hover:scale-105 active:scale-95 cursor-pointer"
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="p-5 space-y-4 flex-1 overflow-y-auto">
            {submitError && (
              <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 text-rose-700 dark:text-rose-300 text-xs flex items-center gap-2">
                <AlertCircle size={15} className="shrink-0 text-rose-500" />
                <span>{submitError}</span>
              </div>
            )}

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-1">
                <User size={13} className="text-sky-600 dark:text-sky-400" />
                <span>Full Name / Homeowner</span>
                <span className="text-rose-500">*</span>
              </label>
              <input
                type="text"
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                onBlur={(e) => setFormData((prev) => ({ ...prev, name: formatPersonName(e.target.value) }))}
                placeholder="e.g. Bryce Kirklen"
                className={inputClass}
                required
              />
              {errors.name && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.name}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <Mail size={13} className="text-sky-600 dark:text-sky-400" />
                    <span>Email Address</span>
                  </span>
                  {formData.email && !errors.email && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                      <Check size={10} /> Valid
                    </span>
                  )}
                </label>
                <input
                  type="email"
                  value={formData.email}
                  onChange={handleEmailChange}
                  placeholder="e.g. client@example.com"
                  className={inputClass}
                />
                {errors.email && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.email}</p>}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center justify-between mb-1">
                  <span className="flex items-center gap-1.5">
                    <Phone size={13} className="text-sky-600 dark:text-sky-400" />
                    <span>Primary Phone</span>
                  </span>
                  {formData.phone && !errors.phone && (
                    <span className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold flex items-center gap-0.5">
                      <Check size={10} /> Valid
                    </span>
                  )}
                </label>
                <input
                  type="tel"
                  value={formData.phone}
                  onChange={handlePhoneChange}
                  placeholder="(760) 555-0199"
                  className={inputClass}
                />
                {errors.phone && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.phone}</p>}
              </div>
            </div>

            <div className="p-3 rounded-2xl modal-inner-tile bg-slate-50/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1">
                <ShieldCheck size={13} className="text-sky-500" />
                <span>Quick Actions</span>
              </span>
              <div className="flex items-center gap-2">
                <a
                  href={getTelUrl(formData.phone)}
                  onClick={(e) => { if (!formData.phone || errors.phone) e.preventDefault(); }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-sky-600 dark:text-sky-400 border border-sky-200/80 dark:border-sky-800/60"
                >
                  <PhoneCall size={12} />
                  <span>Call ({formData.phone || 'None'})</span>
                </a>
                <a
                  href={getMailtoUrl(formData.email, 'Rise Up Roofing & Construction: Project Update')}
                  onClick={(e) => { if (!formData.email || errors.email) e.preventDefault(); }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-xs font-bold bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 border border-emerald-200/80 dark:border-emerald-800/60"
                >
                  <Send size={12} />
                  <span>Email</span>
                </a>
              </div>
            </div>

            <div>
              <label className="text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 mb-1">
                <MapPin size={13} className="text-sky-600 dark:text-sky-400" />
                <span>Street Address</span>
              </label>
              <input
                type="text"
                value={formData.address}
                onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                onBlur={(e) => setFormData((prev) => ({ ...prev, address: formatStreetAddress(e.target.value) }))}
                placeholder="e.g. 1942 Oceanside Blvd"
                className={inputClass}
              />
              {errors.address && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.address}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">City</label>
                <input
                  type="text"
                  value={formData.city}
                  onChange={(e) => setFormData({ ...formData, city: e.target.value })}
                  onBlur={(e) => setFormData((prev) => ({ ...prev, city: formatCityName(e.target.value) }))}
                  placeholder="e.g. Oceanside"
                  className={inputClass}
                />
                {errors.city && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.city}</p>}
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">State</label>
                <input
                  type="text"
                  value={formData.state || 'CA'}
                  onChange={(e) => setFormData({ ...formData, state: e.target.value })}
                  onBlur={(e) => setFormData((prev) => ({ ...prev, state: formatStateCode(e.target.value) || 'CA' }))}
                  placeholder="CA"
                  maxLength={20}
                  className={inputClass}
                />
              </div>

              <div>
                <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">ZIP Code</label>
                <input
                  type="text"
                  value={formData.zip}
                  onChange={(e) => setFormData({ ...formData, zip: e.target.value })}
                  onBlur={(e) => setFormData((prev) => ({ ...prev, zip: formatZipCode(e.target.value) }))}
                  placeholder="92054"
                  maxLength={10}
                  className={inputClass}
                />
                {errors.zip && <p className="text-[11px] text-rose-500 font-medium mt-1">{errors.zip}</p>}
              </div>
            </div>

            <EditContactPropertySpecsFields
              formData={formData}
              isCustomStories={isCustomStories}
              customStoriesText={customStoriesText}
              onStoriesDropdownChange={handleStoriesDropdownChange}
              onCustomStoriesTextChange={(val) => {
                markModified('stories');
                setCustomStoriesText(val);
                setFormData((prev) => ({ ...prev, stories: val }));
              }}
              onHoaChange={(val) => {
                markModified('hoaCommunity');
                setFormData((prev) => ({ ...prev, hoaCommunity: val }));
              }}
              onRoofMaterialChange={(val) => {
                markModified('roofMaterial');
                setFormData((prev) => ({ ...prev, roofMaterial: val }));
              }}
              onRoofAreaChange={(val) => {
                markModified('roofAreaSqFt');
                setFormData((prev) => ({ ...prev, roofAreaSqFt: val }));
              }}
              onRoofAgeChange={(val) => {
                markModified('roofAgeYears');
                setFormData((prev) => ({ ...prev, roofAgeYears: val }));
              }}
              onPitchChange={(val) => {
                markModified('pitch');
                setFormData((prev) => ({ ...prev, pitch: val }));
              }}
              onDeckingConditionChange={(val) => {
                markModified('deckingCondition');
                setFormData((prev) => ({ ...prev, deckingCondition: val }));
              }}
              showDealValue={initialData.dealValue !== undefined}
              onDealValueChange={(val) => {
                markModified('dealValue');
                setFormData((prev) => ({ ...prev, dealValue: val }));
              }}
            />
          </div>

          <div className="shrink-0 px-5 py-3.5 border-t border-slate-200/80 dark:border-white/10 bg-slate-50/60 dark:bg-slate-900/60 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="btn-alive-sheen px-5 py-2 rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-sky-400 text-white text-xs font-bold shadow-xs hover:shadow-md hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {isSubmitting ? (
                <span>Saving to Client 360...</span>
              ) : (
                <>
                  <Check size={14} className="stroke-[3]" />
                  <span>Save to Client 360</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
