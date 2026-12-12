import React, { useState, useRef, useEffect } from 'react';
import { Upload, Send, CheckCircle2, FileText, ArrowRight, DollarSign } from 'lucide-react';
import { CrmModal } from '@/components/common/CrmModal';
import { api } from '@/lib/api';
import { uploadContractPdf } from '@/api/contractApi';
import { useToast } from '@/context/ToastContext';
import {
  formatPersonName,
  formatStreetAddress,
  formatCityName,
} from '@/utils/formatters';
import { Lead, SelectedLead, STAGE_PRIORITY } from '@/components/estimates/upload/types';
import { UploadLeadSelector } from '@/components/estimates/upload/UploadLeadSelector';
import { UploadPdfDropzone } from '@/components/estimates/upload/UploadPdfDropzone';

interface UploadContractModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess?: () => void;
}

export function UploadContractModal({ isOpen, onClose, onSuccess }: UploadContractModalProps) {
  const { toast } = useToast();

  const [searchQuery, setSearchQuery] = useState('');
  const [leads, setLeads] = useState<Lead[]>([]);
  const [isSearching, setIsSearching] = useState(false);
  const [showDropdown, setShowDropdown] = useState(false);
  const [selectedLead, setSelectedLead] = useState<SelectedLead | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const [email, setEmail] = useState('');
  const [contractPrice, setContractPrice] = useState('');
  const [notes, setNotes] = useState('');
  const [sendEmail, setSendEmail] = useState(false);
  const [file, setFile] = useState<File | null>(null);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [uploadedResult, setUploadedResult] = useState<{
    contractNumber: string;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!isOpen) {
      setSearchQuery('');
      setLeads([]);
      setSelectedLead(null);
      setEmail('');
      setContractPrice('');
      setNotes('');
      setSendEmail(false);
      setFile(null);
      setUploadedResult(null);
    }
  }, [isOpen]);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowDropdown(false);
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, []);

  useEffect(() => {
    const q = searchQuery.trim();
    if (!q) {
      setLeads([]);
      return;
    }

    const timer = setTimeout(async () => {
      setIsSearching(true);
      try {
        const res = (await api.request(
          `/admin/leads?search=${encodeURIComponent(q)}&limit=15&exclude_lost=true`
        )) as { items?: Lead[] };
        const items: Lead[] = res?.items || [];
        items.sort((a, b) => {
          const pa = STAGE_PRIORITY[a.pipeline_stage || ''] ?? 5;
          const pb = STAGE_PRIORITY[b.pipeline_stage || ''] ?? 5;
          return pa - pb;
        });
        setLeads(items);
      } catch {
        setLeads([]);
      } finally {
        setIsSearching(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [searchQuery]);

  const selectLead = (lead: Lead) => {
    const cAddr = (lead.client_360_address || '').trim();
    const cCity = (lead.client_360_city || '').trim();
    const cZip = (lead.client_360_zip || '').trim();
    const lAddr = (lead.address || '').trim();
    const lCity = (lead.city || '').trim();
    const lZip = (lead.zip || '').trim();

    let property = '';
    if (cAddr) {
      property = [formatStreetAddress(cAddr), formatCityName(cCity), cZip].filter(Boolean).join(', ');
    } else if (lAddr) {
      property = [formatStreetAddress(lAddr), formatCityName(lCity), lZip].filter(Boolean).join(', ');
    }

    const name = formatPersonName(lead.full_name || lead.name || '');
    const leadEmail = lead.email || '';
    const rawEstVal = (lead as unknown as { estimated_value?: number }).estimated_value;

    setSelectedLead({
      id: lead.id,
      name,
      phone: lead.phone || '',
      email: leadEmail,
      property,
      stage: lead.pipeline_stage || lead.status || '',
    });
    setEmail(leadEmail);
    if (rawEstVal && rawEstVal > 0) {
      setContractPrice(String(Math.round(rawEstVal)));
    }
    setSearchQuery('');
    setShowDropdown(false);
  };

  const clearLead = () => {
    setSelectedLead(null);
    setEmail('');
    setContractPrice('');
  };

  const handleSubmit = async () => {
    if (!selectedLead) {
      toast.warning('Please select a lead first.');
      return;
    }
    if (!file) {
      toast.warning('Please select a contract PDF file to upload.');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await uploadContractPdf({
        file,
        leadId: selectedLead.id,
        customerName: selectedLead.name,
        customerEmail: email.trim(),
        customerPhone: selectedLead.phone,
        contractPrice: contractPrice.trim() || undefined,
        notes: notes.trim() || undefined,
        sendEmail,
      });

      setUploadedResult({
        contractNumber: res.contract_number || '',
        message: res.message || `Contract uploaded and ${selectedLead.name} moved to Contract Sent.`,
      });
      toast.success(res.message || `Contract uploaded for ${selectedLead.name}`);
      onSuccess?.();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload contract PDF.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const canSubmit = Boolean(selectedLead && file && !isSubmitting);

  const footer = uploadedResult ? (
    <div className="flex justify-end">
      <button
        type="button"
        onClick={onClose}
        className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#087CAE] to-[#5BC3EF] text-white text-xs font-black shadow-xs hover:brightness-110 transition-all cursor-pointer"
      >
        Done
      </button>
    </div>
  ) : (
    <div className="flex items-center justify-between gap-3">
      <button
        type="button"
        onClick={onClose}
        className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-white/10 transition-all cursor-pointer"
      >
        Cancel
      </button>
      <button
        type="button"
        disabled={!canSubmit}
        onClick={handleSubmit}
        className="flex items-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-500 to-teal-400 text-white text-xs font-black shadow-md shadow-emerald-500/20 hover:brightness-110 disabled:opacity-40 disabled:cursor-not-allowed transition-all cursor-pointer"
      >
        {isSubmitting ? (
          <>
            <span className="w-3.5 h-3.5 rounded-full border-2 border-white border-t-transparent animate-spin" />
            Uploading Contract…
          </>
        ) : (
          <>
            <Send size={13} />
            Upload Contract &amp; Move to Contract Sent
          </>
        )}
      </button>
    </div>
  );

  return (
    <CrmModal
      isOpen={isOpen}
      onClose={onClose}
      title="Upload Existing Contract"
      subtitle="Select a client, attach your external contract PDF, and move them to Contract Sent."
      icon={<Upload size={18} />}
      iconGradient="from-emerald-500 to-teal-400"
      maxWidth="lg"
      footer={footer}
    >
      {uploadedResult ? (
        <div className="py-4 text-center space-y-4">
          <div className="w-16 h-16 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center mx-auto">
            <CheckCircle2 size={32} strokeWidth={2} />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-900 dark:text-white">
              Contract Attached!
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400 mt-1 max-w-sm mx-auto leading-relaxed">
              {uploadedResult.message}
            </p>
            {uploadedResult.contractNumber && (
              <div className="mt-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-mono font-bold text-slate-700 dark:text-slate-300">
                <FileText size={12} />
                {uploadedResult.contractNumber}
              </div>
            )}
            <div className="mt-3 flex items-center justify-center gap-1.5 text-xs text-emerald-700 dark:text-emerald-400 font-semibold">
              <ArrowRight size={12} />
              Lead pipeline advanced to <strong>Contract Sent</strong>
            </div>
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <UploadLeadSelector
            selectedLead={selectedLead}
            email={email}
            searchQuery={searchQuery}
            leads={leads}
            isSearching={isSearching}
            showDropdown={showDropdown}
            dropdownRef={dropdownRef}
            onSearchQueryChange={setSearchQuery}
            onShowDropdownChange={setShowDropdown}
            onSelectLead={selectLead}
            onClearLead={clearLead}
            onEmailChange={setEmail}
          />

          <UploadPdfDropzone file={file} onFileChange={setFile} />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Contract Value <span className="font-semibold normal-case text-slate-400">(optional)</span>
              </label>
              <div className="relative">
                <DollarSign size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="number"
                  min="0"
                  step="any"
                  value={contractPrice}
                  onChange={(e) => setContractPrice(e.target.value)}
                  placeholder="e.g. 26870"
                  className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#087CAE] focus:ring-2 focus:ring-[#087CAE]/15 outline-none transition-all"
                />
              </div>
            </div>

            <div>
              <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                Contract Note <span className="font-semibold normal-case text-slate-400">(optional)</span>
              </label>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Signed/sent via external DocuSign"
                className="w-full px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#087CAE] focus:ring-2 focus:ring-[#087CAE]/15 outline-none transition-all"
              />
            </div>
          </div>

          {email.trim() && (
            <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={sendEmail}
                onChange={(e) => setSendEmail(e.target.checked)}
                className="rounded border-slate-300 text-[#087CAE] focus:ring-[#087CAE]"
              />
              <span>Also email a copy of this uploaded contract to {email.trim()}</span>
            </label>
          )}
        </div>
      )}
    </CrmModal>
  );
}
