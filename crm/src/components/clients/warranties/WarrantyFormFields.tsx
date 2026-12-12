import React from 'react';
import { Building2, Mail, Phone, UserCheck } from 'lucide-react';
import { WarrantySignatureMode } from '@/api/warrantiesApi';
import { CrmDatePicker } from '../../common/CrmDatePicker';
import { WarrantySignaturePad } from './WarrantySignaturePad';

export interface WarrantyFormValues {
  customerName: string;
  propertyAddress: string;
  customerEmail: string;
  customerPhone: string;
  projectTitle: string;
  materialSubtitle: string;
  representativeName: string;
  signatureType: WarrantySignatureMode;
  signatureData: string | null;
  startDate: string;
  customMessage: string;
}

interface WarrantyFormFieldsProps {
  values: WarrantyFormValues;
  onChange: <K extends keyof WarrantyFormValues>(key: K, val: WarrantyFormValues[K]) => void;
  errorMsg: string | null;
  successMsg: string | null;
}

const inputCls =
  'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-white/10 text-xs font-medium text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500/40';
const labelCls =
  'block text-[10px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1';

export function WarrantyFormFields({
  values,
  onChange,
  errorMsg,
  successMsg,
}: WarrantyFormFieldsProps) {
  return (
    <div className="lg:col-span-5 space-y-3 modal-inner-tile p-4 rounded-2xl">
      <div className="text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200 flex items-center gap-1.5 pb-2 border-b border-slate-200 dark:border-white/10">
        <Building2 size={14} className="text-sky-600 dark:text-sky-400" />
        <span>2. Client, Project &amp; Representative Details</span>
      </div>

      <div>
        <label htmlFor="war-customer-name" className={labelCls}>Homeowner Full Name</label>
        <input
          id="war-customer-name"
          type="text"
          value={values.customerName}
          onChange={(e) => onChange('customerName', e.target.value)}
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor="war-property-address" className={labelCls}>Property Address</label>
        <input
          id="war-property-address"
          type="text"
          value={values.propertyAddress}
          onChange={(e) => onChange('propertyAddress', e.target.value)}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="war-client-email" className={labelCls}>
            <Mail size={10} className="inline mr-1" />
            Client Email
          </label>
          <input
            id="war-client-email"
            type="email"
            value={values.customerEmail}
            onChange={(e) => onChange('customerEmail', e.target.value)}
            placeholder="client@example.com"
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="war-client-phone" className={labelCls}>
            <Phone size={10} className="inline mr-1" />
            Client SMS Phone
          </label>
          <input
            id="war-client-phone"
            type="text"
            value={values.customerPhone}
            onChange={(e) => onChange('customerPhone', e.target.value)}
            placeholder="(760) 555-0199"
            className={inputCls}
          />
        </div>
      </div>

      <div>
        <label htmlFor="war-project-title" className={labelCls}>Project / Roof System Description</label>
        <input
          id="war-project-title"
          type="text"
          value={values.projectTitle}
          onChange={(e) => onChange('projectTitle', e.target.value)}
          className={inputCls}
        />
      </div>

      <div>
        <label htmlFor="war-material-subtitle" className={labelCls}>Underlayment / Material Subtitle</label>
        <input
          id="war-material-subtitle"
          type="text"
          value={values.materialSubtitle}
          onChange={(e) => onChange('materialSubtitle', e.target.value)}
          className={inputCls}
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label htmlFor="war-rep-name" className={labelCls}>
            <UserCheck size={10} className="inline mr-1" />
            Authorized Representative
          </label>
          <input
            id="war-rep-name"
            type="text"
            value={values.representativeName}
            onChange={(e) => onChange('representativeName', e.target.value)}
            className={inputCls}
          />
        </div>
        <div>
          <label htmlFor="war-start-date" className={labelCls}>Issue Date</label>
          <CrmDatePicker
            id="war-start-date"
            value={values.startDate}
            onChange={(val) => onChange('startDate', val)}
          />
        </div>
      </div>

      <WarrantySignaturePad
        signerName={values.representativeName}
        signatureType={values.signatureType}
        signatureData={values.signatureData}
        onChangeSignature={(type, data) => {
          onChange('signatureType', type);
          onChange('signatureData', data);
        }}
      />

      <div>
        <label htmlFor="war-custom-message" className={labelCls}>Optional Personal Note in Email</label>
        <textarea
          id="war-custom-message"
          rows={2}
          value={values.customMessage}
          onChange={(e) => onChange('customMessage', e.target.value)}
          placeholder="Thank you for trusting Rise Up Roofing with your home..."
          className={inputCls}
        />
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-500/30 text-xs font-bold text-rose-700 dark:text-rose-300">
          {errorMsg}
        </div>
      )}
      {successMsg && (
        <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/50 border border-emerald-200 dark:border-emerald-500/30 text-xs font-bold text-emerald-700 dark:text-emerald-300">
          {successMsg}
        </div>
      )}
    </div>
  );
}
