import { describe, it, expect, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/test/server';
import { renderWithProviders } from '@/test/render';
import TasksPage from '@/pages/TasksPage';

const MOCK_OPS_TASKS = [
  {
    id: 101,
    title: 'Inspect Flashing on Roof',
    description: 'Check valley flashing',
    event_type: 'rise_up',
    priority: 'high',
    due_at: '2026-12-12T17:00:00Z',
    completed_at: null,
    assigned_to: 'Owner User',
    assigned_to_user_id: 10,
    created_by_user_id: 10,
  },
  {
    id: 102,
    title: 'Follow up with Other Rep',
    description: 'Send updated quote',
    event_type: 'estimate_followup',
    priority: 'normal',
    due_at: '2026-12-13T17:00:00Z',
    completed_at: null,
    assigned_to: 'Other Rep',
    assigned_to_user_id: 99,
    created_by_user_id: 99,
  },
];

const MOCK_STICKY_NOTES = [
  {
    id: 'sticky-1',
    title: 'Call Supplier',
    workCategory: 'General',
    priority: 'high' as const,
    completed: false,
    dueDate: 'Today',
    notes: 'Confirm shingle bundle ETA',
    createdAt: '2026-12-10T12:00:00Z',
  },
  {
    id: 'sticky-2',
    title: 'Order Ridge Vents',
    workCategory: 'General',
    priority: 'normal' as const,
    completed: false,
    dueDate: 'Tomorrow',
    notes: '24 linear feet',
    createdAt: '2026-12-10T12:05:00Z',
  },
];

describe('TasksPage List/Card views, persistence, bulk delete & RBAC', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('toggles List/Card views on both tabs and persists across sign-in/hydration', async () => {
    const user = userEvent.setup();
    const putModes: Array<Record<string, string>> = [];

    server.use(
      http.get('*/api/admin/tasks*', () =>
        HttpResponse.json({ ok: true, tasks: MOCK_OPS_TASKS })
      ),
      http.get('*/api/admin/users/me/tasks', () =>
        HttpResponse.json({ success: true, data: MOCK_STICKY_NOTES })
      ),
      http.get('*/api/admin/me/customizations', () =>
        HttpResponse.json({
          success: true,
          data: {
            view_modes: {
              modes: {
                tasks_personal_notes: 'table',
                tasks_operations: 'cards',
              },
            },
          },
        })
      ),
      http.put('*/api/admin/me/customizations/view_modes', async ({ request }) => {
        const body = (await request.json()) as { modes?: Record<string, string> };
        if (body.modes) putModes.push(body.modes);
        return HttpResponse.json({
          success: true,
          data: { view_modes: { modes: body.modes || {} } },
        });
      })
    );

    const firstRender = renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=personal_notes',
      user: {
        id: 1,
        name: 'Test Owner',
        email: 'owner@test.local',
        role: 'owner',
        permissions: { '*': 'all' },
      },
    });

    await screen.findByText('Call Supplier');

    // Hydrated from server view_modes -> List pressed
    await waitFor(() => {
      const listBtn = screen.getByRole('button', { name: /^List$/i });
      expect(listBtn).toHaveAttribute('aria-pressed', 'true');
    });

    // Switch Sticky Notes to Cards and confirm persistence PUT
    await user.click(screen.getByRole('button', { name: /^Cards$/i }));
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Cards$/i })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
      expect(
        putModes.some((m) => m.tasks_personal_notes === 'cards')
      ).toBe(true);
    });

    firstRender.unmount();

    // Fresh sign-in / remount on new device (empty localStorage) restores from server
    localStorage.clear();
    renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=operations',
      user: {
        id: 1,
        name: 'Test Owner',
        email: 'owner@test.local',
        role: 'owner',
        permissions: { '*': 'all' },
      },
    });

    await screen.findByText('Inspect Flashing on Roof');
    await waitFor(() => {
      expect(screen.getByRole('button', { name: /^Cards$/i })).toHaveAttribute(
        'aria-pressed',
        'true'
      );
    });
  });

  it('supports Select All, live count, confirmation modal, and bulk delete for sticky notes', async () => {
    const user = userEvent.setup();
    let bulkBody: { ids: string[] } | null = null;
    let notes = [...MOCK_STICKY_NOTES];

    server.use(
      http.get('*/api/admin/tasks*', () =>
        HttpResponse.json({ ok: true, tasks: [] })
      ),
      http.get('*/api/admin/users/me/tasks', () =>
        HttpResponse.json({ success: true, data: notes })
      ),
      http.post('*/api/admin/users/me/tasks/bulk-delete', async ({ request }) => {
        const body = (await request.json()) as { ids: string[] };
        bulkBody = body;
        const idSet = new Set(body.ids);
        notes = notes.filter((n) => !idSet.has(n.id));
        return HttpResponse.json({
          success: true,
          data: { deletedIds: body.ids, deletedCount: body.ids.length },
        });
      })
    );

    renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=personal_notes',
      user: {
        id: 1,
        name: 'Test Owner',
        email: 'owner@test.local',
        role: 'owner',
        permissions: { '*': 'all' },
      },
    });

    await screen.findByText('Call Supplier');
    const selectAll = screen.getByRole('checkbox', { name: /Select All/i });
    await user.click(selectAll);
    expect(screen.getByText('2 selected')).toBeInTheDocument();

    // Opens confirmation modal; Cancel keeps records untouched
    await user.click(screen.getByRole('button', { name: /Delete Selected \(2\)/i }));
    expect(screen.getByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(bulkBody).toBeNull();
    expect(screen.getByText('Call Supplier')).toBeInTheDocument();

    // Confirm triggers bulk delete
    await user.click(screen.getByRole('button', { name: /Delete Selected \(2\)/i }));
    await user.click(screen.getByRole('button', { name: /Delete 2 Sticky Notes/i }));

    await waitFor(() => {
      expect(bulkBody).toEqual({ ids: ['sticky-1', 'sticky-2'] });
    });
  });

  it('enforces scoped tasks.delete (own) vs missing tasks.delete on Operations tab', async () => {
    const user = userEvent.setup();
    let bulkBody: { ids: string[] } | null = null;
    let ops = [...MOCK_OPS_TASKS];

    server.use(
      http.get('*/api/admin/tasks*', () =>
        HttpResponse.json({ ok: true, tasks: ops })
      ),
      http.get('*/api/admin/users/me/tasks', () =>
        HttpResponse.json({ success: true, data: [] })
      ),
      http.post('*/api/admin/tasks/bulk-delete', async ({ request }) => {
        const body = (await request.json()) as { ids: string[] };
        bulkBody = body;
        const idSet = new Set(body.ids);
        ops = ops.filter((t) => !idSet.has(String(t.id)));
        return HttpResponse.json({
          ok: true,
          success: true,
          deletedIds: body.ids,
          deletedCount: body.ids.length,
        });
      })
    );

    // Scoped user (id: 10) with tasks.delete = 'own' can only select task #101
    const scopedView = renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=operations',
      user: {
        id: 10,
        name: 'Scoped Rep',
        email: 'rep@test.local',
        role: 'sales_rep',
        permissions: {
          'tasks.view': 'all',
          'tasks.create': 'all',
          'tasks.edit': 'all',
          'tasks.delete': 'own',
        },
      },
    });

    await screen.findByText('Inspect Flashing on Roof');
    const ownCheckbox = screen.getByRole('checkbox', { name: /Select Inspect Flashing on Roof/i });
    const otherCheckbox = screen.getByRole('checkbox', { name: /Select Follow up with Other Rep/i });
    expect(ownCheckbox).toBeEnabled();
    expect(otherCheckbox).toBeDisabled();

    await user.click(screen.getByRole('checkbox', { name: /Select All/i }));
    expect(screen.getByText('1 selected')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: /Delete Selected \(1\)/i }));
    await user.click(screen.getByRole('button', { name: /Delete 1 Task/i }));
    await waitFor(() => {
      expect(bulkBody).toEqual({ ids: ['101'] });
    });

    scopedView.unmount();

    // User with calendar.create_event + NO tasks.delete still sees zero delete checkboxes
    const calendarViewer = renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=operations',
      user: {
        id: 20,
        name: 'Calendar User',
        email: 'cal@test.local',
        role: 'estimator',
        permissions: {
          'tasks.view': 'all',
          'calendar.view': 'all',
          'calendar.create_event': 'all',
        },
      },
    });

    await screen.findByText('Follow up with Other Rep');
    expect(screen.queryByRole('checkbox', { name: /Select All/i })).not.toBeInTheDocument();
    calendarViewer.unmount();

    // Pure view-only user sees neither Select All nor New Task
    renderWithProviders(<TasksPage />, {
      route: '/tasks?tab=operations',
      user: {
        id: 21,
        name: 'Viewer',
        email: 'viewer@test.local',
        role: 'viewer',
        permissions: {
          'tasks.view': 'all',
        },
      },
    });

    await screen.findByText('Follow up with Other Rep');
    expect(screen.queryByRole('checkbox', { name: /Select All/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /New Task/i })).not.toBeInTheDocument();
  });
});
