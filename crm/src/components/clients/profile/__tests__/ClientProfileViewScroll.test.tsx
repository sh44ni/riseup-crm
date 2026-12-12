import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ClientProfileView } from '../ClientProfileView';
import type { Client360Record } from '@/types/client360Types';

vi.mock('@/context/AuthContext', () => ({
  useAuth: () => ({
    isOwner: true,
    can: () => true,
    user: { id: 1, name: 'Marc', role: 'owner' },
  }),
}));

const makeClient = (id: string, name: string): Client360Record => ({
  id,
  name,
  email: `${id}@example.com`,
  phone: '(760) 555-0199',
  address: '100 Main St',
  city: 'Oceanside',
  state: 'CA',
  zip: '92054',
  status: 'active_job',
  pipelineStage: 'active_jobs',
  pipelineStageLabel: 'Active Jobs',
  dealValue: 18500,
  assignedRep: { name: 'Marc', role: 'Owner', avatarInitials: 'M' },
  roofSpecs: {
    roofMaterial: 'Tile Roof',
    roofAreaSqFt: 2200,
    roofAgeYears: 15,
    pitch: '4/12',
    stories: '1 Story',
    deckingCondition: 'Good',
    hoaCommunity: 'No HOA',
  },
  billingSummary: {
    totalPaid: 0,
    balanceDue: 18500,
    invoices: [],
  },
  warrantySummary: {
    status: 'pending',
    coverageYears: 10,
    startDate: '',
    expirationDate: '',
    certificates: [],
  },
  timeline: [],
  quotes: [],
  tasks: [],
  media: [],
} as unknown as Client360Record);

describe('ClientProfileView scroll reset', () => {
  it('resets scrollTop of the CRM scroll container to 0 when opening another client', () => {
    const queryClient = new QueryClient();
    const clientA = makeClient('101', 'Alice Homeowner');
    const clientB = makeClient('202', 'Bob Homeowner');
    const noop = vi.fn();
    const asyncNoop = vi.fn(async () => {});

    const scrollContainer = document.createElement('div');
    scrollContainer.setAttribute('data-crm-scroll-container', 'true');
    document.body.appendChild(scrollContainer);

    const { rerender, unmount } = render(
      <QueryClientProvider client={queryClient}>
        <ClientProfileView
          client={clientA}
          clients={[clientA, clientB]}
          selectedClientId={clientA.id}
          onSelectClientId={noop}
          onBackToDirectory={noop}
          activeTab="overview"
          onTabChange={noop}
          canViewFinances={false}
          onOpenLogModal={noop}
          onOpenEditSpecs={noop}
          onOpenEditContact={noop}
          onReactivateDeal={noop}
          onOpenMarkLost={noop}
          onToggleTask={noop}
          onAddTask={noop}
          onUploadMedia={asyncNoop}
          onDeleteMedia={asyncNoop}
        />
      </QueryClientProvider>,
      { container: scrollContainer }
    );

    // Simulate user scrolling down on Client A's profile
    scrollContainer.scrollTop = 640;
    expect(scrollContainer.scrollTop).toBe(640);

    // Switch to Client B
    rerender(
      <QueryClientProvider client={queryClient}>
        <ClientProfileView
          client={clientB}
          clients={[clientA, clientB]}
          selectedClientId={clientB.id}
          onSelectClientId={noop}
          onBackToDirectory={noop}
          activeTab="overview"
          onTabChange={noop}
          canViewFinances={false}
          onOpenLogModal={noop}
          onOpenEditSpecs={noop}
          onOpenEditContact={noop}
          onReactivateDeal={noop}
          onOpenMarkLost={noop}
          onToggleTask={noop}
          onAddTask={noop}
          onUploadMedia={asyncNoop}
          onDeleteMedia={asyncNoop}
        />
      </QueryClientProvider>
    );

    expect(scrollContainer.scrollTop).toBe(0);
    unmount();
    scrollContainer.remove();
  });
});
