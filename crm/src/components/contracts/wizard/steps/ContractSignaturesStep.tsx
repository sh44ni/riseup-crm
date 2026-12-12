import React from 'react';
import { useNavigate } from 'react-router-dom';
import { ContractStudioData } from '@/types/contractStudioTypes';
import { FileText, PenTool, Info, Lock, Loader2, ArrowRight, RotateCcw } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';

/** Company signature status as seen by the contract wizard. */
export interface WizardSignatureStatus {
  loading: boolean;
  configured: boolean;
  signerName: string;
  signerTitle: string;
  error: string | null;
}

interface StepProps {
  data: ContractStudioData;
  onDataChange: (updates: Partial<ContractStudioData>) => void;
  signatureStatus: WizardSignatureStatus;
  onRetrySignatureStatus?: () => void;
}

function SignatureLockedCard({
  status,
  onRetry,
}: {
  status: WizardSignatureStatus;
  onRetry?: () => void;
}) {
  const navigate = useNavigate();
  const { canSignature } = useAuth();
  const canEdit = canSignature('edit');

  return (
    <div
      data-testid="contract-signature-locked"
      className="p-4 rounded-xl border border-amber-300 dark:border-amber-700/70 bg-amber-50/80 dark:bg-amber-950/50 text-amber-900 dark:text-amber-200 space-y-3"
    >
      <div className="flex items-start gap-2.5">
        <div className="w-8 h-8 rounded-lg bg-amber-100 dark:bg-amber-900/50 border border-amber-200 dark:border-amber-700/60 flex items-center justify-center text-amber-700 dark:text-amber-300 shrink-0">
          <Lock size={15} />
        </div>
        <div>
          <h4 className="text-sm font-bold">Contract signature locked</h4>
          <p className="text-xs text-amber-800/90 dark:text-amber-300/90 mt-0.5 leading-relaxed">
            {status.error
              ? `We couldn’t verify the company signature (${status.error}).`
              : 'The company signature (Edith Guerrero) has not been set up. Contracts can’t be sent or counter-signed until it is.'}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-end gap-2 pt-2 border-t border-amber-200/80 dark:border-amber-800/60">
        {status.error && onRetry && (
          <button
            type="button"
            onClick={onRetry}
            className="px-3 py-1.5 rounded-lg text-xs font-bold text-amber-800 dark:text-amber-200 hover:bg-amber-100 dark:hover:bg-amber-900/40 border border-amber-300 dark:border-amber-700 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw size={12} /> Retry
          </button>
        )}
        {canEdit ? (
          <button
            type="button"
            onClick={() => navigate('/settings?tab=signature')}
            className="px-3.5 py-1.5 rounded-lg bg-brand-600 hover:bg-brand-700 text-white text-xs font-bold flex items-center gap-1.5 cursor-pointer"
          >
            <PenTool size={12} /> Set up now <ArrowRight size={12} />
          </button>
        ) : (
          <span className="text-xs font-semibold text-amber-700 dark:text-amber-300">Ask an admin with Edit access.</span>
        )}
      </div>
    </div>
  );
}

