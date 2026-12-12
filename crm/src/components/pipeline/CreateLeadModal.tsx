import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import {
  X,
  User,
  Phone,
  Mail,
  Home,
  MapPin,
  FileText,
  ChevronDown,
  Layers,
  Building,
  Hash,
  Plus,
  AlertCircle,
  CheckCircle2,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { cleanseAuthor, serializeProfileNote } from '@/lib/noteUtils';
import {
  formatPersonName,
  formatStreetAddress,
  formatCityName,
  formatStateCode,
  formatZipCode,
} from '@/utils/formatters';
import { CrmSelect } from '@/components/common/CrmSelect';
import {
  CreateLeadFormSchema,
  CreateLeadFormData,
  CreateLeadPayload,
  getServiceColor,
  ROOF_TYPES,
  SERVICE_OPTIONS,
  STORIES_OPTIONS,
} from './create-lead/types';
import { calculateLiveQuote } from './create-lead/quoteMath';
import { LiveQuoteCard } from './create-lead/LiveQuoteCard';

export type { CreateLeadPayload } from './create-lead/types';

interface CreateLeadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmitLead?: (lead: CreateLeadPayload) => void;
  initialStageId?: string;
}

export function CreateLeadModal({
  isOpen,
  initialStageId = 'cold_lead',
  onClose,
  onSubmitLead,
}: CreateLeadModalProps) {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const clean = cleanseAuthor(user?.name, user?.role);
  const authorName = clean.name;
  const authorRole = clean.role || 'Owner';

  const [submitting, setSubmitting] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [successNotice, setSuccessNotice] = useState(false);

  const {
    register,
    handleSubmit,
    setValue,
    watch,
    reset,
    formState: { errors },
  } = useForm<CreateLeadFormData>({
    resolver: zodResolver(CreateLeadFormSchema),
    defaultValues: {
      name: '',
      phone: '',
      email: '',
      service: 'Residential Roofing',
      dealValue: '',
      sqf: '',
      roofType: 'Concrete Tile',
      stories: '1 Story',
      address: '',
      city: 'Oceanside',
      state: 'CA',
      zipCode: '92025',
      notes: '',
    },
  });

  const dealValueStr = watch('dealValue') || '';
  const sqfValue = watch('sqf') || '';
  const serviceValue = watch('service');
  const phoneValue = watch('phone');
  const roofTypeValue = watch('roofType');
  const storiesValue = watch('stories');

  const parsedDealValue = dealValueStr ? Math.round(Number(dealValueStr)) : 0;
  const liveQuote = calculateLiveQuote(sqfValue, serviceValue);

  useEffect(() => {
    if (isOpen) {
      reset({
        name: '',
        phone: '',
        email: '',
        service: 'Residential Roofing',
        dealValue: '',
        sqf: '',
        roofType: 'Concrete Tile',
        stories: '1 Story',
        address: '',
        city: 'Oceanside',
        state: 'CA',
        zipCode: '92025',
        notes: '',
      });
      setServerError(null);
      setSuccessNotice(false);
      document.body.style.overflow = 'hidden';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isOpen, reset]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const raw = e.target.value.replace(/\D/g, '').slice(0, 10);
    let formatted = raw;
    if (raw.length > 6) {
      formatted = `(${raw.slice(0, 3)}) ${raw.slice(3, 6)}-${raw.slice(6)}`;
    } else if (raw.length > 3) {
      formatted = `(${raw.slice(0, 3)}) ${raw.slice(3)}`;
    } else if (raw.length > 0) {
      formatted = `(${raw}`;
    }
    setValue('phone', formatted, { shouldValidate: true });
  };

  if (!isOpen) return null;

  const onSubmit = async (data: CreateLeadFormData) => {
    setSubmitting(true);
    setServerError(null);

    try {
      const cleanName = formatPersonName(data.name);
      const cleanAddress = formatStreetAddress(data.address);
      const cleanCity = formatCityName(data.city) || 'Oceanside';
      const cleanState = formatStateCode(data.state) || 'CA';
      const cleanZip = formatZipCode(data.zipCode);
      const stampedNotes = data.notes.trim()
        ? serializeProfileNote(data.notes.trim(), authorName, authorRole)
        : '';

      const submittedDealValue = data.dealValue ? Math.round(Number(data.dealValue)) : 0;

      const payload: CreateLeadPayload = {
        ...data,
        name: cleanName,
        address: cleanAddress,
        city: cleanCity,
        state: cleanState,
        zipCode: cleanZip,
        dealValue: data.dealValue || '',
        sqf: data.sqf || '',
        notes: stampedNotes,
        serviceColor: getServiceColor(data.service),
        stageId: initialStageId,
      };

      await api.createLead({
        name: cleanName,
        fullName: cleanName,
        full_name: cleanName,
        phone: data.phone,
        email: data.email.trim(),
        address: cleanAddress,
        city: cleanCity,
        state: cleanState,
        zip: cleanZip,
        service: data.service,
        serviceType: data.service,
        service_type: data.service,
        ...(submittedDealValue > 0
          ? {
              estimated_value: submittedDealValue,
              estimatedValue: submittedDealValue,
            }
          : liveQuote.sqft
            ? {
                roof_sqf: liveQuote.sqft,
                roofSqf: liveQuote.sqft,
                estimated_value: liveQuote.midpoint ?? undefined,
              }
            : {}),
        leadSource: 'manual',
        status: initialStageId || 'new_lead',
        notes: stampedNotes || undefined,
        roofType: data.roofType,
        roof_type: data.roofType,
        stories: data.stories,
      });

      invalidateCrmGraph(queryClient, 'lead');

      setSuccessNotice(true);
      if (onSubmitLead) onSubmitLead(payload);
      setTimeout(() => {
        onClose();
      }, 500);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to create lead. Please check network and try again.';
      setServerError(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div
      onClick={onClose}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md modal-backdrop-enter"
    >
      {/* Ambient Caustic Light Orbs */}
      <div className="fixed top-1/4 left-1/3 w-96 h-96 bg-sky-400/20 rounded-full blur-[110px] pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/3 w-80 h-80 bg-indigo-400/15 rounded-full blur-[100px] pointer-events-none" />

      <div
        onClick={(e) => e.stopPropagation()}
        className="relative w-full max-w-xl modal-glass-shell modal-spring-enter rounded-3xl overflow-hidden"
      >
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white/80 dark:via-white/20 to-transparent pointer-events-none" />

        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between bg-gradient-to-r from-sky-50/60 via-slate-50/40 to-white/30 dark:from-slate-900/70 dark:via-slate-900/50 dark:to-slate-900/30">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-brand-600 to-sky-500 text-white flex items-center justify-center shadow-xs">
              <Plus size={18} className="stroke-[2.5]" />
            </div>
            <div>
              <h2 className="text-sm font-black text-slate-900 dark:text-white">Create New Lead</h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
                Add homeowner details to initialize pipeline tracking
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 hover:scale-105 active:scale-95 transition-all cursor-pointer"
          >
            <X size={16} />
          </button>
        </div>

        {/* Form */}
        <form onSubmit={handleSubmit(onSubmit)} className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
          {serverError && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold flex items-center gap-2">
              <AlertCircle size={15} className="shrink-0 text-rose-500" />
              <span>{serverError}</span>
            </div>
          )}

          {successNotice && (
            <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <CheckCircle2 size={15} className="shrink-0 text-emerald-600" />
              <span>Lead created successfully! Added to pipeline.</span>
            </div>
          )}

          {/* Section 1: Contact Info */}
          <div className="space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Contact Information
            </span>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Full Name <span className="text-rose-500">*</span>
              </label>
              <div className="relative">
                <User size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  {...register('name', {
                    onBlur: (e) => setValue('name', formatPersonName(e.target.value), { shouldValidate: true }),
                  })}
                  placeholder="e.g. Robert Johnson"
                  className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                />
              </div>
              {errors.name && <p className="text-rose-500 text-xs mt-1">{errors.name.message}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Phone Number <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Phone size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="tel"
                    value={phoneValue}
                    onChange={handlePhoneChange}
                    placeholder="(760) 000-0000"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                  />
                </div>
                {errors.phone && <p className="text-rose-500 text-xs mt-1">{errors.phone.message}</p>}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Email Address
                </label>
                <div className="relative">
                  <Mail size={13} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="email"
                    {...register('email')}
                    placeholder="name@example.com"
                    className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                  />
                </div>
                {errors.email && <p className="text-rose-500 text-xs mt-1">{errors.email.message}</p>}
              </div>
            </div>
          </div>

          {/* Section 2: Project & Specs */}
          <div className="space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Project & Service
            </span>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Service Type
              </label>
              <CrmSelect
                value={serviceValue}
                onChange={(val) => setValue('service', val, { shouldValidate: true })}
                options={SERVICE_OPTIONS.map((svc) => ({ value: svc, label: svc }))}
                triggerClassName="py-2 text-xs font-bold"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Deal Value ($)
                </label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs font-bold text-slate-400">$</span>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    {...register('dealValue')}
                    placeholder="e.g. 12500"
                    className="w-full pl-6 pr-2.5 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Roof Type
                </label>
                <CrmSelect
                  value={roofTypeValue}
                  onChange={(val) => setValue('roofType', val, { shouldValidate: true })}
                  options={ROOF_TYPES.map((type) => ({ value: type, label: type }))}
                  triggerClassName="py-2 text-xs font-semibold"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Stories
                </label>
                <CrmSelect
                  value={storiesValue}
                  onChange={(val) => setValue('stories', val, { shouldValidate: true })}
                  options={STORIES_OPTIONS.map((st) => ({ value: st, label: st }))}
                  triggerClassName="py-2 text-xs font-semibold"
                />
              </div>
            </div>

            <LiveQuoteCard quote={liveQuote} dealValue={parsedDealValue} />
          </div>

          {/* Section 3: Location & Notes */}
          <div className="space-y-3">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Location & Notes
            </span>

            <div>
              <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Property Address
              </label>
              <div className="relative">
                <MapPin size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  {...register('address', {
                    onBlur: (e) => setValue('address', formatStreetAddress(e.target.value)),
                  })}
                  placeholder="1234 Main St"
                  className="w-full pl-8 pr-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  City
                </label>
                <input
                  type="text"
                  {...register('city', {
                    onBlur: (e) => setValue('city', formatCityName(e.target.value)),
                  })}
                  placeholder="Oceanside"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  State
                </label>
                <input
                  type="text"
                  {...register('state', {
                    onBlur: (e) => setValue('state', formatStateCode(e.target.value) || 'CA'),
                  })}
                  placeholder="CA"
                  maxLength={20}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                />
              </div>

              <div>
                <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  ZIP Code
                </label>
                <input
                  type="text"
                  {...register('zipCode', {
                    onBlur: (e) => setValue('zipCode', formatZipCode(e.target.value)),
                  })}
                  placeholder="92025"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10.5px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                Initial Notes
              </label>
              <textarea
                rows={2}
                {...register('notes')}
                placeholder="Caller notes, leak locations, urgency level..."
                className="w-full p-3 rounded-xl border border-slate-200 dark:border-white/10 bg-slate-50/50 dark:bg-white/5 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500/20 focus:border-brand-500 transition-all resize-none"
              />
            </div>
          </div>

          {/* Footer Actions */}
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="btn-alive-sheen px-5 py-2.5 rounded-xl bg-brand-600 hover:bg-brand-700 text-white font-bold text-xs shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
            >
              {submitting ? 'Creating Lead...' : 'Create Lead'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
