import React, { useCallback, useContext, useMemo, useState } from 'react';
import { Calendar, Plus, ChevronRight, Check, Flame, Clock, Trash2 } from 'lucide-react';
import { QueryClientContext } from '@tanstack/react-query';
import { ClientTask } from '@/types/client360Types';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { api } from '@/lib/api';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { ViewToggle } from '@/components/common/ViewToggle';
import { BulkSelectionBar } from '@/components/common/BulkSelectionBar';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { useBulkSelection } from '@/hooks/useBulkSelection';
import { useModuleViewMode, type TableCardsViewMode } from '@/utils/viewModePreferenceUtils';
import {
  canAnyTaskDelete,
  canCreateTask,
  canDeleteTaskItem,
  canEditTaskItem,
  type TaskAuthContext,
} from '@/utils/taskPermissions';

interface ClientRemindersCardProps {
  tasks: ClientTask[];
  clientId?: string;
  onToggleTask?: (taskId: string) => void;
  onAddTask?: () => void;
  onViewAllTasks?: () => void;
  onTasksDeleted?: () => Promise<void> | void;
  viewMode?: TableCardsViewMode;
  onViewModeChange?: (mode: TableCardsViewMode) => void;
}

function useOptionalToast() {
  try {
    return useToast();
  } catch {
    return null;
  }
}

function notifyToast(toastCtx: unknown, type: 'success' | 'error', message: string): void {
  if (!toastCtx || typeof toastCtx !== 'object') return;
  const ctx = toastCtx as {
    toast?: { success?: (m: string) => void; error?: (m: string) => void };
    showToast?: (m: string) => void;
  };
  const fn = ctx.toast?.[type];
  if (typeof fn === 'function') {
    fn(message);
  } else if (typeof ctx.showToast === 'function') {
    ctx.showToast(message);
  }
}

function getPriorityPillClass(priority: ClientTask['priority']): string {
  if (priority === 'high') {
    return 'bg-rose-50 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-800/60';
  }
  return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border border-slate-200/60 dark:border-white/10';
}

function resolveTaskAuth(auth: unknown): {
  taskAuth: TaskAuthContext;
  hasPermission: (perm: string) => boolean;
} {
  const a = auth as Partial<ReturnType<typeof useAuth>>;
  const isOwner = Boolean(a.isOwner);
  const hasPermission =
    typeof a.hasPermission === 'function'
      ? a.hasPermission
      : typeof a.can === 'function'
      ? a.can
      : () => false;
  const getScope =
    typeof a.getScope === 'function' ? a.getScope : () => (isOwner ? 'all' : 'none');
  return {
    taskAuth: { userId: a.user?.id, isOwner, hasPermission, getScope },
    hasPermission,
  };
}

interface TaskItemViewProps {
  task: ClientTask;
  canAnyDelete: boolean;
  canEdit: boolean;
  canDelete: boolean;
  selected: boolean;
  onToggleSelect: (id: string) => void;
  onToggleTask?: (id: string) => void;
  onRequestDelete: (task: ClientTask) => void;
}

function TaskCompletionButton({
  task,
  canEdit,
  onToggleTask,
}: {
  task: ClientTask;
  canEdit: boolean;
  onToggleTask?: (id: string) => void;
}) {
  const title = !canEdit
    ? 'You do not have permission to update this task'
    : task.completed
    ? 'Mark as incomplete'
    : 'Mark as complete';

  return (
    <button
      type="button"
      disabled={!canEdit}
      onClick={(e) => {
        e.stopPropagation();
        if (canEdit) onToggleTask?.(task.id);
      }}
      title={title}
      aria-label={task.completed ? `Mark "${task.title}" incomplete` : `Mark "${task.title}" complete`}
      className={[
        'w-5 h-5 rounded-lg border flex items-center justify-center transition-all shrink-0',
        canEdit ? 'cursor-pointer' : 'cursor-not-allowed opacity-50',
        task.completed
          ? 'bg-emerald-500 border-emerald-500 text-white'
          : 'border-slate-300 dark:border-white/20 hover:border-[#0284C7] dark:hover:border-sky-400 bg-white dark:bg-slate-800',
      ].join(' ')}
    >
      {task.completed && <Check size={12} />}
    </button>
  );
}

