import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { useLeads } from '../useLeads';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: '1', name: 'Maria Lopez', role: 'Admin' },
  }),
}));

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useLeads', () => {
  it('derives unique non-empty sources from loaded leads and preserves existing notes when lead is not in current page slice', async () => {
    const captured: { patchedPayload: Record<string, unknown> | null } = { patchedPayload: null };

    server.use(
      http.get('*/api/admin/leads', () =>
        HttpResponse.json({
          leads: [
            {
              id: 1,
              full_name: 'Page One Lead',
              phone: '5551112222',
              email: 'one@example.com',
              service_interest: 'Roof Repair',
              source: 'Google Ads',
              status: 'new',
              created_at: '2026-01-01T00:00:00Z',
            },
            {
              id: 2,
              full_name: 'Second Lead',
              phone: '5553334444',
              email: 'two@example.com',
              service_interest: 'Solar Roofing',
              lead_source: 'manual',
              status: 'contacted',
              created_at: '2026-01-02T00:00:00Z',
            },
          ],
          total: 2,
          counts: { all: 2, leads: 2, new_clients: 0, existing_clients: 0, lost_leads: 0 },
        })
      ),
      http.get('*/api/admin/leads/:id', ({ params }) =>
        HttpResponse.json({
          lead: {
            id: Number(params.id),
            full_name: 'Off-Page Lead',
            phone: '5559990000',
            email: 'offpage@example.com',
            service_interest: 'Roof Replacement',
            source: 'Yelp',
            status: 'new',
            notes: '[10/01/2026 - Admin • System]: Historical note on page 2',
            created_at: '2026-01-03T00:00:00Z',
          },
        })
      ),
      http.put('*/api/admin/leads/:id', async ({ request }) => {
        captured.patchedPayload = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          lead: {
            id: 999,
            full_name: 'Off-Page Lead',
            status: 'new',
            notes: captured.patchedPayload?.notes,
          },
        });
      }),
      http.post('*/api/admin/leads/:id/activities', () =>
        HttpResponse.json({ id: 501, status: 'ok' })
      )
    );

    const { result } = renderHook(() => useLeads(), { wrapper: createWrapper() });

    await waitFor(() => {
      expect(result.current.leads).toHaveLength(2);
    });

    expect(result.current.sources).toEqual(['website', 'manual']);

    await act(async () => {
      await result.current.addNote(999, 'New inspection follow-up note', {
        name: 'Carlos Rivera',
        role: 'Sales Rep',
      });
    });

    expect(captured.patchedPayload).not.toBeNull();
    expect(String(captured.patchedPayload?.notes)).toContain('Historical note on page 2');
    expect(String(captured.patchedPayload?.notes)).toContain('New inspection follow-up note');
  });
});
