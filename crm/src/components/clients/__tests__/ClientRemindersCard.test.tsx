import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderWithProviders } from '@/test/render';
import { ClientRemindersCard } from '@/components/clients/ClientRemindersCard';
import type { ClientTask } from '@/types/client360Types';

const CLIENT_TASKS: ClientTask[] = [
  {
    id: '201',
    title: 'Call Client About Shingles',
    description: 'Confirm color choice',
    dueDate: 'Dec 12',
    completed: false,
    assignedTo: 'Owner User',
    assignedToUserId: 10,
    createdByUserId: 10,
    priority: 'high',
  },
  {
    id: '202',
    title: 'Send Permit Copy',
    dueDate: 'Dec 14',
    completed: false,
    assignedTo: 'Other Rep',
    assignedToUserId: 88,
    createdByUserId: 88,
    priority: 'medium',
  },
];

describe('ClientRemindersCard (Client 360 Tasks Tab)', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('switches between List and Card views and executes scoped bulk delete with confirmation', async () => {
    const user = userEvent.setup();
    let bulkIds: string[] | null = null;

    server.use(
      http.post('*/api/admin/tasks/bulk-delete', async ({ request }) => {
        const body = (await request.json()) as { ids: string[] };
        bulkIds = body.ids;
        return HttpResponse.json({
          ok: true,
          success: true,
          deletedIds: body.ids,
          deletedCount: body.ids.length,
        });
      })
    );

    renderWithProviders(
      <ClientRemindersCard
        clientId="55"
        tasks={CLIENT_TASKS}
      />,
      {
        user: {
          id: 10,
          name: 'Scoped Rep',
          email: 'rep@test.local',
          role: 'sales_rep',
          permissions: {
            'clients.view': 'all',
            'clients.edit': 'all',
            'tasks.view': 'all',
            'tasks.create': 'all',
            'tasks.edit': 'all',
            'tasks.delete': 'own',
          },
        },
      }
    );

    expect(screen.getByText('Call Client About Shingles')).toBeInTheDocument();

    // Switch to Cards view and confirm persistence
    await user.click(screen.getByRole('button', { name: /^Cards$/i }));
    expect(screen.getByRole('button', { name: /^Cards$/i })).toHaveAttribute(
      'aria-pressed',
      'true'
    );

    // Scoped own delete: only task 201 selectable
    expect(
      screen.getByRole('checkbox', { name: /Select task Call Client About Shingles/i })
    ).toBeEnabled();
    expect(
      screen.getByRole('checkbox', { name: /Select task Send Permit Copy/i })
    ).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /Select All/i }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete Selected \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /Delete 1 Task/i }));

    await waitFor(() => {
      expect(bulkIds).toEqual(['201']);
    });
  });
});