function TaskListRow({
  task,
  canAnyDelete,
  canEdit,
  canDelete,
  selected,
  onToggleSelect,
  onToggleTask,
  onRequestDelete,
}: TaskItemViewProps) {
  return (
    <div
      className={[
        'p-3 rounded-xl border flex items-center justify-between gap-3 transition-all',
        task.completed
          ? 'bg-slate-50/50 dark:bg-white/5 border-slate-200 dark:border-white/5 text-slate-400 dark:text-slate-500 line-through'
          : 'bg-white dark:bg-slate-900/60 border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 text-slate-800 dark:text-slate-200',
      ].join(' ')}
    >
      <div className="flex items-center gap-3 min-w-0">
        {canAnyDelete && (
          <input
            type="checkbox"
            checked={selected}
            disabled={!canDelete}
            onChange={() => {
              onToggleSelect(task.id);
            }}
            onClick={(e) => {
              e.stopPropagation();
            }}
            aria-label={`Select task ${task.title}`}
            title={canDelete ? 'Select task' : 'You do not have permission to delete this task'}
            className={[
              'h-4 w-4 rounded border-slate-300 dark:border-white/20 text-sky-600 focus:ring-sky-500 shrink-0',
              canDelete ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed',
            ].join(' ')}
          />
        )}

        <TaskCompletionButton task={task} canEdit={canEdit} onToggleTask={onToggleTask} />

        <div className="min-w-0">
          <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-2 flex-wrap">
            <span className="truncate">{task.title}</span>
            {task.isWinBackTask && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                <Flame size={10} className="text-amber-600 dark:text-amber-400" />
                Win-Back Touchpoint
              </span>
            )}
          </div>
          <div className="text-[11px] text-slate-400 dark:text-slate-500 flex items-center gap-2 mt-0.5 flex-wrap">
            <span className="flex items-center gap-1">
              <Clock size={11} />
              Due: <strong className="text-slate-600 dark:text-slate-300">{task.dueDate}</strong>
            </span>
            <span>•</span>
            <span>Assigned to: {task.assignedTo}</span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <span className={['text-[10px] uppercase font-bold px-2 py-0.5 rounded-md', getPriorityPillClass(task.priority)].join(' ')}>
          {task.priority}
        </span>

        {canDelete && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRequestDelete(task);
            }}
            aria-label={`Delete task ${task.title}`}
            title="Delete task"
            className="p-1.5 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
          >
            <Trash2 size={14} />
          </button>
        )}
      </div>
    </div>
  );
}

