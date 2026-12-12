import React, { useMemo } from 'react';
import {
  Clock,
  Calendar,
  CheckCircle2,
  AlertTriangle,
  FileText,
  ExternalLink,
  User,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { CrmTask } from '@/types/taskTypes';
import { PRIORITY_CONFIG, CATEGORY_BADGES } from '@/shared/config/taskConfig';
import { useAuth } from '@/context/AuthContext';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { BulkSelectionBar } from '@/components/common/BulkSelectionBar';
import {
  canAnyTaskDelete,
  canDeleteTaskItem,
  canEditTaskItem,
  type TaskAuthContext,
} from '@/utils/taskPermissions';

interface TasksSectionListProps {
  tasks: CrmTask[];
  onToggleTask: (id: string) => void;
  onSelectTask?: (task: CrmTask) => void;
  viewMode?: 'table' | 'cards';
  taskAuth?: TaskAuthContext;
  onBulkDeleteTasks?: (ids: string[]) => Promise<void> | void;
  isBulkDeleting?: boolean;
}

export function TasksSectionList({
  tasks,
  onToggleTask,
  onSelectTask,
  viewMode = 'table',
  taskAuth: taskAuthProp,
  onBulkDeleteTasks,
  isBulkDeleting = false,
}: TasksSectionListProps) {
  const { user, isOwner, hasPermission, getScope } = useAuth();
  const effectiveAuth = useMemo<TaskAuthContext>(
    () => taskAuthProp ?? { userId: user?.id, isOwner, hasPermission, getScope },
    [taskAuthProp, user?.id, isOwner, hasPermission, getScope]
  );

  const showBulkBar = canAnyTaskDelete(effectiveAuth);

  const {
    selectedIds,
    selectedCount,
    totalSelectableCount,
    isAllSelected,
    isPartiallySelected,
    isSelected,
    toggleOne,
    toggleAll,
    clearSelection,
  } = useBulkSelection({
    items: tasks,
    getId: (t) => t.id,
    canSelect: (t) => canDeleteTaskItem(t, effectiveAuth),
  });

  // Segregate into 4 sections: Overdue, Today, Upcoming, Completed
  const overdueTasks = tasks.filter((t) => t.status === 'active' && t.isOverdue && !t.isToday);
  const todayTasks = tasks.filter((t) => t.status === 'active' && t.isToday);
  const upcomingTasks = tasks.filter((t) => t.status === 'active' && !t.isToday && !t.isOverdue);
  const completedTasks = tasks.filter((t) => t.status === 'completed');

  const renderSelectionCheckbox = (task: CrmTask, canDelete: boolean, extraClass = '') => {
    if (!showBulkBar) return null;
    return (
      <input
        type="checkbox"
        aria-label={`Select ${task.title}`}
        checked={isSelected(task.id)}
        disabled={!canDelete}
        title={!canDelete ? 'You do not have permission to delete this task' : `Select ${task.title}`}
        onClick={(e) => e.stopPropagation()}
        onChange={() => toggleOne(task.id)}
        className={[
          'h-4 w-4 rounded border-slate-300 dark:border-white/20 text-sky-600 focus:ring-sky-500 shrink-0',
          canDelete ? 'cursor-pointer' : 'cursor-not-allowed opacity-40',
          extraClass,
        ]
          .filter(Boolean)
          .join(' ')}
      />
    );
  };

  const renderCompletionToggle = (task: CrmTask, isCompleted: boolean, canEdit: boolean) => (
    <button
      type="button"
      disabled={!canEdit}
      onClick={(e) => {
        e.stopPropagation();
        if (canEdit) onToggleTask(task.id);
      }}
      aria-label={isCompleted ? `Mark ${task.title} active` : `Mark ${task.title} completed`}
      title={
        !canEdit
          ? 'You do not have permission to edit this task'
          : isCompleted
            ? 'Mark Active'
            : 'Mark Completed'
      }
      className={[
        'w-5 h-5 rounded-md flex items-center justify-center border transition-all shrink-0',
        canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-50',
        isCompleted
          ? 'bg-[#087CAE] border-[#087CAE] text-white shadow-2xs'
          : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-600 hover:border-sky-400 group-hover:scale-105',
      ].join(' ')}
    >
      {isCompleted && (
        <svg className="w-3.5 h-3.5 fill-none stroke-current stroke-[3]" viewBox="0 0 24 24">
          <path d="M20 6L9 17l-5-5" />
        </svg>
      )}
    </button>
  );

  const renderAssigneeChip = (task: CrmTask) =>
    task.assignedTo === 'Unassigned' ? (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-800/60 text-[10px] font-bold shadow-2xs">
        <AlertTriangle size={10} className="text-amber-600 dark:text-amber-400" />
        <span>Unassigned</span>
      </span>
    ) : (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 text-[10px] font-bold shadow-2xs">
        <span className="w-3.5 h-3.5 rounded-full bg-[#087CAE] text-white flex items-center justify-center text-[8px] font-black">
          {task.assignedInitials || task.assignedTo.slice(0, 1)}
        </span>
        <span>{task.assignedTo}</span>
      </span>
    );

  const renderTaskListRow = (task: CrmTask, isCompleted = false) => {
    const pConfig = PRIORITY_CONFIG[task.priority];
    const catConfig = CATEGORY_BADGES[task.category] || CATEGORY_BADGES.general;
    const canDelete = canDeleteTaskItem(task, effectiveAuth);
    const canEdit = canEditTaskItem(task, effectiveAuth);
    const selected = isSelected(task.id);

    return (
      <div
        key={task.id}
        onClick={() => onSelectTask?.(task)}
        className={[
          'p-4 rounded-2xl border transition-all flex items-start gap-3.5 group cursor-pointer',
          isCompleted
            ? 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200/70 dark:border-white/5 opacity-70 hover:opacity-100'
            : 'light-glass-card border-slate-200/80 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-500 shadow-2xs hover:shadow-xs',
          selected ? 'ring-2 ring-sky-400/50 border-sky-400/80 dark:border-sky-500/70' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        {renderSelectionCheckbox(task, canDelete, 'mt-1')}

        <div className="mt-0.5">{renderCompletionToggle(task, isCompleted, canEdit)}</div>

        <div className="flex-1 min-w-0 space-y-1.5">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className={`font-black text-sm text-slate-900 dark:text-white leading-snug hover:text-[#0284c7] dark:hover:text-sky-400 transition-colors ${
                isCompleted ? 'line-through text-slate-500 dark:text-slate-400' : ''
              }`}
            >
              {task.title}
            </span>

            <span
              className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${pConfig.bgClass} ${pConfig.borderClass} ${pConfig.textClass}`}
            >
              <span
                className="w-1.5 h-1.5 rounded-full shrink-0"
                style={{ backgroundColor: pConfig.dotColor }}
              />
              <span>{pConfig.label}</span>
            </span>

            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catConfig.pillClass}`}
            >
              {catConfig.label}
            </span>

            {task.estimateAmount && (
              <Link
                to="/estimates"
                onClick={(e) => e.stopPropagation()}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors shadow-2xs"
              >
                <FileText size={10} className="text-amber-600 dark:text-amber-400" />
                <span>${task.estimateAmount.toLocaleString()} Estimate</span>
                <ExternalLink size={9} />
              </Link>
            )}
          </div>

          {task.description && (
            <p
              className={`text-xs ${
                isCompleted
                  ? 'text-slate-400 dark:text-slate-500 line-through'
                  : 'text-slate-500 dark:text-slate-400 font-medium'
              }`}
            >
              {task.description}
            </p>
          )}

          <div className="flex items-center gap-3 pt-1 text-[11px] flex-wrap">
            <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium font-mono">
              <Clock size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
              <span>{task.dueDateFormatted}</span>
            </div>

            {renderAssigneeChip(task)}

            {isCompleted && task.completedAt && (
              <span className="text-[10px] text-emerald-700 dark:text-emerald-400 font-semibold ml-auto">
                Completed {task.completedAt}
              </span>
            )}
          </div>
        </div>
      </div>
    );
  };

  const renderTaskGridCard = (task: CrmTask, isCompleted = false) => {
    const pConfig = PRIORITY_CONFIG[task.priority];
    const catConfig = CATEGORY_BADGES[task.category] || CATEGORY_BADGES.general;
    const canDelete = canDeleteTaskItem(task, effectiveAuth);
    const canEdit = canEditTaskItem(task, effectiveAuth);
    const selected = isSelected(task.id);

    return (
      <div
        key={task.id}
        onClick={() => onSelectTask?.(task)}
        className={[
          'light-glass-card rounded-2xl p-4 cursor-pointer border transition-all flex flex-col justify-between gap-3 group',
          isCompleted
            ? 'bg-slate-50/50 dark:bg-slate-800/40 border-slate-200/70 dark:border-white/5 opacity-75 hover:opacity-100'
            : 'border-slate-200/80 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-500 shadow-2xs hover:shadow-md',
          selected ? 'ring-2 ring-sky-400/50 border-sky-400/80 dark:border-sky-500/70' : '',
        ]
          .filter(Boolean)
          .join(' ')}
      >
        <div className="space-y-2.5">
          {/* Top row: selection checkbox + completion checkbox + Priority & Category badges */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {renderSelectionCheckbox(task, canDelete)}
              {renderCompletionToggle(task, isCompleted, canEdit)}
            </div>

            <div className="flex items-center gap-1.5 flex-wrap justify-end">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black border ${pConfig.bgClass} ${pConfig.borderClass} ${pConfig.textClass}`}
              >
                <span
                  className="w-1.5 h-1.5 rounded-full shrink-0"
                  style={{ backgroundColor: pConfig.dotColor }}
                />
                <span>{pConfig.label}</span>
              </span>

              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-bold border ${catConfig.pillClass}`}
              >
                {catConfig.label}
              </span>
            </div>
          </div>

          {/* Middle: Title, client/estimate pill, and 2-line description preview */}
          <div className="space-y-1.5">
            <h4
              className={`font-black text-sm text-slate-900 dark:text-white leading-snug group-hover:text-[#0284c7] dark:group-hover:text-sky-400 transition-colors ${
                isCompleted ? 'line-through text-slate-500 dark:text-slate-400' : ''
              }`}
            >
              {task.title}
            </h4>

            {(task.clientName || task.estimateAmount) && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {task.clientName && (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-50 dark:bg-sky-950/50 text-sky-800 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/60">
                    <User size={10} />
                    <span>{task.clientName}</span>
                  </span>
                )}
                {task.estimateAmount && (
                  <Link
                    to="/estimates"
                    onClick={(e) => e.stopPropagation()}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-black bg-amber-50 dark:bg-amber-950/60 text-amber-900 dark:text-amber-300 border border-amber-300/80 dark:border-amber-700/60 hover:bg-amber-100 dark:hover:bg-amber-900/60 transition-colors shadow-2xs"
                  >
                    <FileText size={10} className="text-amber-600 dark:text-amber-400" />
                    <span>${task.estimateAmount.toLocaleString()} Estimate</span>
                    <ExternalLink size={9} />
                  </Link>
                )}
              </div>
            )}

            {task.description && (
              <p
                className={`text-xs line-clamp-2 leading-relaxed ${
                  isCompleted
                    ? 'text-slate-400 dark:text-slate-500 line-through'
                    : 'text-slate-500 dark:text-slate-400 font-medium'
                }`}
              >
                {task.description}
              </p>
            )}
          </div>
        </div>

        {/* Bottom footer: formatted due date + assignee chip */}
        <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] flex-wrap">
          <div className="flex items-center gap-1 text-slate-500 dark:text-slate-400 font-medium font-mono">
            <Clock size={12} className="text-slate-400 dark:text-slate-500 shrink-0" />
            <span>{task.dueDateFormatted}</span>
          </div>

          {renderAssigneeChip(task)}
        </div>
      </div>
    );
  };

  const renderSectionItems = (items: CrmTask[], isCompleted = false) => {
    if (viewMode === 'cards') {
      return (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {items.map((t) => renderTaskGridCard(t, isCompleted))}
        </div>
      );
    }

    return (
      <div className="space-y-2">
        {items.map((t) => renderTaskListRow(t, isCompleted))}
      </div>
    );
  };

  return (
    <div className="space-y-4 select-none">
      {showBulkBar && tasks.length > 0 && (
        <BulkSelectionBar
          totalSelectableCount={totalSelectableCount}
          selectedCount={selectedCount}
          isAllSelected={isAllSelected}
          isPartiallySelected={isPartiallySelected}
          onToggleAll={toggleAll}
          onClear={clearSelection}
          onConfirmDelete={async () => {
            if (!onBulkDeleteTasks || selectedIds.length === 0) return;
            await onBulkDeleteTasks(selectedIds);
            clearSelection();
          }}
          isDeleting={isBulkDeleting}
          itemSingularLabel="task"
          itemPluralLabel="tasks"
        />
      )}

      {overdueTasks.length > 0 && (
        <div className="light-glass-panel glossy-sheen rounded-3xl border border-rose-300/80 dark:border-rose-500/40 bg-rose-50/40 dark:bg-rose-950/20 shadow-2xs p-5 space-y-3">
          <div className="flex items-center gap-2 text-xs font-black text-rose-700 dark:text-rose-400 tracking-wide uppercase">
            <AlertTriangle size={14} className="text-rose-600 dark:text-rose-400 stroke-[2.5]" />
            <span>Overdue — Action Required ({overdueTasks.length})</span>
          </div>
          {renderSectionItems(overdueTasks, false)}
        </div>
      )}

      <div className="light-glass-panel glossy-sheen rounded-3xl border border-white/90 dark:border-white/10 shadow-2xs p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 tracking-wide uppercase">
          <Clock size={14} className="text-amber-600 stroke-[2.5]" />
          <span>Today&apos;s Follow-ups &amp; Active ({todayTasks.length})</span>
        </div>

        {todayTasks.length === 0 ? (
          <div className="p-3 text-xs text-slate-400 dark:text-slate-500 italic">
            All set for today! No pending operations due.
          </div>
        ) : (
          renderSectionItems(todayTasks, false)
        )}
      </div>

      <div className="light-glass-panel glossy-sheen rounded-3xl border border-white/90 dark:border-white/10 shadow-2xs p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 tracking-wide uppercase">
          <Calendar size={14} className="text-sky-600 stroke-[2.5]" />
          <span>Upcoming Schedule ({upcomingTasks.length})</span>
        </div>

        {upcomingTasks.length === 0 ? (
          <div className="p-3 text-xs text-slate-400 dark:text-slate-500 italic">
            No upcoming tasks scheduled.
          </div>
        ) : (
          renderSectionItems(upcomingTasks, false)
        )}
      </div>

      <div className="light-glass-panel glossy-sheen rounded-3xl border border-white/90 dark:border-white/10 shadow-2xs p-5 space-y-3">
        <div className="flex items-center gap-2 text-xs font-black text-slate-800 dark:text-slate-200 tracking-wide uppercase">
          <CheckCircle2 size={14} className="text-emerald-600 stroke-[2.5]" />
          <span>Completed ({completedTasks.length})</span>
        </div>

        {completedTasks.length === 0 ? (
          <div className="p-3 text-xs text-slate-400 dark:text-slate-500 italic">
            No completed tasks archived yet.
          </div>
        ) : (
          renderSectionItems(completedTasks, true)
        )}
      </div>
    </div>
  );
}
