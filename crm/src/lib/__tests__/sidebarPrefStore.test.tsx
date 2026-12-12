import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import {
  getSidebarStorageKey,
  getSavedPinned,
  savePinned,
  SIDEBAR_PINNED_STORAGE_KEY_PREFIX,
} from '../sidebarPrefStore';
import { CrmSidebar } from '@/components/layout/CrmSidebar';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 'user-test-1', name: 'Test User', role: 'owner' },
    can: () => true,
    isOwner: true,
  }),
}));

vi.mock('@/context/CompanyContext', () => ({
  useCompany: () => ({
    city: 'Oceanside',
    websiteUrl: 'https://riseuproofing.com',
  }),
}));

vi.mock('@/lib/personalTasksStore', () => ({
  usePersonalTasks: () => ({
    activeCount: 0,
  }),
}));

vi.mock('@/lib/dashboardStatsStore', () => ({
  useDashboardStats: () => ({
    stats: { newLeads: 2 },
  }),
}));

vi.mock('@/lib/sidebarPhotoStore', () => ({
  useSidebarPhoto: () => ({
    photoUrl: null,
    savePhoto: vi.fn(),
    resetPhoto: vi.fn(),
    isSaving: false,
  }),
}));

vi.mock('@/features/flags/useFeature', () => ({
  useFeature: () => true,
}));

vi.mock('@/lib/routePreloader', () => ({
  preloadRoute: vi.fn(),
}));

vi.mock('@/components/common/ThemeToggleSwitch', () => ({
  ThemeToggleSwitch: () => <div data-testid="theme-toggle" />,
}));

describe('sidebarPrefStore & CrmSidebar pin/collapse behavior', () => {
  beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it('generates user-specific storage keys', () => {
    expect(getSidebarStorageKey('user-123')).toBe(
      `${SIDEBAR_PINNED_STORAGE_KEY_PREFIX}:user-123`
    );
    expect(getSidebarStorageKey()).toBe(
      `${SIDEBAR_PINNED_STORAGE_KEY_PREFIX}:default`
    );
  });

  it('defaults to pinned (true) when no preference is saved', () => {
    expect(getSavedPinned('user-456')).toBe(true);
    expect(getSavedPinned()).toBe(true);
  });

  it('saves and reads unpinned (false) preference per user', () => {
    savePinned(false, 'user-1');
    expect(getSavedPinned('user-1')).toBe(false);

    // Another user still defaults to true
    expect(getSavedPinned('user-2')).toBe(true);

    // Update user-2 to false, user-1 back to true
    savePinned(false, 'user-2');
    savePinned(true, 'user-1');
    expect(getSavedPinned('user-1')).toBe(true);
    expect(getSavedPinned('user-2')).toBe(false);
  });

  it('gracefully handles corrupted localStorage values', () => {
    const key = getSidebarStorageKey('user-corrupt');
    localStorage.setItem(key, '{not-valid-json');
    expect(getSavedPinned('user-corrupt')).toBe(true);
  });

  it('keeps sidebar expanded while pinned, collapses to icon-only on unpin without expanding on hover, and reopens via explicit expand/pin button across sessions', () => {
    const { unmount } = render(
      <MemoryRouter initialEntries={['/']}>
        <CrmSidebar />
      </MemoryRouter>
    );

    const sidebar = screen.getByTestId('crm-sidebar');
    // 1. Default state is pinned & expanded
    expect(sidebar.getAttribute('data-pinned')).toBe('true');
    expect(sidebar.className).toContain('w-64');
    expect(screen.getByText('Dashboard')).toBeTruthy();

    // 2. Click unpin button -> collapses to icon-only view (w-[72px]) and saves preference
    const unpinBtn = screen.getByTestId('sidebar-pin-toggle');
    expect(unpinBtn.getAttribute('aria-label')).toBe('Unpin and collapse sidebar');
    fireEvent.click(unpinBtn);

    expect(sidebar.getAttribute('data-pinned')).toBe('false');
    expect(sidebar.className).toContain('w-[72px]');
    expect(screen.queryByText('Dashboard')).toBeNull();
    expect(getSavedPinned('user-test-1')).toBe(false);

    // 3. Hovering over the collapsed sidebar does NOT expand it
    fireEvent.mouseEnter(sidebar);
    expect(sidebar.getAttribute('data-pinned')).toBe('false');
    expect(sidebar.className).toContain('w-[72px]');
    expect(screen.queryByText('Dashboard')).toBeNull();

    // 4. Unmount and remount (simulating a new session) -> restores collapsed preference
    unmount();
    render(
      <MemoryRouter initialEntries={['/']}>
        <CrmSidebar />
      </MemoryRouter>
    );

    const remountedSidebar = screen.getByTestId('crm-sidebar');
    expect(remountedSidebar.getAttribute('data-pinned')).toBe('false');
    expect(remountedSidebar.className).toContain('w-[72px]');

    // 5. Click the explicit expand/pin button -> reopens full sidebar and saves preference
    const expandBtn = screen.getByTestId('sidebar-pin-toggle');
    expect(expandBtn.getAttribute('aria-label')).toBe('Expand and pin sidebar');
    fireEvent.click(expandBtn);

    expect(remountedSidebar.getAttribute('data-pinned')).toBe('true');
    expect(remountedSidebar.className).toContain('w-64');
    expect(screen.getByText('Dashboard')).toBeTruthy();
    expect(getSavedPinned('user-test-1')).toBe(true);
  });
});
