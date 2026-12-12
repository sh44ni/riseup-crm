import React from 'react';
import { describe, it, expect } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { useJobs } from '../useJobs';

function createWrapper() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  );
}

describe('useJobs', () => {
  it('markJobComplete sends notes, authorName, and authorRole to POST /api/admin/jobs/:id/complete', async () => {
    let capturedBody: Record<string, unknown> | null = null;
    let capturedId: string | null = null;

    server.use(
      http.get('*/api/admin/jobs', () =>
        HttpResponse.json({
          jobs: [
            {
              id: 42,
              job_number: 'JB-2026-0042',
              title: 'Roof Replacement',
              status: 'in_progress',
              client_name: 'Jane Homeowner',
            },
          ],
          summary: {
            total_active: 1,
            in_progress: 1,
            scheduled: 0,
            completed_mtd: 0,
            total_revenue_active: 18500,
          },
        })
      ),
      http.post('*/api/admin/jobs/:id/complete', async ({ params, request }) => {
        capturedId = String(params.id);
        capturedBody = (await request.json()) as Record<string, unknown>;
        return HttpResponse.json({
          job: {
            id: 42,
            job_number: 'JB-2026-0042',
            title: 'Roof Replacement',
            status: 'completed',
            client_name: 'Jane Homeowner',
          },
        });
      })
    );

    const { result } = renderHook(() => useJobs(), { wrapper: createWrapper() });

    await act(async () => {
      await result.current.markJobComplete(42, 'Final walkthrough passed with homeowner', {
        name: 'Carlos Rivera',
        role: 'Project Manager',
      });
    });

    expect(capturedId).toBe('42');
    expect(capturedBody).toEqual({
      notes: 'Final walkthrough passed with homeowner',
      authorName: 'Carlos Rivera',
      authorRole: 'Project Manager',
    });
  });
});
