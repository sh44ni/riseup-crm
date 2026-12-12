import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { enrichDeals, ColumnData } from '../pipelineTypes';
import { doesEventMatchDate } from '@/lib/calendarStore';
import { buildUnifiedCalendarItems } from '../calendar/calendarViewTypes';
import { PipelineDealModal } from '../PipelineDealModal';
import type { TeamOperationEvent } from '@/types/calendarTypes';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    user: { id: 1, name: 'Edith Guerrero', role: 'owner' },
    can: () => true,
    isOwner: true,
    canSignature: () => true,
  }),
}));

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    showToast: vi.fn(),
  }),
}));

vi.mock('@/lib/api', () => ({
  api: {
    getLeadDetail: vi.fn().mockResolvedValue({
      lead: {
        id: 101,
        full_name: 'Maria Sanchez',
        phone: '(760) 555-0144',
        email: 'maria@example.com',
        address: '412 Vista Way',
        city: 'Oceanside',
        zip: '92054',
        service_type: 'Residential Roofing',
        pipeline_stage: 'cold_lead',
        granular_stage: 'cold_lead',
      },
      activities: [],
      notes: [],
    }),
    getUsers: vi.fn().mockResolvedValue({ users: [] }),
  },
}));

describe('Dashboard Calendar & Lead Overview Modal', () => {
  it('enrichDeals marks unscheduled leads as isScheduled=false with null date fields instead of dumping onto Today', () => {
    const columns: ColumnData[] = [
      {
        id: 'cold_lead',
        title: 'Cold Lead',
        count: 2,
        accentColor: '#38bdf8',
        bgColor: '',
        borderColor: '',
        badgeClass: '',
        pillClass: '',
        iconType: 'phone',
        cards: [
          {
            id: '101',
            name: 'Unscheduled Homeowner',
            location: 'Oceanside, CA',
            service: 'Roof Repair',
            serviceColor: 'sky',
            time: '2h ago',
            siteVisitScheduledAt: null,
          },
          {
            id: '102',
            name: 'Scheduled Homeowner',
            location: 'Carlsbad, CA',
            service: 'Tile Re-Roof',
            serviceColor: 'emerald',
            time: '1d ago',
            siteVisitScheduledAt: '2026-10-22T14:30:00',
          },
        ],
      },
    ];

    const enriched = enrichDeals(columns);
    expect(enriched).toHaveLength(2);

    const unscheduled = enriched.find((d) => d.id === '101')!;
    expect(unscheduled.isScheduled).toBe(false);
    expect(unscheduled.scheduledDay).toBeNull();
    expect(unscheduled.scheduledMonth).toBeNull();
    expect(unscheduled.scheduledYear).toBeNull();

    const scheduled = enriched.find((d) => d.id === '102')!;
    expect(scheduled.isScheduled).toBe(true);
    expect(scheduled.scheduledDay).toBe(22);
    expect(scheduled.scheduledMonth).toBe(9); // October is 0-indexed month 9
    expect(scheduled.scheduledYear).toBe(2026);
  });

  it('doesEventMatchDate strictly matches year, month, and dayNumber without cross-month bleeding', () => {
    const octEvent: TeamOperationEvent = {
      id: 'evt-1',
      title: 'Roof Inspection',
      category: 'roof_inspection',
      priority: 'high',
      date: '2026-10-17',
      dayNumber: 17,
      month: 10,
      year: 2026,
      startTime: '09:00 AM',
      endTime: '10:00 AM',
      completed: false,
      assignedToUserId: 1,
      assignedToName: 'Jake Miller',
    };

    expect(doesEventMatchDate(octEvent, 17, 10, 2026)).toBe(true);
    expect(doesEventMatchDate(octEvent, 17, 11, 2026)).toBe(false);
    expect(doesEventMatchDate(octEvent, 17, 10, 2025)).toBe(false);
    expect(doesEventMatchDate(octEvent, 18, 10, 2026)).toBe(false);
  });

  it('buildUnifiedCalendarItems includes only scheduled leads and merges them with backend calendar operations', () => {
    const columns: ColumnData[] = [
      {
        id: 'scheduled',
        title: 'Estimate Scheduled',
        count: 2,
        accentColor: '#f59e0b',
        bgColor: '',
        borderColor: '',
        badgeClass: '',
        pillClass: '',
        iconType: 'calendar',
        cards: [
          {
            id: '201',
            name: 'Unscheduled Lead',
            location: 'Vista, CA',
            service: 'Shingle Roof',
            serviceColor: 'sky',
            time: '1h ago',
            siteVisitScheduledAt: null,
          },
          {
            id: '202',
            name: 'Scheduled Lead',
            location: 'Encinitas, CA',
            service: 'Solar + Roof',
            serviceColor: 'amber',
            time: '3h ago',
            siteVisitScheduledAt: '2026-10-25T10:00:00',
          },
        ],
      },
    ];

    const calendarOps: TeamOperationEvent[] = [
      {
        id: 'task-55',
        title: 'Material Delivery Check',
        category: 'boom_delivery',
        priority: 'normal',
        date: '2026-10-25',
        dayNumber: 25,
        month: 10,
        year: 2026,
        startTime: '08:30 AM',
        endTime: '09:30 AM',
        completed: false,
        assignedToUserId: 1,
        assignedToName: 'Crew A',
      },
    ];

    const deals = enrichDeals(columns);
    const unified = buildUnifiedCalendarItems(deals, calendarOps, () => 'bg-sky-100');

    expect(unified).toHaveLength(2);
    expect(unified.some((i) => i.title === 'Unscheduled Lead')).toBe(false);
    expect(unified.some((i) => i.title === 'Scheduled Lead' && i.kind === 'deal')).toBe(true);
    expect(unified.some((i) => i.title === 'Material Delivery Check' && i.kind === 'operation')).toBe(true);
  });

  it('PipelineDealModal always opens on Lead Overview tab by default and resets to Lead Overview when switching deals', () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });

    const dealA = {
      id: '101',
      name: 'Maria Sanchez',
      location: 'Oceanside, CA',
      service: 'Residential Roofing',
    };

    const dealB = {
      id: '102',
      name: 'David Kim',
      location: 'Carlsbad, CA',
      service: 'Tile Repair',
    };

    const { rerender } = render(
      <QueryClientProvider client={queryClient}>
        <PipelineDealModal deal={dealA} isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    // Verify Lead Overview content is visible immediately on open
    expect(screen.getByText('Contact Channels')).toBeInTheDocument();
    expect(screen.getByText('Property & Roof Specifications')).toBeInTheDocument();

    // Switch to Field Notes tab
    fireEvent.click(screen.getByRole('button', { name: 'Field Notes' }));
    expect(screen.queryByText('Contact Channels')).not.toBeInTheDocument();

    // Switch deal to dealB — modal must reset back to Lead Overview ('details')
    rerender(
      <QueryClientProvider client={queryClient}>
        <PipelineDealModal deal={dealB} isOpen={true} onClose={vi.fn()} />
      </QueryClientProvider>
    );

    expect(screen.getByText('Contact Channels')).toBeInTheDocument();
    expect(screen.getByText('Property & Roof Specifications')).toBeInTheDocument();
  });
});
