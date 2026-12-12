import React from 'react';
import { Clock, MapPin, Eye, Plus, Check, User } from 'lucide-react';
import { EnrichedDeal } from '../pipelineTypes';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { UnifiedCalendarItem, MONTH_NAMES } from './calendarViewTypes';

interface PipelineCalendarAgendaProps {
  viewMonth: number;
  viewYear: number;
  items: UnifiedCalendarItem[];
  canViewFinances: boolean;
  onSelectDeal: (deal: EnrichedDeal) => void;
  onEditOperation: (event: TeamOperationEvent) => void;
  onToggleOperationStatus: (eventId: string) => void;
  onScheduleNewOperation: () => void;
}

export function PipelineCalendarAgenda({
  viewMonth,
  viewYear,
  items,
  canViewFinances,
  onSelectDeal,
  onEditOperation,
  onToggleOperationStatus,
  onScheduleNewOperation,
}: PipelineCalendarAgendaProps) {
  const sortedItems = items.slice().sort((a, b) => {
    if (a.year !== b.year) return a.year - b.year;
    if (a.month !== b.month) return a.month - b.month;
    return a.dayNumber - b.dayNumber;
  });

  return (
    <div className="rounded-2xl light-glass-panel border border-white/85 dark:border-white/10 shadow-xs overflow-hidden p-3.5 space-y-3">
      <div className="flex items-center justify-between pb-2 border-b border-slate-200/70 dark:border-white/10">
        <div>
          <h3 className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100 tracking-tight">
            {MONTH_NAMES[viewMonth]} {viewYear} Chronological Schedule &amp; Agenda
          </h3>
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium">
            Showing {sortedItems.length} scheduled site visits, follow-ups &amp; team operations
          </span>
        </div>
        <button
          type="button"
          onClick={onScheduleNewOperation}
          className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 text-white font-bold text-[10.5px] flex items-center gap-1 shadow-2xs transition-all cursor-pointer btn-alive-sheen"
        >
          <Plus size={12} className="stroke-[2.5]" />
          <span>Schedule Operation</span>
        </button>
      </div>

      {sortedItems.length === 0 ? (
        <div className="py-8 text-center space-y-2">
          <div className="text-xs font-bold text-slate-600 dark:text-slate-300">
            No scheduled events in {MONTH_NAMES[viewMonth]} {viewYear}
          </div>
          <p className="text-[11px] text-slate-400 dark:text-slate-500">
            Unscheduled pipeline leads stay on the Kanban board until given an appointment or follow-up date.
          </p>
        </div>
      ) : (
        <div className="space-y-2">
          {sortedItems.map((item) => {
            const isDone = Boolean(item.completed);
            const canToggle = Boolean(item.operation && item.operation.id.startsWith('task-'));

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (item.deal) {
                    onSelectDeal(item.deal);
                  } else if (item.operation) {
                    onEditOperation(item.operation);
                  }
                }}
                style={{
                  borderLeftColor: item.accentColor,
                  borderLeftWidth: '3.5px',
                }}
                className={`p-2.5 rounded-xl liquid-glass-tile hover:bg-white/90 dark:hover:bg-slate-800/80 transition-all cursor-pointer flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs group ${
                  isDone ? 'opacity-70' : ''
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="px-2 py-1 rounded-lg bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-500/30 text-sky-600 dark:text-sky-400 font-black text-center shrink-0 min-w-[55px]">
                    <div className="text-[9px] uppercase tracking-wider text-slate-400 dark:text-slate-500">
                      {MONTH_NAMES[item.month]?.slice(0, 3)}
                    </div>
                    <div className="text-sm font-black">{item.dayNumber}</div>
                  </div>

                  {canToggle && item.operation && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleOperationStatus(item.operation!.id);
                      }}
                      title={isDone ? 'Mark active' : 'Mark completed'}
                      className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all cursor-pointer shrink-0 ${
                        isDone
                          ? 'bg-emerald-500 border-emerald-600 text-white'
                          : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500 bg-white dark:bg-slate-900'
                      }`}
                    >
                      {isDone && <Check size={11} className="stroke-[3]" />}
                    </button>
                  )}

                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 transition-colors truncate ${
                          isDone ? 'line-through text-slate-400 dark:text-slate-500' : ''
                        }`}
                      >
                        {item.title}
                      </span>
                      <span className={`text-[8.5px] px-1.5 py-0.5 rounded-md font-bold ${item.badgeClass}`}>
                        {item.badgeLabel}
                      </span>
                    </div>

                    <div className="flex items-center gap-2 text-[10.5px] text-slate-500 dark:text-slate-400 mt-0.5 flex-wrap">
                      <span className="flex items-center gap-0.5">
                        <Clock size={10} className="text-slate-400" />
                        {item.timeSlot}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-0.5">
                        <MapPin size={10} className="text-sky-600" />
                        {item.location}
                      </span>
                      {item.assignedToName && (
                        <>
                          <span>•</span>
                          <span className="flex items-center gap-0.5">
                            <User size={10} className="text-slate-400" />
                            {item.assignedToName}
                          </span>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 self-end sm:self-auto shrink-0">
                  {item.stageTitle && item.stagePillClass && (
                    <span className={`text-[9px] font-black px-2 py-0.5 rounded-full ${item.stagePillClass}`}>
                      {item.stageTitle}
                    </span>
                  )}
                  {item.kind === 'deal' && (
                    canViewFinances && item.value && item.value > 0 ? (
                      <span className="text-xs font-bold text-slate-800 dark:text-slate-200">
                        ${item.value.toLocaleString()}
                      </span>
                    ) : (
                      <span className="text-xs font-medium text-slate-400">—</span>
                    )
                  )}
                  <Eye size={13} className="text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200" />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
