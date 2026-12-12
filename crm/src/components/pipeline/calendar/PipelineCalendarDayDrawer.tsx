import React from 'react';
import { Clock, MapPin, Plus, Check, Edit3, Trash2, User } from 'lucide-react';
import { EnrichedDeal } from '../pipelineTypes';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { UnifiedCalendarItem, MONTH_NAMES } from './calendarViewTypes';
import { useAuth } from '@/context/AuthContext';
import {
  canCreateTask,
  canDeleteTaskItem,
  canEditTaskItem,
  type TaskAuthContext,
} from '@/utils/taskPermissions';

interface PipelineCalendarDayDrawerProps {
  viewMonth: number;
  viewYear: number;
  activeDay: number;
  isToday: boolean;
  items: UnifiedCalendarItem[];
  canViewFinances: boolean;
  onSelectDeal: (deal: EnrichedDeal) => void;
  onScheduleNewOperation: () => void;
  onToggleOperationStatus: (eventId: string) => void;
  onEditOperation: (event: TeamOperationEvent) => void;
  onDeleteOperation: (eventId: string) => void;
}

export function PipelineCalendarDayDrawer({
  viewMonth,
  viewYear,
  activeDay,
  isToday,
  items,
  canViewFinances,
  onSelectDeal,
  onScheduleNewOperation,
  onToggleOperationStatus,
  onEditOperation,
  onDeleteOperation,
}: PipelineCalendarDayDrawerProps) {
  const { user, isOwner, hasPermission, getScope } = useAuth();
  const taskAuth: TaskAuthContext = {
    userId: user?.id,
    isOwner,
    hasPermission,
    getScope,
  };
  const canCreate = isOwner || canCreateTask(taskAuth) || hasPermission('calendar.create_event');

  return (
    <div className="mt-2 p-3.5 rounded-2xl bg-white/80 dark:bg-slate-900/75 border border-white/85 dark:border-white/10 backdrop-blur-md shadow-xs space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/10">
        <div className="flex items-center gap-2">
          <span className="text-xs sm:text-sm font-black text-slate-900 dark:text-slate-100">
            {MONTH_NAMES[viewMonth]} {activeDay}, {viewYear} Schedule
          </span>
          {isToday && (
            <span className="text-[9px] font-black px-1.5 py-0.5 rounded bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-400 border border-sky-300 dark:border-sky-500/40 uppercase tracking-wider">
              Today
            </span>
          )}
          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold">
            ({items.length} {items.length === 1 ? 'item' : 'items'} scheduled)
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-[10px] text-slate-400 dark:text-slate-500 hidden sm:inline">
            Synced with Team Operations Calendar
          </span>
          {canCreate && (
            <button
              type="button"
              onClick={onScheduleNewOperation}
              className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 hover:opacity-95 text-white font-bold text-[10.5px] flex items-center gap-1 shadow-2xs transition-all cursor-pointer"
            >
              <Plus size={12} className="stroke-[2.5]" />
              <span>Schedule Operation</span>
            </button>
          )}
        </div>
      </div>

      {items.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
          {items.map((item) => {
            const isDone = Boolean(item.completed);
            const op = item.operation;
            const canToggle = Boolean(op && op.id.startsWith('task-'));
            const isTaskOp = Boolean(op && (op.sourceType === 'task' || op.id.startsWith('task-')));
            const ownership = op
              ? { createdByUserId: op.createdByUserId, assignedToUserId: op.assignedToUserId }
              : {};
            const canEditThis = op
              ? isTaskOp
                ? canEditTaskItem(ownership, taskAuth) || hasPermission('calendar.create_event')
                : isOwner || hasPermission('calendar.create_event')
              : false;
            const canDeleteThis = op
              ? isTaskOp
                ? canDeleteTaskItem(ownership, taskAuth)
                : isOwner ||
                  hasPermission('calendar.create_event') ||
                  (op.entityType === 'lead' && hasPermission('leads.delete')) ||
                  (op.entityType === 'job' && hasPermission('jobs.delete'))
              : false;

            return (
              <div
                key={item.id}
                onClick={() => {
                  if (item.deal) {
                    onSelectDeal(item.deal);
                  } else if (op && canEditThis) {
                    onEditOperation(op);
                  }
                }}
                style={{
                  borderLeftColor: item.accentColor,
                  borderLeftWidth: '3.5px',
                }}
                className={`p-2.5 rounded-xl liquid-glass-tile hover:-translate-y-0.5 transition-all cursor-pointer shadow-2xs space-y-1.5 group ${
                  isDone ? 'opacity-70 bg-slate-50/70 dark:bg-slate-800/40' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {canToggle && op && (
                      <button
                        type="button"
                        disabled={!canEditThis}
                        onClick={(e) => {
                          e.stopPropagation();
                          if (canEditThis) onToggleOperationStatus(op.id);
                        }}
                        title={
                          !canEditThis
                            ? 'You do not have permission to update this task'
                            : isDone
                            ? 'Mark active'
                            : 'Mark completed'
                        }
                        className={`w-4 h-4 rounded-md border flex items-center justify-center transition-all shrink-0 ${
                          canEditThis ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                        } ${
                          isDone
                            ? 'bg-emerald-500 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {isDone && <Check size={10} className="stroke-[3]" />}
                      </button>
                    )}
                    <span className="text-[9px] font-bold text-slate-500 dark:text-slate-400 flex items-center gap-0.5 shrink-0">
                      <Clock size={9} />
                      {item.timeSlot}
                    </span>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <span className={`text-[8.5px] px-1.5 py-0.5 rounded font-bold truncate max-w-[110px] ${item.badgeClass}`}>
                      {item.badgeLabel}
                    </span>
                    {op && (
                      <>
                        {canEditThis && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onEditOperation(op);
                            }}
                            title="Edit operation"
                            className="p-0.5 rounded hover:bg-slate-200/70 dark:hover:bg-slate-700 text-slate-400 hover:text-sky-600 transition-colors cursor-pointer"
                          >
                            <Edit3 size={10} />
                          </button>
                        )}
                        {canToggle && canDeleteThis && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onDeleteOperation(op.id);
                            }}
                            title="Delete operation"
                            aria-label={`Delete operation ${item.title}`}
                            className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 transition-colors cursor-pointer"
                          >
                            <Trash2 size={10} />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                <div
                  className={`text-xs font-bold text-slate-900 dark:text-slate-100 group-hover:text-sky-600 dark:group-hover:text-sky-400 truncate transition-colors ${
                    isDone ? 'line-through text-slate-400 dark:text-slate-500' : ''
                  }`}
                >
                  {item.title}
                </div>

                {item.subtitle && (
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {item.subtitle}
                  </div>
                )}

                <div className="flex items-center justify-between text-[10px] text-slate-500 dark:text-slate-400 pt-1 border-t border-slate-200/50 dark:border-white/5">
                  <span className="truncate flex items-center gap-0.5">
                    <MapPin size={9.5} className="text-sky-600 shrink-0" />
                    <span className="truncate">{item.location}</span>
                  </span>
                  {item.kind === 'deal' ? (
                    canViewFinances && item.value && item.value > 0 ? (
                      <strong className="text-slate-800 dark:text-slate-200 font-bold shrink-0">
                        ${item.value.toLocaleString()}
                      </strong>
                    ) : (
                      <span className="text-slate-400 shrink-0">Lead</span>
                    )
                  ) : (
                    <span className="inline-flex items-center gap-0.5 text-[9.5px] font-semibold text-slate-600 dark:text-slate-300 shrink-0">
                      <User size={9} className="text-sky-500" />
                      <span className="truncate max-w-[80px]">{item.assignedToName || 'Team'}</span>
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="py-4 text-center space-y-1.5">
          <div className="text-xs font-semibold text-slate-500 dark:text-slate-400">
            No appointments or operations scheduled for {MONTH_NAMES[viewMonth]} {activeDay}, {viewYear}.
          </div>
          {canCreate && (
            <button
              type="button"
              onClick={onScheduleNewOperation}
              className="text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:underline cursor-pointer"
            >
              + Schedule a site visit or team operation for this date
            </button>
          )}
        </div>
      )}
    </div>
  );
}
