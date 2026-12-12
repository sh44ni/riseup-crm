import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Shield, ShieldCheck, Award, Camera, CheckCircle2, ExternalLink, Printer, X, Plus, Download, Send, Loader2 } from 'lucide-react';
import { WarrantySummary, RoofSpecs, WarrantyCertificate, Client360Record } from '@/types/client360Types';
import { renderWarrantyPdf, sendWarrantyCertificate } from '@/api/warrantiesApi';
import { useCompany } from '@/context/CompanyContext';
import { BrandedWarrantyCertificatePreview } from './warranties/BrandedWarrantyCertificatePreview';

interface ClientWarrantiesTabProps {
  warranty: WarrantySummary;
  specs: RoofSpecs;
  client?: Client360Record;
  onIssueWarranty?: () => void;
  onRefresh?: () => void;
}

export function ClientWarrantiesTab({ warranty, specs, client, onIssueWarranty, onRefresh }: ClientWarrantiesTabProps) {
  const { company } = useCompany();
  const [selectedCert, setSelectedCert] = useState<WarrantyCertificate | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const photos = warranty.inspectionPhotos || [];
  const canIssue = Boolean(onIssueWarranty);

  useEffect(() => {
    if (!selectedCert) return;
    const handleKeyDown = (e: KeyboardEvent) => { if (e.key === 'Escape') setSelectedCert(null); };
    const originalOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = originalOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [selectedCert]);

  const flash = (type: 'ok' | 'err', text: string) => {
    setFeedback({ type, text });
    window.setTimeout(() => setFeedback(null), 4500);
  };

  const handleDownloadPdf = async (cert: WarrantyCertificate) => {
    if (cert.pdfUrl) { window.open(cert.pdfUrl, '_blank', 'noopener'); return; }
    setBusyId(`dl-${cert.id}`);
    try {
      const res = await renderWarrantyPdf(cert.id);
      window.open(res.pdfUrl || res.url, '_blank', 'noopener');
      onRefresh?.();
    } catch (err: unknown) {
      flash('err', err instanceof Error ? err.message : 'Could not generate warranty PDF.');
    } finally { setBusyId(null); }
  };

  const handleSendCert = async (cert: WarrantyCertificate) => {
    const email = cert.sentToEmail || client?.email || '';
    if (!email || email.toLowerCase() === 'no email') {
      flash('err', 'Please add an email address to this client profile before sending.');
      return;
    }
    setBusyId(`send-${cert.id}`);
    try {
      await sendWarrantyCertificate(cert.id, { customerEmail: email, customerPhone: client?.phone, customerName: client?.name });
      flash('ok', `Certificate ${cert.certNumber} sent via Email to ${email} (SMS queued).`);
      onRefresh?.();
    } catch (err: unknown) {
      flash('err', err instanceof Error ? err.message : 'Failed to send warranty certificate.');
    } finally { setBusyId(null); }
  };

  const clientFullAddress = client ? `${client.address}, ${client.city}, CA ${client.zip}` : `${specs.address}, ${specs.cityZip}`;

  return (
    <div className="space-y-6">
      <div className="light-glass-panel glossy-sheen rounded-2xl border border-slate-200/90 dark:border-white/10 p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2">
            <Award size={18} className="text-teal-600 dark:text-teal-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Warranty Certificates &amp; System Guarantee</h3>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-slate-300">
              {warranty.certificates.length} Active
            </span>
          </div>
          {onIssueWarranty && (
            <button
              type="button"
              onClick={onIssueWarranty}
              className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-blue-700 hover:from-sky-500 hover:to-blue-600 text-white text-xs font-extrabold shadow-sm transition-all cursor-pointer"
            >
              <Plus size={14} /> <span>Issue Warranty Certificate</span>
            </button>
          )}
        </div>

        {feedback && (
          <div role="status" className={`p-3 rounded-xl text-xs font-bold border ${feedback.type === 'ok' ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-500/30' : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-500/30'}`}>
            {feedback.text}
          </div>
        )}

        {warranty.certificates.length === 0 ? (
          <div className="p-8 rounded-xl modal-inner-tile border-dashed text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
            <Shield size={28} className="text-slate-300 dark:text-slate-600 mx-auto mb-1" />
            <div className="font-semibold text-slate-700 dark:text-slate-300">No Official Warranty Issued Yet</div>
            <p className="text-slate-400 dark:text-slate-500 max-w-md mx-auto">
              Generate a Rise Up branded 30-Year Material &amp; 10-Year Workmanship Warranty PDF for this client.
            </p>
            {onIssueWarranty && (
              <div className="pt-2">
                <button type="button" onClick={onIssueWarranty} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold shadow-xs transition-all cursor-pointer">
                  <Plus size={14} /> <span>Issue Warranty Certificate</span>
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {warranty.certificates.map((cert) => (
              <div key={cert.id} className="p-5 rounded-2xl bg-gradient-to-br from-emerald-50/80 via-teal-50/40 to-sky-50/30 dark:from-emerald-950/40 dark:via-teal-950/30 dark:to-sky-950/20 border border-emerald-200/90 dark:border-emerald-500/30 shadow-sm space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-xl bg-teal-600 text-white flex items-center justify-center font-bold shrink-0">
                      <ShieldCheck size={20} />
                    </div>
                    <div>
                      <h4 className="font-black text-sm text-slate-900 dark:text-white">{cert.type}</h4>
                      <p className="text-xs text-teal-700 dark:text-teal-400 font-medium">Rep: {cert.representativeName || cert.issuer}</p>
                    </div>
                  </div>
                  <span className="px-2.5 py-1 rounded-full text-[10px] font-black bg-emerald-100 dark:bg-emerald-900/60 text-emerald-800 dark:text-emerald-300 border border-emerald-300 dark:border-emerald-500/30 shrink-0">
                    {cert.termYears}-Year Term
                  </span>
                </div>

                <div className="p-3 rounded-xl modal-inner-tile text-xs space-y-1">
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Certificate #:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{cert.certNumber}</span>
                  </div>
                  <div className="flex justify-between gap-3">
                    <span className="text-slate-500 dark:text-slate-400 shrink-0">Underlayment:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {cert.materialSubtitle || 'WESTLAKE ROYAL™ TILESEAL™ HT'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Valid Through:</span>
                    <span className="font-bold text-emerald-700 dark:text-emerald-400">{cert.validUntil}</span>
                  </div>
                  {cert.sentToEmail && (
                    <div className="flex justify-between">
                      <span className="text-slate-500 dark:text-slate-400">Sent To:</span>
                      <span className="font-medium text-sky-700 dark:text-sky-400 truncate">{cert.sentToEmail}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-xs pt-1">
                  <span className="text-emerald-700 dark:text-emerald-400 font-semibold flex items-center gap-1">
                    <CheckCircle2 size={13} />
                    <span>CSLB #{company.licenseNumber} Registered</span>
                  </span>
                  <div className="flex items-center gap-2">
                    <button type="button" disabled={busyId === `dl-${cert.id}`} onClick={() => handleDownloadPdf(cert)} className="px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-800 border border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-200 font-bold hover:bg-slate-50 flex items-center gap-1 cursor-pointer">
                      {busyId === `dl-${cert.id}` ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />} <span>PDF</span>
                    </button>
                    {canIssue && (
                      <button type="button" disabled={busyId === `send-${cert.id}`} onClick={() => handleSendCert(cert)} className="px-2.5 py-1.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white font-bold flex items-center gap-1 cursor-pointer">
                        {busyId === `send-${cert.id}` ? <Loader2 size={12} className="animate-spin" /> : <Send size={12} />} <span>Send via SMS &amp; Email</span>
                      </button>
                    )}
                    <button type="button" onClick={() => setSelectedCert(cert)} className="text-sky-600 dark:text-sky-400 font-semibold hover:underline flex items-center gap-1 cursor-pointer">
                      <span>Preview</span> <ExternalLink size={12} />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Inspection Evidence & Photos */}
      <div className="light-glass-panel glossy-sheen rounded-2xl border border-slate-200/90 dark:border-white/10 p-5 shadow-sm space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10">
          <div className="flex items-center gap-2">
            <Camera size={18} className="text-sky-600 dark:text-sky-400" />
            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Roof Inspection Photographic Evidence</h3>
          </div>
          <span className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            {photos.length} Photo{photos.length === 1 ? '' : 's'} on Record
          </span>
        </div>
        {photos.length === 0 ? (
          <div className="p-8 rounded-xl modal-inner-tile border-dashed text-center text-xs text-slate-500 dark:text-slate-400">
            <Camera size={28} className="text-slate-300 dark:text-slate-600 mx-auto mb-1" />
            <div className="font-semibold text-slate-700 dark:text-slate-300">No Inspection Photos Uploaded Yet</div>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {photos.map((photo) => (
              <div key={photo.id} className="rounded-xl overflow-hidden modal-inner-tile group">
                <div className="relative aspect-video overflow-hidden">
                  <img src={photo.url} alt={photo.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded-md bg-black/70 text-white text-[10px] font-medium">{photo.severity}</span>
                </div>
                <div className="p-2.5">
                  <div className="font-semibold text-xs text-slate-900 dark:text-white truncate">{photo.title}</div>
                  <div className="text-[10px] text-slate-400 dark:text-slate-500 mt-0.5">{specs.address}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedCert &&
        createPortal(
          <div onClick={() => setSelectedCert(null)} className="fixed inset-0 z-[99999] modal-backdrop-enter flex items-center justify-center p-3 sm:p-5 bg-slate-950/65 backdrop-blur-md overflow-y-auto">
            <div onClick={(e) => e.stopPropagation()} className="modal-glass-shell modal-spring-enter rounded-3xl w-full max-w-4xl shadow-2xl overflow-hidden my-auto p-6 space-y-4 max-h-[92vh] flex flex-col">
              <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-white/10 shrink-0">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={20} className="text-teal-600 dark:text-teal-400" />
                  <h3 className="font-bold text-base text-slate-900 dark:text-white">Official Warranty Certificate ({selectedCert.certNumber})</h3>
                </div>
                <button type="button" onClick={() => setSelectedCert(null)} className="w-8 h-8 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center text-slate-400 hover:text-slate-700 cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <div className="flex-1 overflow-y-auto">
                <BrandedWarrantyCertificatePreview
                  data={{
                    certNumber: selectedCert.certNumber,
                    templateKey: selectedCert.templateKey || 'combined_30_10',
                    customerName: client?.name || 'Valued Homeowner',
                    propertyAddress: clientFullAddress,
                    projectTitle: selectedCert.projectTitle || 'Tile Roof Re-Layment & Underlayment System',
                    materialSubtitle: selectedCert.materialSubtitle || 'WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT',
                    representativeName: selectedCert.representativeName || client?.assignedRep?.name || 'Marc Sarellano',
                    representativeEmail: selectedCert.representativeEmail || 'marc@riseuprac.com',
                    signatureType: selectedCert.signatureType || 'typed',
                    signatureData: selectedCert.signatureData || null,
                    issueDate: selectedCert.startDate || 'Issued',
                    expirationDate: selectedCert.validUntil,
                  }}
                />
              </div>
              <div className="flex justify-end gap-2 pt-2 shrink-0">
                <button type="button" onClick={() => handleDownloadPdf(selectedCert)} className="px-4 py-2 rounded-xl text-xs font-bold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-white/10 hover:bg-slate-200 flex items-center gap-1.5 cursor-pointer">
                  <Printer size={14} /> <span>Open / Print PDF</span>
                </button>
                {canIssue && (
                  <button type="button" onClick={() => handleSendCert(selectedCert)} className="px-4 py-2 rounded-xl text-xs font-bold text-white bg-sky-600 hover:bg-sky-500 flex items-center gap-1.5 cursor-pointer">
                    <Send size={14} /> <span>Send via SMS &amp; Email</span>
                  </button>
                )}
                <button type="button" onClick={() => setSelectedCert(null)} className="px-5 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-slate-800 cursor-pointer">
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
