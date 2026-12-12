import React from 'react';
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import {
  getViewModeStorageKey,
  getSavedViewMode,
  saveViewMode,
  useModuleViewMode,
} from '../viewModePreferenceUtils';

function TestModuleHarness({
  moduleId,
  defaultMode,
  userId,
}: {
  moduleId: string;
  defaultMode: 'table' | 'cards';
  userId?: number | null;
}) {
  const [viewMode, setViewMode] = useModuleViewMode(moduleId, defaultMode, userId);
  return (
    <div>
      <span data-testid={`mode-${moduleId}`}>{viewMode}</span>
      <button type="button" onClick={() => setViewMode('table')}>
        Set Table ({moduleId})
      </button>
      <button type="button" onClick={() => setViewMode('cards')}>
        Set Cards ({moduleId})
      </button>
    </div>
  );
}

describe('viewModePreferenceUtils & useModuleViewMode', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('scopes storage keys independently per module and per user', () => {
    expect(getViewModeStorageKey('clients', 10)).toBe('riseup_view_mode_clients_user_10');
    expect(getViewModeStorageKey('leads', 10)).toBe('riseup_view_mode_leads_user_10');
    expect(getViewModeStorageKey('jobs', 20)).toBe('riseup_view_mode_jobs_user_20');
    expect(getViewModeStorageKey('clients', null)).toBe('riseup_view_mode_clients_guest');

    saveViewMode('clients', 'table', 10);
    saveViewMode('leads', 'cards', 10);
    saveViewMode('clients', 'cards', 20);

    expect(getSavedViewMode('clients', 'cards', 10)).toBe('table');
    expect(getSavedViewMode('leads', 'table', 10)).toBe('cards');
    expect(getSavedViewMode('jobs', 'cards', 10)).toBe('cards'); // unaffected
    expect(getSavedViewMode('clients', 'table', 20)).toBe('cards'); // User 20 unaffected by User 10
  });

  it('restores each user selection across module switches, page refreshes, and sign-in changes', () => {
    // User 1 opens Clients (default: cards) and Leads (default: table)
    const { rerender, unmount } = render(
      <div>
        <TestModuleHarness moduleId="clients" defaultMode="cards" userId={1} />
        <TestModuleHarness moduleId="leads" defaultMode="table" userId={1} />
        <TestModuleHarness moduleId="jobs" defaultMode="cards" userId={1} />
      </div>
    );

    expect(screen.getByTestId('mode-clients').textContent).toBe('cards');
    expect(screen.getByTestId('mode-leads').textContent).toBe('table');
    expect(screen.getByTestId('mode-jobs').textContent).toBe('cards');

    // User 1 switches Clients to Table and Leads to Cards
    fireEvent.click(screen.getByText('Set Table (clients)'));
    fireEvent.click(screen.getByText('Set Cards (leads)'));

    expect(screen.getByTestId('mode-clients').textContent).toBe('table');
    expect(screen.getByTestId('mode-leads').textContent).toBe('cards');
    expect(screen.getByTestId('mode-jobs').textContent).toBe('cards'); // Jobs unchanged

    // Simulate User 2 signing in: sees defaults, then sets Jobs to Table
    rerender(
      <div>
        <TestModuleHarness moduleId="clients" defaultMode="cards" userId={2} />
        <TestModuleHarness moduleId="leads" defaultMode="table" userId={2} />
        <TestModuleHarness moduleId="jobs" defaultMode="cards" userId={2} />
      </div>
    );

    expect(screen.getByTestId('mode-clients').textContent).toBe('cards');
    expect(screen.getByTestId('mode-leads').textContent).toBe('table');
    expect(screen.getByTestId('mode-jobs').textContent).toBe('cards');

    fireEvent.click(screen.getByText('Set Table (jobs)'));
    expect(screen.getByTestId('mode-jobs').textContent).toBe('table');

    // Simulate page refresh and User 1 signing back in
    unmount();
    render(
      <div>
        <TestModuleHarness moduleId="clients" defaultMode="cards" userId={1} />
        <TestModuleHarness moduleId="leads" defaultMode="table" userId={1} />
        <TestModuleHarness moduleId="jobs" defaultMode="cards" userId={1} />
      </div>
    );

    expect(screen.getByTestId('mode-clients').textContent).toBe('table');
    expect(screen.getByTestId('mode-leads').textContent).toBe('cards');
    expect(screen.getByTestId('mode-jobs').textContent).toBe('cards');
  });

  it('hydrates and persists view modes via server customizations across fresh device/sign-in when QueryClientProvider is present', async () => {
    let savedPayload: unknown = null;

    server.use(
      http.get('*/api/admin/me/customizations', () =>
        HttpResponse.json({
          success: true,
          data: {
            view_modes: {
              modes: {
                clients: 'table',
              },
            },
          },
        })
      ),
      http.put('*/api/admin/me/customizations/:slotKey', async ({ request }) => {
        savedPayload = await request.json();
        return HttpResponse.json({
          success: true,
          data: {
            view_modes: savedPayload,
          },
        });
      })
    );

    const queryClient = new QueryClient({
      defaultOptions: {
        queries: { retry: false, gcTime: 0 },
      },
    });

    // Fresh device (localStorage empty): server customization overrides defaultMode
    render(
      <QueryClientProvider client={queryClient}>
        <TestModuleHarness moduleId="clients" defaultMode="cards" userId={42} />
        <TestModuleHarness moduleId="leads" defaultMode="table" userId={42} />
      </QueryClientProvider>
    );

    await waitFor(() => {
      expect(screen.getByTestId('mode-clients').textContent).toBe('table');
    });
    expect(screen.getByTestId('mode-leads').textContent).toBe('table');
    expect(getSavedViewMode('clients', 'cards', 42)).toBe('table');

    // Flipping leads to cards merges with existing modes and saves to server
    fireEvent.click(screen.getByText('Set Cards (leads)'));
    expect(screen.getByTestId('mode-leads').textContent).toBe('cards');

    await waitFor(() => {
      expect(savedPayload).toEqual({
        modes: {
          clients: 'table',
          leads: 'cards',
        },
      });
    });
  });
});
