import React, { useEffect, useCallback, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate } from 'react-router-dom';
import {
  X,
  Send,
  ShieldAlert,
  ArrowRight,
  ArrowLeft,
  User,
  Phone,
  Mail,
  MapPin,
  Clock,
  Sparkles,
  Upload,
  PenLine,
  ChevronRight,
  DollarSign,
  FileText,
  Loader2,
} from 'lucide-react';
import { useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { uploadContractPdf } from '@/api/contractApi';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { UploadPdfDropzone } from '@/components/estimates/upload/UploadPdfDropzone';

export interface GatedLeadCard {
  id: string | number;
  clientId?: string | number;
  name: string;
  location?: string;
  address?: string;
  city?: string;
  phone?: string;
  email?: string;
  service?: string;
  serviceColor?: string;
  currentStageName?: string;
  value?: number;
  targetStage?: 'estimate_sent' | 'contract_sent';
}

interface EstimateSentGatedModalProps {
  deal: GatedLeadCard | null;
  isOpen: boolean;
  onClose: () => void;
  onUploaded?: () => void;
}

export function EstimateSentGatedModal({
  deal,
  isOpen,
  onClose,
  onUploaded,
}: EstimateSentGatedModalProps) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const isContract = deal?.targetStage === 'contract_sent';

  const [mode, setMode] = useState<'choose' | 'upload'>('choose');
  const [file, setFile] = useState<File | null>(null);
  const [contractPrice, setContractPrice] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [sendEmail, setSendEmail] = useState<boolean>(false);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);

  useEffect(() => {
    if (isOpen && deal) {
      setMode('choose');
      setFile(null);
      setContractPrice(deal.value && deal.value > 0 ? String(Math.round(deal.value)) : '');
      setEmail(deal.email || '');
      setNotes('');
      setSendEmail(false);
      setIsSubmitting(false);
    }
  }, [isOpen, deal?.id, deal?.targetStage]);

  const handleGoToStudio = useCallback(() => {
    if (!deal) return;
    onClose();

    const params = new URLSearchParams();
    if (isContract) params.set('mode', 'studio');
    if (deal.name) params.set('clientName', deal.name);
    if (deal.phone) params.set('phone', deal.phone);
    if (deal.email) params.set('email', deal.email);
    if (deal.address) {
      params.set('address', deal.address);
    } else if (deal.location) {
      params.set('address', deal.location);
    }
    if (deal.city) params.set('city', deal.city);
    if (deal.id) params.set('leadId', String(deal.id));
    if (deal.clientId) params.set('clientId', String(deal.clientId));
    if (isContract && deal.service) params.set('service', deal.service);
    if (isContract && deal.value && deal.value > 0) params.set('value', String(deal.value));

    navigate(`/${isContract ? 'contracts' : 'estimates'}?${params.toString()}`);
  }, [deal, isContract, navigate, onClose]);

  const handleUploadSubmit = useCallback(async () => {
    if (!deal || isSubmitting) return;
    if (!file) {
      toast.warning('Please select a PDF file to upload.');
      return;
    }

    if (!isContract && !email.trim()) {
      toast.warning('Please enter a client email address for the estimate.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (isContract) {
        const res = await uploadContractPdf({
          file,
          leadId: deal.id,
          clientId: deal.clientId,
          customerName: deal.name,
          customerEmail: email.trim(),
          customerPhone: deal.phone || '',
          contractPrice: contractPrice.trim() || undefined,
          notes: notes.trim() || undefined,
          sendEmail,
        });
        await invalidateCrmGraph(queryClient, 'contract', {
          contractId: res.contract_id,
          leadId: deal.id,
          clientId: deal.clientId,
        });
        await invalidateCrmGraph(queryClient, 'pipeline', {
          leadId: deal.id,
          clientId: deal.clientId,
        });
        toast.success(res.message || `Moved ${deal.name} to Contract Sent`);
      } else {
        const form = new FormData();
        form.append('file', file);
        form.append('leadId', String(deal.id));
        form.append('customerName', deal.name);
        form.append('customerEmail', email.trim());
        form.append('customerPhone', deal.phone || '');
        form.append('customerAddress', deal.address || deal.location || '');

        const res = (await api.request('/admin/estimates/upload-and-send', {
          method: 'POST',
          body: form,
        })) as { estimate_id?: number; message?: string };

        await invalidateCrmGraph(queryClient, 'estimate', {
          estimateId: res?.estimate_id,
          leadId: deal.id,
          clientId: deal.clientId,
        });
        await invalidateCrmGraph(queryClient, 'pipeline', {
          leadId: deal.id,
          clientId: deal.clientId,
        });
        toast.success(res?.message || `Moved ${deal.name} to Estimate Sent`);
      }

      onUploaded?.();
      onClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to upload PDF.');
    } finally {
      setIsSubmitting(false);
    }
  }, [deal, isSubmitting, file, isContract, email, contractPrice, notes, sendEmail, queryClient, toast, onUploaded, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (mode === 'upload' && !isSubmitting) {
          setMode('choose');
        } else if (!isSubmitting) {
          onClose();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, mode, isSubmitting, onClose]);

  if (!isOpen || !deal) return null;

  const stageLabel = isContract ? 'Contract Sent' : 'Estimate Sent';
  const studioLabel = isContract ? 'Build in Contract Studio' : 'Build in Estimate Studio';
  const uploadLabel = isContract ? 'Upload Existing Contract PDF' : 'Upload Existing Estimate PDF';

  return createPortal(
    <div
      onClick={() => !isSubmitting && onClose()}
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/75 backdrop-blur-md modal-backdrop-enter overflow-y-auto"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg modal-glass-shell modal-spring-enter border border-amber-500/30 rounded-3xl overflow-hidden flex flex-col text-slate-800 dark:text-slate-100 my-auto"
      >
        {/* Top Header Badge & Close Button */}
        <div className="relative px-6 pt-6 pb-4 border-b border-slate-200/80 dark:border-slate-800 flex items-start justify-between bg-amber-50/40 dark:bg-transparent">
          <div className="flex items-center gap-3.5">
            <div className="w-11 h-11 rounded-2xl bg-amber-500/15 border border-amber-500/30 text-amber-500 dark:text-amber-400 flex items-center justify-center shadow-xs shrink-0">
              {mode === 'upload' ? (
                <Upload size={22} className="text-emerald-600 dark:text-emerald-400" />
              ) : (
                <ShieldAlert size={22} className="text-amber-500 dark:text-amber-400 animate-pulse" />
              )}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="px-2 py-0.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-500/40">
                  {isContract ? 'Contract Stage' : 'Automated Stage'}
                </span>
                <span className="text-xs text-slate-500 dark:text-slate-400 font-semibold">
                  {isContract ? 'Stage 6 • Closing' : 'Stage 4 • 48h SLA'}
                </span>
              </div>
              <h2 className="text-lg font-black text-slate-900 dark:text-white mt-0.5 tracking-tight">
                {mode === 'upload' ? uploadLabel : `Move to ${stageLabel}`}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={isSubmitting}
            onClick={onClose}
            className="p-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-transparent dark:hover:bg-slate-800 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition-colors cursor-pointer disabled:opacity-50"
          >
            <X size={18} />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto">
          {/* Target Lead Summary Card */}
          <div className="p-4 rounded-2xl modal-inner-tile space-y-3">
            <div className="flex items-start justify-between">
              <div>
                <div className="text-[10px] font-extrabold uppercase text-slate-500 dark:text-slate-400">Selected Client</div>
                <div className="text-sm font-black text-slate-900 dark:text-white flex items-center gap-1.5 mt-0.5">
                  <User size={14} className="text-sky-600 dark:text-sky-400" />
                  <span>{deal.name}</span>
                </div>
              </div>
              {deal.service && (
                <span className="px-2.5 py-0.5 rounded-md text-[11px] font-bold bg-sky-100 dark:bg-sky-500/15 text-sky-600 dark:text-sky-300 border border-sky-200 dark:border-sky-500/30">
                  {deal.service}
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs text-slate-600 dark:text-slate-300 pt-2 border-t border-slate-200/80 dark:border-slate-800/80">
              {deal.phone && (
                <div className="flex items-center gap-2">
                  <Phone size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <span className="truncate">{deal.phone}</span>
                </div>
              )}
              {deal.email && (
                <div className="flex items-center gap-2">
                  <Mail size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <span className="truncate">{deal.email}</span>
                </div>
              )}
              {(deal.address || deal.location) && (
                <div className="flex items-center gap-2 sm:col-span-2">
                  <MapPin size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
                  <span className="truncate">{deal.address || deal.location}</span>
                </div>
              )}
            </div>
          </div>

          {mode === 'choose' ? (
            <>
              {/* Explanation Alert */}
              <div className="p-3.5 rounded-2xl modal-inner-tile bg-amber-50/60 dark:bg-amber-950/25 border border-amber-200/80 dark:border-amber-800/40 space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-bold text-amber-800 dark:text-amber-300">
                  <Sparkles size={14} />
                  <span>
                    {isContract
                      ? 'Attach or Build a Contract to Move to Contract Sent'
                      : 'Attach or Build an Estimate to Move to Estimate Sent'}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed font-normal">
                  {isContract
                    ? 'Choose whether to build a contract in the CRM Contract Studio or upload an existing contract PDF created outside the CRM.'
                    : 'Choose whether to build a proposal in Estimate Studio or upload an existing estimate PDF created outside the CRM.'}
                </p>
              </div>

              {/* Option 1: Build in Studio */}
              <button
                type="button"
                onClick={handleGoToStudio}
                className="w-full group flex items-center gap-4 p-4 rounded-2xl modal-inner-tile border-2 border-slate-200/80 dark:border-white/10 hover:border-[#087CAE] dark:hover:border-sky-500 hover:bg-sky-50/60 dark:hover:bg-sky-950/20 transition-all cursor-pointer text-left shadow-xs hover:shadow-md"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-[#087CAE] to-[#5BC3EF] text-white flex items-center justify-center shadow-md shadow-sky-500/25 shrink-0">
                  <PenLine size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white group-hover:text-[#087CAE] dark:group-hover:text-sky-400 transition-colors">
                    {studioLabel}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {isContract
                      ? 'Generate a CSLB-compliant roofing contract step by step with scope, payment schedule, and e-signature.'
                      : 'Create a custom 2-page proposal with our guided wizard — pricing, scope, photos & lock-in savings.'}
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-[#087CAE] dark:group-hover:text-sky-400 shrink-0 transition-colors"
                />
              </button>

              {/* Option 2: Upload Existing PDF */}
              <button
                type="button"
                onClick={() => setMode('upload')}
                data-testid="gated-modal-upload-option"
                className="w-full group flex items-center gap-4 p-4 rounded-2xl modal-inner-tile border-2 border-slate-200/80 dark:border-white/10 hover:border-emerald-500 dark:hover:border-emerald-500 hover:bg-emerald-50/60 dark:hover:bg-emerald-950/20 transition-all cursor-pointer text-left shadow-xs hover:shadow-md"
              >
                <div className="w-11 h-11 rounded-2xl bg-gradient-to-tr from-emerald-500 to-teal-400 text-white flex items-center justify-center shadow-md shadow-emerald-500/25 shrink-0">
                  <Upload size={20} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-black text-slate-900 dark:text-white group-hover:text-emerald-700 dark:group-hover:text-emerald-400 transition-colors">
                    {uploadLabel}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 leading-relaxed">
                    {isContract
                      ? 'Already have a contract created outside the CRM? Upload the PDF to attach it to this client and move them to Contract Sent.'
                      : 'Already have an estimate ready? Upload your PDF and send it directly to the client.'}
                  </div>
                </div>
                <ChevronRight
                  size={16}
                  className="text-slate-300 dark:text-slate-600 group-hover:text-emerald-500 shrink-0 transition-colors"
                />
              </button>

              <div className="flex items-center gap-2 text-[11.5px] text-slate-500 dark:text-slate-400 px-1">
                <Clock size={13} className="text-sky-600 dark:text-sky-400 shrink-0" />
                <span>
                  {isContract
                    ? 'Once a contract is sent or uploaded, this client automatically advances to Contract Sent.'
                    : 'Once sent, a 48-hour client review timer starts automatically before advancing to Follow-Up.'}
                </span>
              </div>
            </>
          ) : (
            <div className="space-y-4">
              <UploadPdfDropzone file={file} onFileChange={setFile} />

              {isContract ? (
                <>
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
                        Client Email <span className="font-semibold normal-case text-slate-400">(optional)</span>
                      </label>
                      <div className="relative">
                        <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                        <input
                          type="email"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          placeholder="client@example.com"
                          className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#087CAE] focus:ring-2 focus:ring-[#087CAE]/15 outline-none transition-all"
                        />
                      </div>
                    </div>
                  </div>

                  <div>
                    <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                      Contract / Move Note <span className="font-semibold normal-case text-slate-400">(optional)</span>
                    </label>
                    <div className="relative">
                      <FileText size={13} className="absolute left-3 top-2.5 text-slate-400 pointer-events-none" />
                      <textarea
                        rows={2}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        placeholder="e.g. External contract signed/sent via DocuSign..."
                        className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#087CAE] focus:ring-2 focus:ring-[#087CAE]/15 outline-none transition-all resize-none"
                      />
                    </div>
                  </div>

                  {email.trim() && (
                    <label className="flex items-center gap-2.5 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer select-none px-1">
                      <input
                        type="checkbox"
                        checked={sendEmail}
                        onChange={(e) => setSendEmail(e.target.checked)}
                        className="rounded border-slate-300 text-[#087CAE] focus:ring-[#087CAE]"
                      />
                      <span>Also email a copy of this uploaded contract to {email.trim()}</span>
                    </label>
                  )}
                </>
              ) : (
                <div>
                  <label className="block text-[10px] font-black uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1">
                    Client Email Address <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Mail size={13} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                    <input
                      type="email"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Client email address"
                      className="w-full pl-8 pr-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:border-[#087CAE] focus:ring-2 focus:ring-[#087CAE]/15 outline-none transition-all"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modal Footer Actions */}
        <div className="px-6 py-4 bg-slate-50/80 dark:bg-slate-950/80 border-t border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-3">
          {mode === 'upload' ? (
            <>
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setMode('choose')}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white flex items-center gap-1.5 transition-all cursor-pointer disabled:opacity-50"
              >
                <ArrowLeft size={13} />
                <span>Back</span>
              </button>

              <button
                type="button"
                disabled={isSubmitting || !file}
                onClick={handleUploadSubmit}
                data-testid="confirm-upload-gated-btn"
                className="btn-alive-sheen px-5 py-2.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-500 hover:from-emerald-500 hover:to-teal-400 text-white font-black text-xs flex items-center gap-2 shadow-lg shadow-emerald-500/20 transition-all cursor-pointer disabled:opacity-50"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 size={13} className="animate-spin" />
                    <span>Uploading…</span>
                  </>
                ) : (
                  <>
                    <Upload size={13} />
                    <span>{isContract ? 'Upload Contract & Move' : 'Upload & Send Estimate'}</span>
                    <ArrowRight size={13} />
                  </>
                )}
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-bold text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white transition-all cursor-pointer"
              >
                Cancel / Stay
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setMode('upload')}
                  className="px-4 py-2.5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 font-black text-xs flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  <Upload size={13} />
                  <span>{isContract ? 'Upload Contract PDF' : 'Upload Estimate PDF'}</span>
                </button>

                <button
                  type="button"
                  onClick={handleGoToStudio}
                  className="btn-alive-sheen px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 hover:to-amber-500 text-slate-950 font-black text-xs flex items-center gap-1.5 shadow-lg shadow-amber-500/20 transition-all hover:scale-[1.02] cursor-pointer"
                >
                  <Send size={13} />
                  <span>{isContract ? 'Open Contract Studio' : 'Open Estimates Builder'}</span>
                  <ArrowRight size={13} />
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
