import React, { useEffect, useRef, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';

interface BulkSelectionBarProps {
  totalSelectableCount: number;
  selectedCount: number;
  isAllSelected: boolean;
  isPartiallySelected: boolean;
  onToggleAll: () => void;
  onClear: () => void;
  onConfirmDelete: () => Promise<void> | void;
  isDeleting?: boolean;
  itemSingularLabel?: string;
  itemPluralLabel?: string;
}

export function BulkSelectionBar({
  totalSelectableCount,
  selectedCount,
  isAllSelected,
  isPartiallySelected,
  onToggleAll,
  onClear,
  onConfirmDelete,
  isDeleting = false,
  itemSingularLabel = 'item',
  itemPluralLabel = 'items',
}: BulkSelectionBarProps) {
  const checkboxRef = useRef<HTMLInputElement>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  useEffect(() => {
    if (checkboxRef.current) {
      checkboxRef.current.indeterminate = isPartiallySelected;
    }
  }, [isPartiallySelected]);

  const countText = String(selectedCount);
  const itemLabel = selectedCount === 1 ? itemSingularLabel : itemPluralLabel;
  const actionsDisabled = selectedCount === 0 || isDeleting;
  const selectAllDisabled = totalSelectableCount === 0 || isDeleting;

  return (
    <>
      <div className="light-glass-card rounded-xl px-3.5 py-2 flex flex-wrap items-center justify-between gap-2.5 border border-slate-200/80 dark:border-white/10">
        <div className="flex items-center gap-3">
          <label
            className={[
              'inline-flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-200 select-none',
              selectAllDisabled ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer',
            ].join(' ')}
          >
            <input
              ref={checkboxRef}
              type="checkbox"
              checked={isAllSelected}
              onChange={onToggleAll}
              disabled={selectAllDisabled}
              aria-label="Select All"
              className="h-4 w-4 rounded border-slate-300 dark:border-white/20 text-sky-600 focus:ring-sky-500 cursor-pointer disabled:cursor-not-allowed"
            />
            <span>Select All</span>
          </label>

          <span
            role="status"
            aria-live="polite"
            className={[
              'inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border',
              selectedCount > 0
                ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60'
                : 'bg-slate-100/80 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 border-slate-200/70 dark:border-white/10',
            ].join(' ')}
          >
            {countText} selected
          </span>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onClear}
            disabled={actionsDisabled}
            className={[
              'inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border transition-colors',
              actionsDisabled
                ? 'border-slate-200/60 dark:border-white/5 text-slate-400 dark:text-slate-500 cursor-not-allowed opacity-50'
                : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer',
            ].join(' ')}
          >
            <X size={13} />
            <span>Clear</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setConfirmOpen(true);
            }}
            disabled={actionsDisabled}
            className={[
              'inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors shadow-xs',
              actionsDisabled
                ? 'bg-rose-500/40 text-white/80 cursor-not-allowed'
                : 'bg-rose-600 hover:bg-rose-700 text-white cursor-pointer shadow-rose-600/20',
            ].join(' ')}
          >
            <Trash2 size={13} />
            <span>{isDeleting ? 'Deleting...' : `Delete Selected (${countText})`}</span>
          </button>
        </div>
      </div>

      <ConfirmDialog
        isOpen={confirmOpen}
        variant="danger"
        title={`Delete ${countText} ${itemLabel}?`}
        message={`Are you sure you want to delete ${countText} selected ${itemLabel}? This action cannot be undone.`}
        confirmLabel={`Delete ${countText} ${itemLabel}`}
        cancelLabel="Cancel"
        onCancel={() => {
          setConfirmOpen(false);
        }}
        onConfirm={() => {
          setConfirmOpen(false);
          void onConfirmDelete();
        }}
      />
    </>
  );
}