function TaskCardTile({
  task,
  canAnyDelete,
  canEdit,
  canDelete,
  selected,
  onToggleSelect,
  onToggleTask,
  onRequestDelete,
}: TaskItemViewProps) {
  return (
    <div
      className={[
        'light-glass-card rounded-xl p-3.5 border flex flex-col justify-between gap-2.5 transition-all',
        task.completed
          ? 'opacity-75 border-slate-200 dark:border-white/5'
          : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20',
      ].join(' ')}
    >
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {canAnyDelete && (
              <input
                type="checkbox"
                checked={selected}
                disabled={!canDelete}
                onChange={() => {
                  onToggleSelect(task.id);
                }}
                onClick={(e) => {
                  e.stopPropagation();
                }}
                aria-label={`Select task ${task.title}`}
                title={canDelete ? 'Select task' : 'You do not have permission to delete this task'}
                className={[
                  'h-4 w-4 rounded border-slate-300 dark:border-white/20 text-sky-600 focus:ring-sky-500 shrink-0',
                  canDelete ? 'cursor-pointer' : 'opacity-40 cursor-not-allowed',
                ].join(' ')}
              />
            )}
            <TaskCompletionButton task={task} canEdit={canEdit} onToggleTask={onToggleTask} />
          </div>

          <div className="flex items-center gap-1.5">
            <span className={['text-[10px] uppercase font-bold px-2 py-0.5 rounded-md', getPriorityPillClass(task.priority)].join(' ')}>
              {task.priority}
            </span>
            {canDelete && (
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  onRequestDelete(task);
                }}
                aria-label={`Delete task ${task.title}`}
                title="Delete task"
                className="p-1 rounded-lg text-slate-400 dark:text-slate-500 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors cursor-pointer"
              >
                <Trash2 size={13} />
              </button>
            )}
          </div>
        </div>

        <div>
          <div className="flex items-center gap-1.5 flex-wrap">
            <h4
              className={[
                'text-xs font-bold text-slate-900 dark:text-white leading-snug',
                task.completed ? 'line-through text-slate-400 dark:text-slate-500' : '',
              ].join(' ')}
            >
              {task.title}
            </h4>
            {task.isWinBackTask && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30">
                <Flame size={10} className="text-amber-600 dark:text-amber-400" />
                Win-Back Touchpoint
              </span>
            )}
          </div>
          {task.description && (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 line-clamp-2 mt-1">
              {task.description}
            </p>
          )}
        </div>
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-white/10 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
        <span className="flex items-center gap-1 truncate">
          <Clock size={11} className="shrink-0" />
          <span className="truncate">
            Due: <strong className="text-slate-700 dark:text-slate-300">{task.dueDate}</strong>
          </span>
        </span>
        <span className="truncate">{task.assignedTo}</span>
      </div>
    </div>
  );
}

