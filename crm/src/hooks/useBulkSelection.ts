import { useState, useMemo, useCallback, useEffect } from 'react';

interface UseBulkSelectionOptions<T> {
  items: readonly T[];
  getId: (item: T) => string;
  canSelect?: (item: T) => boolean;
}

export function useBulkSelection<T>({
  items,
  getId,
  canSelect,
}: UseBulkSelectionOptions<T>) {
  const [rawSelectedIds, setRawSelectedIds] = useState<string[]>([]);

  const selectableIds = useMemo(() => {
    const ids: string[] = [];
    const seen = new Set<string>();
    for (const item of items) {
      if (canSelect && !canSelect(item)) continue;
      const id = getId(item);
      if (!seen.has(id)) {
        seen.add(id);
        ids.push(id);
      }
    }
    return ids;
  }, [items, getId, canSelect]);

  const selectableSet = useMemo(() => new Set(selectableIds), [selectableIds]);

  // Synchronously prune stale IDs and also clean state so removed items don't re-select if re-added
  const selectedIds = useMemo(
    () => rawSelectedIds.filter((id) => selectableSet.has(id)),
    [rawSelectedIds, selectableSet]
  );

  useEffect(() => {
    setRawSelectedIds((prev) => {
      const next = prev.filter((id) => selectableSet.has(id));
      return next.length === prev.length ? prev : next;
    });
  }, [selectableSet]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);
  const selectedCount = selectedIds.length;
  const totalSelectableCount = selectableIds.length;
  const isAllSelected = totalSelectableCount > 0 && selectedCount === totalSelectableCount;
  const isPartiallySelected = selectedCount > 0 && selectedCount < totalSelectableCount;

  const isSelected = useCallback((id: string) => selectedSet.has(id), [selectedSet]);

  const toggleOne = useCallback(
    (id: string) => {
      if (!selectableSet.has(id)) return;
      setRawSelectedIds((prev) => {
        const validPrev = prev.filter((existing) => selectableSet.has(existing));
        return validPrev.includes(id)
          ? validPrev.filter((existing) => existing !== id)
          : [...validPrev, id];
      });
    },
    [selectableSet]
  );

  const toggleAll = useCallback(() => {
    setRawSelectedIds((prev) => {
      const validPrev = prev.filter((id) => selectableSet.has(id));
      if (selectableIds.length > 0 && validPrev.length === selectableIds.length) {
        return [];
      }
      return [...selectableIds];
    });
  }, [selectableIds, selectableSet]);

  const clearSelection = useCallback(() => {
    setRawSelectedIds([]);
  }, []);

  return {
    selectableIds,
    selectedIds,
    selectedSet,
    selectedCount,
    totalSelectableCount,
    isAllSelected,
    isPartiallySelected,
    isSelected,
    toggleOne,
    toggleAll,
    clearSelection,
  };
}
