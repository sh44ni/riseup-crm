import React from 'react';
import { FileText, Calendar, Info, ArrowRight } from 'lucide-react';
import { PublicContractData } from '@/types/contractStudioTypes';

export interface Step1OverviewScopeProps {
  contract: PublicContractData;
  agreeScope: boolean;
  onAgreeScopeChange: (agreed: boolean) => void;
  onContinue: () => void;
}

export function Step1OverviewScope({
  contract,
  agreeScope,
  onAgreeScopeChange,
  onContinue,
}: Step1OverviewScopeProps) {
  return (
    <div className="space-y-6">
      <div className="light-glass-panel glossy-sheen border border-slate-200/80 dark:border-white/10 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
        <div className="border-b border-slate-200/60 dark:border-white/10 pb-5">
          <span className="text-[11px] font-extrabold uppercase tracking-wider text-brand-600 dark:text-sky-300 bg-sky-50/80 dark:bg-sky-950/60 px-3 py-1 rounded-full border border-sky-200/60 dark:border-sky-800/60">
            Step 1 of 4 &bull; Home Improvement Contract Overview
          </span>
          <h1 className="text-2xl font-bold text-slate-800 dark:text-slate-100 mt-3">
            Welcome, {contract.clientName}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Please review your California Home Improvement Contract specifications, project dates, and roofing scope of work.
          </p>
        </div>

        {/* Statutory Entitlement Notice */}
        <div className="p-4 bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200 dark:border-amber-800/60 rounded-2xl flex items-start gap-3 text-xs text-amber-950 dark:text-amber-200 leading-relaxed font-semibold">
          <Info size={18} className="text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
          <div>
            <strong>California Statutory Entitlement:</strong> You are entitled to a completely filled in copy of this agreement, signed by both you and the Contractor, before any work may be started.
          </div>
        </div>

        {/* Agreement Parties & Licensing Warranty */}
        <div className="p-4 modal-inner-tile rounded-2xl text-xs text-slate-700 dark:text-slate-300 space-y-2 leading-relaxed">
          <div className="font-bold text-slate-900 dark:text-slate-100 text-sm">
            Contract Agreement Parties:
          </div>
          <p>
            This contract (“Contract”) is between <strong>{contract.clientName}</strong> (the “Client”) and <strong>Rise Up Roofing and Construction, Inc.</strong>
            {contract.contractorSignatoryName ? (
              <> / <strong>{contract.contractorSignatoryName}</strong></>
            ) : null}{' '}
            (the “Contractor”).
          </p>
          <div className="p-3 bg-white/80 dark:bg-slate-900/70 rounded-xl border border-slate-200/80 dark:border-white/10 space-y-1">
            <div>
              <strong>A. Licensing:</strong> The Contractor warrants that the Contractor currently holds a valid license, <strong>#1096492 (B/C39/C46)</strong>, under the laws of the State of California to perform the work. The work performed will be done so in compliance with all applicable local, state, or federal statutes and regulations.
            </div>
          </div>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 pt-1 flex flex-wrap gap-x-5 gap-y-1">
            <span>Salesperson: <strong>{contract.salespersonName || 'Marc Sarellano'}</strong></span>
            <span>Contract Date: <strong>{contract.contractDate}</strong></span>
            <span>Contract Reference: <strong className="font-mono text-slate-800 dark:text-slate-200">{contract.contractNumber}</strong></span>
          </div>
        </div>

        {/* Project Timetable (3 Dates) */}
        <div className="space-y-2">
          <div className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
            Project Timetable (Clauses b, c, d)
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 modal-inner-tile rounded-2xl space-y-1">
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                b. Approximate Start Date
              </div>
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Calendar size={14} className="text-sky-600 dark:text-sky-400" />
                {contract.approxStartDate}
              </div>
            </div>

            <div className="p-3.5 modal-inner-tile rounded-2xl space-y-1">
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                c. Substantial Commencement
              </div>
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Calendar size={14} className="text-amber-500 dark:text-amber-400" />
                {contract.substantialCommencementDate}
              </div>
            </div>

            <div className="p-3.5 modal-inner-tile rounded-2xl space-y-1">
              <div className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                d. Approximate Completion
              </div>
              <div className="text-sm font-extrabold text-slate-800 dark:text-slate-100 flex items-center gap-1.5">
                <Calendar size={14} className="text-emerald-600 dark:text-emerald-400" />
                {contract.approxCompletionDate}
              </div>
            </div>
          </div>
        </div>

        {/* Scope of Work Breakdown (Clause B.a) */}
        <div className="space-y-3 pt-1">
          <div className="flex items-center justify-between">
            <h3 className="text-base font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
              <FileText size={18} className="text-brand-600 dark:text-sky-400" />
              {contract.scopeTitle || 'Scope of Work & Project Specifications'}
            </h3>
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400 font-mono">
              {contract.contractPrice}
            </span>
          </div>
          <div className="text-xs italic text-slate-600 dark:text-slate-300 modal-inner-tile p-3 rounded-xl leading-relaxed">
            {contract.scopeIntro}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
            {contract.scopeSections.map((sec, i) => (
              <div
                key={i}
                className="p-4 modal-inner-tile rounded-2xl shadow-xs space-y-1.5 hover:border-slate-300 dark:hover:border-white/20 transition-colors"
              >
                <h4 className="font-bold text-xs text-slate-900 dark:text-slate-100">{sec.heading}</h4>
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">{sec.text}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Incorporated Documents (Clause e) & Extra Work / Change Orders (Clause f) */}
        <div className="p-4 modal-inner-tile rounded-2xl text-xs text-slate-700 dark:text-slate-300 space-y-3 leading-relaxed">
          <div>
            <strong className="text-slate-900 dark:text-slate-100">e. List of documents incorporated into this Agreement:</strong>
            <ul className="list-disc list-inside mt-1 space-y-0.5 text-slate-600 dark:text-slate-300 pl-1">
              <li><span className="font-semibold text-slate-700 dark:text-slate-200">Exhibit A</span> – Notice of Cancellation Form</li>
              <li><span className="font-semibold text-slate-700 dark:text-slate-200">Exhibit B</span> – Extra Work or Change Order Form (if applicable)</li>
            </ul>
          </div>

          <div className="border-t border-slate-200/80 dark:border-white/10 pt-2 space-y-1.5">
            <strong className="text-slate-900 dark:text-slate-100">f. Note About Extra Work and Change Orders:</strong>
            <p className="text-slate-600 dark:text-slate-300">
              Extra Work and Change Orders become part of the contract once the order is prepared in writing and signed by the parties prior to commencement of work covered by the new order in substantially the same form as attached as Exhibit B. The order must describe the scope of extra work or change, the cost to be added or subtracted, and the effect the order will have on progress payments or completion date.
            </p>
          </div>
        </div>

        {/* Cancellation Contact Notice */}
        <div className="p-3 modal-inner-tile rounded-xl text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
          <strong>Notice of Cancellation Location:</strong> A Notice of Cancellation may be sent to Rise Up Roofing and Construction, Inc. at 2182 S El Camino Real, Suite 202, Oceanside, CA 92054 or by email at <strong>{contract.cancellationEmail}</strong>.
        </div>

        {/* Acknowledgment Checkbox */}
        <label className="flex items-start gap-3 p-4 bg-sky-50/70 dark:bg-sky-950/40 border border-sky-200/70 dark:border-sky-800/50 rounded-2xl cursor-pointer">
          <input
            type="checkbox"
            checked={agreeScope}
            onChange={(e) => onAgreeScopeChange(e.target.checked)}
            className="mt-0.5 w-4 h-4 rounded text-brand-600 focus:ring-brand-600 cursor-pointer"
          />
          <span className="text-xs text-slate-700 dark:text-slate-200 font-semibold leading-relaxed">
            I have read and confirm that the project location ({contract.projectAddress}), roofing scope of work, project specifications, and timeline accurately reflect my agreement.
          </span>
        </label>

        {/* Next Button */}
        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={onContinue}
            disabled={!agreeScope}
            className="py-3 px-6 bg-brand-600 hover:bg-brand-700 disabled:opacity-50 disabled:cursor-not-allowed text-white font-bold text-sm rounded-xl flex items-center gap-2 shadow-md transition-all cursor-pointer btn-alive-sheen"
          >
            <span>Continue to Payment Schedule</span>
            <ArrowRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
