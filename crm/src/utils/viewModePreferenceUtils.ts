import { useState, useEffect, useCallback, useContext, useRef } from 'react';
import { QueryClientContext, QueryObserver } from '@tanstack/react-query';
import {
  type CustomizationMap,
  MY_CUSTOMIZATIONS_KEY,
  fetchMyCustomizations,
  saveMyCustomization,
} from '@/api/customizationsApi';

export type TableCardsViewMode = 'table' | 'cards';

/**
 * Storage key scoped per module and per user so each user's view selection
 * is remembered independently for every CRM module.
 */
export function getViewModeStorageKey(
  moduleId: string,
  userId?: string | number | null
): string {
  const cleanModule = String(moduleId || 'default').trim().toLowerCase();
  if (userId !== undefined && userId !== null && String(userId).trim() !== '') {
    return `riseup_view_mode_${cleanModule}_user_${String(userId).trim()}`;
  }
  return `riseup_view_mode_${cleanModule}_guest`;
}

/**
 * Retrieves the persisted view mode for the given module and user,
 * falling back to defaultMode when none is stored or stored value is invalid.
 */
export function getSavedViewMode(
  moduleId: string,
  defaultMode: TableCardsViewMode,
  userId?: string | number | null
): TableCardsViewMode;
export function getSavedViewMode<T extends string>(
  moduleId: string,
  defaultMode: T,
  userId: string | number | null | undefined,
  allowedModes: readonly T[]
): T;
export function getSavedViewMode<T extends string = TableCardsViewMode>(
  moduleId: string,
  defaultMode: T,
  userId?: string | number | null,
  allowedModes: readonly T[] = ['table', 'cards'] as unknown as readonly T[]
): T {
  const key = getViewModeStorageKey(moduleId, userId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      const saved = window.localStorage.getItem(key);
      if (saved && allowedModes.includes(saved as T)) {
        return saved as T;
      }
    }
  } catch {
    // Ignore localStorage access errors
  }
  return defaultMode;
}

/**
 * Persists the selected view mode for the given module and user.
 */
// eslint-disable-next-line @typescript-eslint/no-unnecessary-type-parameters
export function saveViewMode<T extends string = TableCardsViewMode>(
  moduleId: string,
  mode: T,
  userId?: string | number | null
): void {
  const key = getViewModeStorageKey(moduleId, userId);
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(key, mode);
    }
  } catch {
    // Ignore quota or storage errors
  }
}

/**
 * React hook that manages and persists a user's selected view mode per CRM module.
 * Automatically restores the user's preference on mount, page refresh, or user sign-in change,
 * and syncs with per-user server customizations when a QueryClientProvider is present.
 */
export function useModuleViewMode(
  moduleId: string,
  defaultMode: TableCardsViewMode,
  userId?: string | number | null
): [TableCardsViewMode, (nextMode: TableCardsViewMode) => void];
export function useModuleViewMode<T extends string>(
  moduleId: string,
  defaultMode: T,
  userId: string | number | null | undefined,
  allowedModes: readonly T[]
): [T, (nextMode: T) => void];
export function useModuleViewMode<T extends string = TableCardsViewMode>(
  moduleId: string,
  defaultMode: T,
  userId?: string | number | null,
  allowedModes: readonly T[] = ['table', 'cards'] as unknown as readonly T[]
): [T, (nextMode: T) => void] {
  const queryClient = useContext(QueryClientContext);
  const cleanModule = String(moduleId || 'default').trim().toLowerCase();
  const uidStr =
    userId !== undefined && userId !== null && String(userId).trim() !== ''
      ? String(userId).trim()
      : '';

  const allowedModesRef = useRef(allowedModes);
  allowedModesRef.current = allowedModes;

  const dirtyLocalRef = useRef(false);

  const [viewMode, setViewModeState] = useState<T>(() =>
    getSavedViewMode(moduleId, defaultMode, userId, allowedModes)
  );

  // Clear cached customization queries immediately upon logout to prevent cross-user leakage
  useEffect(() => {
    if (!queryClient || typeof window === 'undefined') return;
    const handleLogout = () => {
      queryClient.removeQueries({ queryKey: MY_CUSTOMIZATIONS_KEY });
    };
    window.addEventListener('riseup:auth-logout', handleLogout);
    return () => window.removeEventListener('riseup:auth-logout', handleLogout);
  }, [queryClient]);

  // Restore saved preference whenever the signed-in user or module changes, and sync from server
  useEffect(() => {
    dirtyLocalRef.current = false;
    setViewModeState(getSavedViewMode(moduleId, defaultMode, userId, allowedModesRef.current));

    if (!queryClient || !uidStr) return;

    const queryKey = ['my-customizations', uidStr] as const;
    let cancelled = false;

    const applyServerData = (data: CustomizationMap | undefined) => {
      if (cancelled || dirtyLocalRef.current || !data) return;
      const slot = data.view_modes as { modes?: Record<string, unknown> } | undefined;
      const serverMode = slot?.modes?.[cleanModule];
      if (typeof serverMode === 'string' && allowedModesRef.current.includes(serverMode as T)) {
        setViewModeState(serverMode as T);
        saveViewMode(moduleId, serverMode as T, userId);
      }
    };

    const observer = new QueryObserver<CustomizationMap>(queryClient, {
      queryKey,
      queryFn: fetchMyCustomizations,
      staleTime: 5 * 60 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    });

    applyServerData(observer.getCurrentResult().data);

    const unsubscribe = observer.subscribe((result) => {
      applyServerData(result.data);
    });

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [moduleId, cleanModule, userId, uidStr, defaultMode, queryClient]);

  const setViewMode = useCallback(
    (nextMode: T) => {
      dirtyLocalRef.current = true;
      setViewModeState(nextMode);
      saveViewMode(moduleId, nextMode, userId);

      if (queryClient && uidStr) {
        const queryKey = ['my-customizations', uidStr] as const;
        const currentMap = queryClient.getQueryData<CustomizationMap>(queryKey) ?? {};
        const currentSlot =
          (currentMap.view_modes as { modes?: Record<string, string> } | undefined) ?? {};
        const mergedModes = { ...(currentSlot.modes ?? {}), [cleanModule]: nextMode };
        const nextMap: CustomizationMap = {
          ...currentMap,
          view_modes: { modes: mergedModes },
        };
        queryClient.setQueryData(queryKey, nextMap);

        const sharedMap = queryClient.getQueryData<CustomizationMap>(MY_CUSTOMIZATIONS_KEY);
        if (sharedMap) {
          const sharedSlot =
            (sharedMap.view_modes as { modes?: Record<string, string> } | undefined) ?? {};
          queryClient.setQueryData(MY_CUSTOMIZATIONS_KEY, {
            ...sharedMap,
            view_modes: { modes: { ...(sharedSlot.modes ?? {}), [cleanModule]: nextMode } },
          });
        }

        saveMyCustomization('view_modes', { modes: mergedModes })
          .then((serverMap) => {
            if (serverMap.view_modes) {
              queryClient.setQueryData(queryKey, serverMap);
            }
          })
          .catch(() => {
            // Keep local optimistic preference if server save fails
          });
      }
    },
    [moduleId, cleanModule, userId, uidStr, queryClient]
  );

  return [viewMode, setViewMode];
}