export function ClientRemindersCard({
  tasks,
  clientId,
  onToggleTask,
  onAddTask,
  onViewAllTasks,
  onTasksDeleted,
  viewMode: controlledViewMode,
  onViewModeChange,
}: ClientRemindersCardProps) {
  const auth = useAuth();
  const { user } = auth;
  const { taskAuth, hasPermission } = useMemo(() => resolveTaskAuth(auth), [auth]);

  const queryClient = useContext(QueryClientContext);
  const toastCtx = useOptionalToast();

  const [internalViewMode, setInternalViewMode] = useModuleViewMode('client_tasks', 'table', user?.id);
  const viewMode = controlledViewMode ?? internalViewMode;
  const setViewMode = onViewModeChange ?? setInternalViewMode;

  const [taskToDelete, setTaskToDelete] = useState<ClientTask | null>(null);
  const [isDeletingBulk, setIsDeletingBulk] = useState(false);

  const canCreate = canCreateTask(taskAuth) || hasPermission('clients.edit');
  const canAnyDelete = canAnyTaskDelete(taskAuth);

  const canSelectTask = useCallback(
    (task: ClientTask) => canDeleteTaskItem(task, taskAuth),
    [taskAuth]
  );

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
    canSelect: canSelectTask,
  });

  const syncAfterDelete = useCallback(async () => {
    if (queryClient) {
      await invalidateCrmGraph(queryClient, 'task', clientId ? { clientId } : undefined);
    }
    if (onTasksDeleted) {
      await onTasksDeleted();
    }
  }, [queryClient, clientId, onTasksDeleted]);

  const handleConfirmSingleDelete = async () => {
    if (!taskToDelete) return;
    const target = taskToDelete;
    setTaskToDelete(null);
    try {
      await api.deleteTask(target.id);
      await syncAfterDelete();
      notifyToast(toastCtx, 'success', 'Task deleted.');
    } catch (err) {
      notifyToast(toastCtx, 'error', err instanceof Error ? err.message : 'Failed to delete task.');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const idsToDelete = [...selectedIds];
    setIsDeletingBulk(true);
    try {
      await api.bulkDeleteTasks(idsToDelete);
      clearSelection();
      await syncAfterDelete();
      notifyToast(
        toastCtx,
        'success',
        `Deleted ${String(idsToDelete.length)} ${idsToDelete.length === 1 ? 'task' : 'tasks'}.`
      );
    } catch (err) {
      notifyToast(
        toastCtx,
        'error',
        err instanceof Error ? err.message : 'Failed to delete selected tasks.'
      );
    } finally {
      setIsDeletingBulk(false);
    }
  };

  const pendingCount = tasks.filter((t) => !t.completed).length;

  return (
    <div className="light-glass-card rounded-2xl p-5">
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-purple-50 dark:bg-purple-950/40 border border-purple-100 dark:border-purple-500/20 flex items-center justify-center text-purple-600 dark:text-purple-400">
            <Calendar size={16} />
          </div>
          <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
            Next Follow-ups &amp; Reminders
          </h3>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ViewToggle
            viewMode={viewMode}
            onViewModeChange={setViewMode}
            tableLabel="List"
            cardsLabel="Cards"
          />

          {canCreate && (
            <button
              type="button"
              onClick={onAddTask}
              className="text-xs font-semibold text-[#0284C7] dark:text-sky-400 hover:text-[#0369a1] dark:hover:text-sky-300 transition-colors flex items-center gap-1 cursor-pointer"
            >
              <Plus size={13} />
              <span>Add Task</span>
            </button>
          )}

          {onViewAllTasks && (
            <button
              type="button"
              onClick={onViewAllTasks}
              className="text-xs font-semibold text-[#0284C7] dark:text-sky-400 hover:text-[#0369a1] dark:hover:text-sky-300 transition-colors flex items-center gap-0.5 cursor-pointer"
            >
              <span>All Tasks ({pendingCount})</span>
              <ChevronRight size={14} />
            </button>
          )}
        </div>
      </div>

      {canAnyDelete && tasks.length > 0 && (
        <div className="mt-3">
          <BulkSelectionBar
            totalSelectableCount={totalSelectableCount}
            selectedCount={selectedCount}
            isAllSelected={isAllSelected}
            isPartiallySelected={isPartiallySelected}
            onToggleAll={toggleAll}
            onClear={clearSelection}
            onConfirmDelete={handleBulkDelete}
            isDeleting={isDeletingBulk}
            itemSingularLabel="task"
            itemPluralLabel="tasks"
          />
        </div>
      )}

      <div className="mt-3">
        {tasks.length === 0 ? (
          <div className="py-4 text-xs italic text-slate-400 dark:text-slate-500">
            No pending tasks for this client. You're all caught up!
          </div>
        ) : viewMode === 'cards' ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {tasks.map((task) => (
              <TaskCardTile
                key={task.id}
                task={task}
                canAnyDelete={canAnyDelete}
                canEdit={canEditTaskItem(task, taskAuth) || hasPermission('clients.edit')}
                canDelete={canDeleteTaskItem(task, taskAuth)}
                selected={isSelected(task.id)}
                onToggleSelect={toggleOne}
                onToggleTask={onToggleTask}
                onRequestDelete={setTaskToDelete}
              />
            ))}
          </div>
        ) : (
          <div className="space-y-2">
            {tasks.map((task) => (
              <TaskListRow
                key={task.id}
                task={task}
                canAnyDelete={canAnyDelete}
                canEdit={canEditTaskItem(task, taskAuth) || hasPermission('clients.edit')}
                canDelete={canDeleteTaskItem(task, taskAuth)}
                selected={isSelected(task.id)}
                onToggleSelect={toggleOne}
                onToggleTask={onToggleTask}
                onRequestDelete={setTaskToDelete}
              />
            ))}
          </div>
        )}
      </div>

      <ConfirmDialog
        isOpen={taskToDelete !== null}
        variant="danger"
        title="Delete Task"
        message={`Are you sure you want to delete "${taskToDelete?.title ?? ''}"? This action cannot be undone.`}
        confirmLabel="Delete Task"
        onConfirm={() => {
          void handleConfirmSingleDelete();
        }}
        onCancel={() => {
          setTaskToDelete(null);
        }}
      />
    </div>
  );
}