export function ContractSignaturesStep({ data, onDataChange, signatureStatus, onRetrySignatureStatus }: StepProps) {
  const isCounterSigned = Boolean(data.isCounterSigned);
  const isLocked = !isCounterSigned && !signatureStatus.loading && !signatureStatus.configured;
  // Prefer the live company signatory; executed contracts keep whatever was stamped at counter-sign time.
  const signatoryName = isCounterSigned
    ? data.contractorSignatoryName || data.contractorSignatureName || signatureStatus.signerName
    : signatureStatus.signerName || data.contractorSignatoryName || '';
  const signatoryTitle = isCounterSigned
    ? data.contractorSignatoryTitle || data.contractorTitle || signatureStatus.signerTitle
    : signatureStatus.signerTitle || data.contractorSignatoryTitle || '';

  return (
    <div className="space-y-6">
      {isLocked && <SignatureLockedCard status={signatureStatus} onRetry={onRetrySignatureStatus} />}
      {/* 1. Page 5 General Contract Provisions */}
      <div className="space-y-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-2">
          <FileText size={16} className="text-brand-600 dark:text-sky-400" /> General Contract Provisions
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              G. Representations &amp; Authority
            </label>
            <textarea
              rows={3}
              value={data.representationsText}
              onChange={(e) => onDataChange({ representationsText: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              H. General Provisions &amp; Code Compliance
            </label>
            <textarea
              rows={3}
              value={data.generalProvisionsText}
              onChange={(e) => onDataChange({ generalProvisionsText: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              I. Term &amp; Termination
            </label>
            <textarea
              rows={2}
              value={data.termTerminationText}
              onChange={(e) => onDataChange({ termTerminationText: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider">
              J. Performance &amp; Payment Bond
            </label>
            <textarea
              rows={2}
              value={data.bondText}
              onChange={(e) => onDataChange({ bondText: e.target.value })}
              className="w-full px-3 py-2 recessed-glass-input rounded-xl text-xs font-medium text-slate-700 dark:text-slate-200 focus:outline-none focus:border-brand-600 dark:focus:border-sky-400 transition-colors leading-relaxed"
            />
          </div>
        </div>
      </div>

      {/* 2. Execution of Agreement Signatures */}
      <div className="space-y-3 border-t border-slate-200/70 dark:border-white/10 pt-4">
        <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2 border-b border-slate-200/70 dark:border-white/10 pb-2">
          <PenTool size={16} className="text-brand-600 dark:text-sky-400" /> Execution Signatures
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {/* Contractor Signature Preview (single company signature) */}
          <div className="modal-inner-tile rounded-xl p-4 space-y-2" data-testid="contractor-signature-card">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                Contractor Signature
              </span>
              <span
                className={`text-[10px] font-bold px-2 py-0.5 rounded border ${
                  isCounterSigned
                    ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                    : isLocked
                    ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                    : 'bg-purple-50 dark:bg-purple-950/60 text-purple-700 dark:text-purple-300 border-purple-200 dark:border-purple-800/60'
                }`}
              >
                {isCounterSigned
                  ? 'Counter-Signed'
                  : signatureStatus.loading
                  ? 'Checking…'
                  : isLocked
                  ? 'Locked'
                  : 'Applied on counter-sign'}
              </span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 recessed-glass-input p-3 rounded-lg">
              <div className="font-bold text-slate-900 dark:text-slate-100">Rise Up Roofing and Construction, Inc.</div>
              {signatureStatus.loading && !isCounterSigned ? (
                <div className="flex items-center gap-1.5 text-slate-400">
                  <Loader2 size={12} className="animate-spin" /> Loading company signature…
                </div>
              ) : isLocked ? (
                <div className="flex items-center gap-1.5 italic text-slate-400">
                  <Lock size={12} /> Not set up — signatory unavailable
                </div>
              ) : (
                <div>
                  Signatory: <span className="font-semibold text-slate-800 dark:text-slate-100">{signatoryName}</span> &bull; Title:{' '}
                  <span className="font-semibold text-slate-800 dark:text-slate-100">{signatoryTitle}</span>
                </div>
              )}
              <div className="text-[11px] text-slate-400 dark:text-slate-500">License: B/C39/C46 • #1096492</div>
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              {isCounterSigned
                ? 'Contract has been counter-signed with the company signature.'
                : isLocked
                ? 'The company signature must be set up before this contract can be sent.'
                : 'Name and title are pre-printed on the contract. The signature itself is applied when the contract is counter-signed.'}
            </p>
          </div>

          {/* Client Signature Preview */}
          <div className="modal-inner-tile rounded-xl p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-700 dark:text-slate-200 uppercase tracking-wider">
                Client Signature
              </span>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                {data.isSigned ? 'Signed by Client' : 'Pending Client Portal'}
              </span>
            </div>
            <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1 recessed-glass-input p-3 rounded-lg">
              <div className="font-bold text-slate-900 dark:text-slate-100">{data.clientName || 'Selected Client'}</div>
              <div>
                Address:{' '}
                <span className="font-semibold text-slate-800 dark:text-slate-100">
                  {data.projectAddress ? `${data.projectAddress}${data.city ? `, ${data.city}` : ''}` : '—'}
                </span>
              </div>
              <div className="italic text-slate-400 dark:text-slate-500 pt-1">
                {data.isSigned
                  ? '✓ Client E-Signature Applied'
                  : 'Will be signed by client via signing portal'}
              </div>
            </div>
            <p className="text-[11px] text-slate-400 dark:text-slate-500">
              Stays empty in the draft. Populates automatically when the client submits via the
              signing portal.
            </p>
          </div>
        </div>
      </div>

      {/* 3. California Right to Cancel Addendum Note */}
      <div className="flex items-start gap-2 p-3.5 bg-amber-50/70 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 rounded-xl text-xs text-amber-900 dark:text-amber-200">
        <Info size={16} className="text-amber-700 dark:text-amber-400 mt-0.5 shrink-0" />
        <span>
          <b>Right to Cancel Initials:</b> Page 5 contains statutory Three-Day and Five-Day (65+)
          receipt acknowledgment checkboxes. These remain blank in the wizard draft and are
          initialed directly by the client during online signing.
        </span>
      </div>
    </div>
  );
}


