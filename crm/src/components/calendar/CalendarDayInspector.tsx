import React, { useState } from 'react';
import {
  CalendarDays,
  Plus,
  Clock,
  MapPin,
  Edit3,
  Trash2,
  Check,
  Briefcase,
} from 'lucide-react';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { CATEGORY_CONFIG } from '@/shared/config/calendarConfig';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { CalendarDayScheduleSkeleton } from '@/components/common/Skeletons';
import { useAuth } from '@/context/AuthContext';
import {
  canCreateTask,
  canDeleteTaskItem,
  canEditTaskItem,
  type TaskAuthContext,
} from '@/utils/taskPermissions';

interface CalendarDayInspectorProps {
  selectedDay: number;
  currentYear?: number;
  currentMonth?: number;
  events: TeamOperationEvent[];
  isLoading?: boolean;
  onOpenNewTask: () => void;
  onToggleStatus: (eventId: string) => void;
  onEditEvent?: (event: TeamOperationEvent) => void;
  onDeleteEvent?: (eventId: string) => void;
}

import { doesEventMatchDate } from '@/lib/calendarStore';

export function CalendarDayInspector({
  selectedDay,
  currentYear,
  currentMonth,
  events,
  isLoading = false,
  onOpenNewTask,
  onToggleStatus,
  onEditEvent,
  onDeleteEvent,
}: CalendarDayInspectorProps) {
  const { user, isOwner, hasPermission, getScope } = useAuth();
  const taskAuth: TaskAuthContext = {
    userId: user?.id,
    isOwner,
    hasPermission,
    getScope,
  };
  const canCreate = isOwner || canCreateTask(taskAuth) || hasPermission('calendar.create_event');

  const [eventToDelete, setEventToDelete] = useState<TeamOperationEvent | null>(null);
  const now = new Date();
  const year = currentYear || now.getFullYear();
  const month = currentMonth || now.getMonth() + 1;
  const dayEvents = events.filter((e) => doesEventMatchDate(e, selectedDay, month, year));

  const formattedDate = new Date(year, month - 1, selectedDay).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });

  return (
    <div className="bg-white/85 dark:bg-slate-900/60 light-glass-panel rounded-3xl border border-white/90 dark:border-white/10 shadow-sm p-2.5 sm:p-3.5 flex flex-col justify-between select-none h-full min-h-0 overflow-hidden">
      <div className="shrink-0 flex items-start justify-between gap-2 pb-2 border-b border-slate-200/70 dark:border-white/10">
        <div>
          <div className="text-[10px] font-black text-sky-600 dark:text-sky-400 tracking-wider uppercase flex items-center gap-1.5">
            <span className="w-1.5 h-1.5 rounded-full bg-sky-600 animate-pulse" />
            <span>Day Operations &amp; Tasks</span>
          </div>
          <h3 className="text-base sm:text-lg font-black text-slate-900 dark:text-white tracking-tight mt-0.5">
            {formattedDate}
          </h3>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 font-semibold mt-0.5 flex items-center gap-1.5">
            <span>
              {dayEvents.length} {dayEvents.length === 1 ? 'operation' : 'operations'} scheduled
            </span>
            {dayEvents.length > 3 && (
              <span className="px-1.5 py-0.2 rounded-full bg-sky-100 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 font-bold text-[9.5px]">
                Stacked
              </span>
            )}
          </div>
        </div>

        {canCreate && (
          <button
            type="button"
            onClick={onOpenNewTask}
            title="Schedule operation for this date"
            className="h-7 sm:h-8 px-2.5 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 hover:opacity-95 text-white flex items-center gap-1 text-xs font-bold shadow-2xs hover:scale-105 active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <Plus size={13} className="stroke-[3]" />
            <span className="hidden sm:inline">Add Task</span>
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 py-2 overflow-y-auto pr-1">
        {isLoading ? (
          <CalendarDayScheduleSkeleton count={3} />
        ) : dayEvents.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center p-4 space-y-3">
            <div className="w-14 h-14 rounded-2xl bg-sky-50/90 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800/60 flex items-center justify-center text-sky-600 dark:text-sky-400 shadow-2xs">
              <CalendarDays size={26} className="stroke-[1.8]" />
            </div>
            <div>
              <div className="text-sm font-bold text-slate-800 dark:text-slate-200">
                No operations scheduled for this day
              </div>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-0.5 max-w-[240px]">
                Assign yourself or a colleague a task, client visit, or project operation.
              </p>
            </div>
            {canCreate && (
              <button
                type="button"
                onClick={onOpenNewTask}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 hover:underline transition-all cursor-pointer pt-1"
              >
                <span>+ Schedule an operation</span>
                <span className="text-sm">→</span>
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            {dayEvents.map((evt) => {
              const cfg = CATEGORY_CONFIG[evt.category] || CATEGORY_CONFIG['team_task'];
              const isDone = evt.completed || evt.status === 'completed';
              const isTaskEvent = evt.sourceType === 'task' || evt.id.startsWith('task-');
              const ownership = {
                createdByUserId: evt.createdByUserId,
                assignedToUserId: evt.assignedToUserId,
              };
              const canEditThis = isTaskEvent
                ? canEditTaskItem(ownership, taskAuth) || hasPermission('calendar.create_event')
                : isOwner || hasPermission('calendar.create_event');
              const canDeleteThis = isTaskEvent
                ? canDeleteTaskItem(ownership, taskAuth)
                : isOwner ||
                  hasPermission('calendar.create_event') ||
                  (evt.entityType === 'lead' && hasPermission('leads.delete')) ||
                  (evt.entityType === 'job' && hasPermission('jobs.delete'));
              const priorityColor =
                evt.priority === 'urgent'
                  ? 'bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800/60'
                  : evt.priority === 'high'
                  ? 'bg-amber-50 dark:bg-amber-950/50 text-amber-800 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-white/10';

              return (
                <div
                  key={evt.id}
                  className={`p-2.5 sm:p-3 rounded-2xl border transition-all bg-white/95 dark:bg-slate-800/80 shadow-2xs hover:border-sky-300 dark:hover:border-sky-500 space-y-2 ${
                    isDone ? 'opacity-70 bg-slate-50/80 dark:bg-slate-800/40 border-slate-200 dark:border-white/5' : 'border-slate-200/90 dark:border-white/10'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        disabled={!canEditThis}
                        onClick={() => {
                          if (canEditThis) onToggleStatus(evt.id);
                        }}
                        title={
                          !canEditThis
                            ? 'You do not have permission to update this operation'
                            : isDone
                            ? 'Mark active'
                            : 'Mark completed'
                        }
                        className={`w-5 h-5 rounded-lg border flex items-center justify-center transition-all ${
                          canEditThis ? 'cursor-pointer' : 'cursor-not-allowed opacity-50'
                        } ${
                          isDone
                            ? 'bg-emerald-500 border-emerald-600 text-white shadow-2xs'
                            : 'border-slate-300 dark:border-slate-600 hover:border-emerald-500 bg-white dark:bg-slate-900'
                        }`}
                      >
                        {isDone && <Check size={12} className="stroke-[3]" />}
                      </button>

                      <span className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-mono text-[10.5px] font-bold border border-slate-200/80 dark:border-white/10 flex items-center gap-1">
                        <Clock size={10} className="text-slate-500 dark:text-slate-400" />
                        <span>{evt.startTime || '09:00 AM'}{evt.endTime ? ` – ${evt.endTime}` : ''}</span>
                      </span>

                      <span className={`px-2 py-0.5 rounded-lg text-[10px] font-bold border ${cfg.badgeClass}`}>
                        {cfg.pillLabel}
                      </span>

                      {evt.priority && (
                        <span className={`px-1.5 py-0.2 rounded text-[9.5px] font-bold uppercase border ${priorityColor}`}>
                          {evt.priority}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      {onEditEvent && canEditThis && (
                        <button
                          type="button"
                          onClick={() => onEditEvent(evt)}
                          title="Edit operation details"
                          className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-400 dark:text-slate-500 hover:text-sky-600 dark:hover:text-sky-400 transition-colors cursor-pointer"
                        >
                          <Edit3 size={12} />
                        </button>
                      )}
                      {onDeleteEvent && canDeleteThis && (
                        <button
                          type="button"
                          onClick={() => setEventToDelete(evt)}
                          title="Delete operation"
                          aria-label={`Delete operation ${evt.title}`}
                          className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 transition-colors cursor-pointer"
                        >
                          <Trash2 size={12} />
                        </button>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className={`font-black text-sm text-slate-900 dark:text-white leading-snug ${isDone ? 'line-through text-slate-500 dark:text-slate-400' : ''}`}>
                      {evt.title}
                    </div>
                    {evt.description && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 line-clamp-2">
                        {evt.description}
                      </p>
                    )}
                  </div>

                  {evt.entityName && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-700 dark:text-slate-300 bg-slate-50 dark:bg-slate-800/60 px-2.5 py-1 rounded-xl border border-slate-200/80 dark:border-white/10">
                      <Briefcase size={11} className="text-sky-600 shrink-0" />
                      <span className="font-semibold text-slate-500 dark:text-slate-400">
                        {evt.entityType === 'lead' ? 'Lead:' : evt.entityType === 'job' ? 'Project:' : 'Linked:'}
                      </span>
                      <span className="font-bold text-slate-900 dark:text-white truncate">{evt.entityName}</span>
                      {evt.city && <span className="text-[10.5px] text-slate-400 dark:text-slate-500 ml-auto">({evt.city})</span>}
                    </div>
                  )}

                  {evt.address && (
                    <div className="flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-400">
                      <MapPin size={11} className="text-sky-600 shrink-0" />
                      <span className="truncate">{evt.address}{evt.city ? `, ${evt.city}` : ''}</span>
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-100 dark:border-white/10 text-[11px]">
                    <div className="flex items-center gap-2 text-slate-700 dark:text-slate-300 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg bg-gradient-to-tr ${
                          evt.assignedToAvatarColor || 'from-sky-500 to-blue-600'
                        } text-white flex items-center justify-center text-[10px] font-black shrink-0 shadow-2xs`}
                      >
                        {evt.assignedToInitials || 'TM'}
                      </div>
                      <div className="truncate">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {evt.assignedToName || 'Team Member'}
                        </span>
                        {evt.assignedToRole && (
                          <span className="text-slate-400 dark:text-slate-500 ml-1.5 text-[10.5px] font-medium hidden sm:inline">
                            • {evt.assignedToRole}
                          </span>
                        )}
                      </div>
                    </div>

                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                        isDone
                          ? 'bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300'
                          : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {isDone ? 'Done' : 'Active'}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="shrink-0 pt-2 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 font-semibold">
        <span>Team Schedule</span>
        {canCreate && (
          <button
            type="button"
            onClick={onOpenNewTask}
            className="text-sky-600 dark:text-sky-400 hover:text-sky-700 dark:hover:text-sky-300 font-bold transition-colors cursor-pointer"
          >
            + Add New Task
          </button>
        )}
      </div>

      <ConfirmDialog
        isOpen={eventToDelete !== null}
        title="Delete Operation"
        message={`Are you sure you want to delete operation "${eventToDelete?.title}"?`}
        confirmLabel="Delete Operation"
        variant="danger"
        onConfirm={() => {
          if (eventToDelete && onDeleteEvent) {
            onDeleteEvent(eventToDelete.id);
            setEventToDelete(null);
          }
        }}
        onCancel={() => setEventToDelete(null)}
      />
    </div>
  );
}


