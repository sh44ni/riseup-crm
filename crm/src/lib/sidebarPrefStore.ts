import { useState, useEffect, useCallback } from 'react';
import { useAuth } from '@/context/AuthContext';

export const SIDEBAR_PINNED_STORAGE_KEY_PREFIX = 'riseup.sidebar.pinned.v1';

export function getSidebarStorageKey(userId?: string): string {
  return `${SIDEBAR_PINNED_STORAGE_KEY_PREFIX}:${userId || 'default'}`;
}

export function getSavedPinned(userId?: string): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const key = getSidebarStorageKey(userId);
    const raw = localStorage.getItem(key);
    if (raw === null) return true; // Default: pinned (expanded)
    return JSON.parse(raw) === true;
  } catch {
    return true;
  }
}

const SIDEBAR_PIN_EVENT = 'riseup:sidebar-pin-changed';

export function savePinned(pinned: boolean, userId?: string): void {
  if (typeof window === 'undefined') return;
  try {
    const key = getSidebarStorageKey(userId);
    localStorage.setItem(key, JSON.stringify(pinned));
    window.dispatchEvent(new CustomEvent(SIDEBAR_PIN_EVENT, { detail: { key, pinned } }));
  } catch {
    // Ignore localStorage quota or private mode errors
  }
}

export function useSidebarPin() {
  const { user } = useAuth();
  const userId = user?.id ? String(user.id) : 'default';

  const [isPinned, setIsPinnedState] = useState<boolean>(() => getSavedPinned(userId));

  // Sync when user changes
  useEffect(() => {
    setIsPinnedState(getSavedPinned(userId));
  }, [userId]);

  const setPinned = useCallback(
    (value: boolean | ((prev: boolean) => boolean)) => {
      setIsPinnedState((prev) => {
        const next = typeof value === 'function' ? value(prev) : value;
        savePinned(next, userId);
        return next;
      });
    },
    [userId]
  );

  const togglePinned = useCallback(() => {
    setPinned((prev) => !prev);
  }, [setPinned]);

  // Sync across components in the same tab AND across tabs/windows
  useEffect(() => {
    const targetKey = getSidebarStorageKey(userId);
    const handleStorage = (e: StorageEvent) => {
      if (e.key === targetKey && e.newValue !== null) {
        try {
          setIsPinnedState(JSON.parse(e.newValue) === true);
        } catch {
          // Ignore parse errors
        }
      }
    };
    const handleCustom = (e: Event) => {
      const detail = (e as CustomEvent<{ key: string; pinned: boolean }>).detail;
      if (detail && detail.key === targetKey) {
        setIsPinnedState(Boolean(detail.pinned));
      }
    };
    window.addEventListener('storage', handleStorage);
    window.addEventListener(SIDEBAR_PIN_EVENT, handleCustom);
    return () => {
      window.removeEventListener('storage', handleStorage);
      window.removeEventListener(SIDEBAR_PIN_EVENT, handleCustom);
    };
  }, [userId]);

  return { isPinned, setPinned, togglePinned };
}
