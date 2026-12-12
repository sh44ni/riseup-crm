import React from 'react';
import {
  MapPin,
  Loader2,
  UserCheck,
  Edit3,
  UserCog,
  X,
} from 'lucide-react';

export interface DealModalHeaderProps {
  displayName: string;
  displayLocation: string;
  displayStageTitle: string;
  stagePillClass: string;
  displayId: string;
  isLoadingDetails: boolean;
  isUnassigned: boolean;
  canClaimLead: boolean;
  isClaiming: boolean;
  canReassignLead: boolean;
  onOpenClaimModal: () => void;
  onOpenEditContact: () => void;
  onOpenReassignModal: () => void;
  onClose: () => void;
}

export function DealModalHeader({
  displayName,
  displayLocation,
  displayStageTitle,
  stagePillClass,
  displayId,
  isLoadingDetails,
  isUnassigned,
  canClaimLead,
  isClaiming,
  canReassignLead,
  onOpenClaimModal,
  onOpenEditContact,
  onOpenReassignModal,
  onClose,
}: DealModalHeaderProps) {
  return (
    <div className="flex items-start justify-between gap-4 pb-1 shrink-0">
      <div className="min-w-0 flex-1">
        <div className="flex items-center gap-2 mb-1.5 flex-wrap">
          <span className={`text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-2xs uppercase tracking-wider ${stagePillClass}`}>
            {displayStageTitle}
          </span>
          <span className="font-mono text-[10px] font-bold px-2 py-0.5 rounded-md bg-slate-900/[0.05] dark:bg-white/[0.08] text-slate-500 dark:text-slate-400">
            ID: #{displayId.toUpperCase()}
          </span>
          {isLoadingDetails && (
            <Loader2 size={11} className="animate-spin text-sky-500" />
          )}
        </div>
        <h2 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight leading-tight truncate">
          {displayName}
        </h2>
        <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 font-semibold mt-1">
          <MapPin size={12} className="text-sky-600 dark:text-sky-400 shrink-0" />
          <span className="truncate">{displayLocation}</span>
        </div>
      </div>

      <div className="flex items-center gap-1.5 shrink-0 pt-0.5">
        {isUnassigned && canClaimLead && (
          <button
            type="button"
            onClick={onOpenClaimModal}
            disabled={isClaiming}
            className="btn-alive-sheen px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-50"
          >
            {isClaiming ? (
              <Loader2 size={12} className="animate-spin" />
            ) : (
              <UserCheck size={13} />
            )}
            <span>Claim Lead</span>
          </button>
        )}

        <button
          type="button"
          onClick={onOpenEditContact}
          className="px-2.5 py-1.5 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.07] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 border border-slate-300/70 dark:border-white/15 font-bold text-xs flex items-center gap-1.5 shadow-2xs hover:-translate-y-0.5 transition-all cursor-pointer"
          title="Edit Lead & Property Info"
        >
          <Edit3 size={12} className="text-sky-600 dark:text-sky-400" />
          <span>Edit Info</span>
        </button>

        {!isUnassigned && canReassignLead && (
          <button
            type="button"
            onClick={onOpenReassignModal}
            className="px-2.5 py-1.5 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.07] dark:hover:bg-white/[0.14] text-slate-700 dark:text-slate-200 border border-slate-300/70 dark:border-white/15 font-bold text-xs flex items-center gap-1.5 shadow-2xs hover:-translate-y-0.5 transition-all cursor-pointer"
            title="Reassign lead to another staff member"
          >
            <UserCog size={12} className="text-slate-500 dark:text-slate-400" />
            <span>Reassign</span>
          </button>
        )}

        <button
          type="button"
          onClick={onClose}
          className="w-8 h-8 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border border-slate-300/70 dark:border-white/15 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center hover:scale-105 active:scale-95 transition-all cursor-pointer"
          title="Close modal"
        >
          <X size={15} />
        </button>
      </div>
    </div>
  );
}
