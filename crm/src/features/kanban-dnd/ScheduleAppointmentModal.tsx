import React from 'react';
import { createPortal } from 'react-dom';
import { Calendar, X, ArrowRight } from 'lucide-react';
import { CrmDateTimePicker } from '@/components/common/CrmDateTimePicker';

export interface ScheduleAppointmentModalProps {
  isOpen: boolean;
  dealName: string;
  dateTime: string;
  onDateTimeChange: (val: string) => void;
  isScheduling: boolean;
  onConfirm: (skipDate?: boolean) => void;
  onCancel: () => void;
}

export function ScheduleAppointmentModal({
  isOpen,
  dealName,
  dateTime,
  onDateTimeChange,
  isScheduling,
  onConfirm,
  onCancel,
}: ScheduleAppointmentModalProps) {
  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[99999] flex items-center justify-center p-4 bg-slate-900/45 dark:bg-slate-950/70 backdrop-blur-md modal-backdrop-enter"
      onClick={onCancel}
    >
      {/* Ambient Caustic Light Orbs */}
      <div className="fixed top-1/4 left-1/3 w-80 h-80 bg-sky-400/20 rounded-full blur-[100px] pointer-events-none" />
      <div className="fixed bottom-1/4 right-1/3 w-72 h-72 bg-purple-400/15 rounded-full blur-[90px] pointer-events-none" />

      <div
        className="relative w-full max-w-md rounded-3xl modal-glass-shell modal-spring-enter p-6 space-y-5 text-slate-800 dark:text-slate-100"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="absolute inset-x-0 top-0 h-px bg-gradient-to-r from-transparent via-white dark:via-white/25 to-transparent pointer-events-none" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-gradient-to-tr from-sky-600 to-sky-400 text-white flex items-center justify-center shadow-md shadow-sky-500/20 shrink-0">
              <Calendar size={19} />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="font-black text-base text-slate-900 dark:text-white tracking-tight">
                  Schedule Site Visit
                </h2>
                <span className="text-[9.5px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-purple-100 dark:bg-purple-500/20 text-purple-700 dark:text-purple-300 border border-purple-200/80 dark:border-purple-500/30">
                  Est. Scheduled
                </span>
              </div>
              <p className="text-xs font-semibold text-slate-600 dark:text-slate-300 truncate mt-0.5">
                {dealName}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onCancel}
            disabled={isScheduling}
            className="w-8 h-8 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.07] dark:hover:bg-white/[0.14] border border-slate-300/70 dark:border-white/15 text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
            title="Cancel"
          >
            <X size={15} />
          </button>
        </div>

        {/* Date & Time Picker Card */}
        <div className="p-4 rounded-2xl modal-inner-tile space-y-2">
          <label className="block text-[10px] font-extrabold text-slate-500 dark:text-slate-400 uppercase tracking-wider">
            Appointment Date &amp; Time
          </label>
          <CrmDateTimePicker
            value={dateTime}
            onChange={onDateTimeChange}
            placeholder="Select date & time..."
          />
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400 font-medium">
            Syncs automatically with the Command Center &amp; Master Calendar.
          </p>
        </div>

        {/* Actions Footer */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <button
            type="button"
            onClick={onCancel}
            disabled={isScheduling}
            className="px-3.5 py-2 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-300/70 dark:border-white/10 text-slate-600 dark:text-slate-300 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
          >
            Cancel
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => onConfirm(true)}
              disabled={isScheduling}
              className="px-3.5 py-2 rounded-xl bg-white/65 hover:bg-white/95 dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-300/70 dark:border-white/10 text-slate-700 dark:text-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-50"
            >
              Move Without Date
            </button>
            <button
              type="button"
              onClick={() => onConfirm(false)}
              disabled={!dateTime || isScheduling}
              className="btn-alive-sheen px-4 py-2 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 hover:from-sky-700 hover:to-sky-600 text-white text-xs font-bold shadow-sm shadow-sky-500/25 disabled:opacity-50 disabled:cursor-not-allowed transition-all cursor-pointer flex items-center gap-1.5"
            >
              <span>{isScheduling ? 'Scheduling...' : 'Confirm & Move'}</span>
              <ArrowRight size={13} />
            </button>
          </div>
        </div>
      </div>
    </div>,
    document.body
  );
}
