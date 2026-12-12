import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { ReferenceClientStep } from './ReferenceClientStep';
import type { ReferenceProposal } from './referenceTypes';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { request } }));
it('fills the linked client using the verified property address', async () => {
  request.mockResolvedValue({
    leads: [
      {
        id: 42,
        client_id: 7,
        full_name: 'Alex Morgan',
        email: 'alex@example.com',
        phone: '555-0100',
        address: '1 Old St',
        city: 'Vista',
        client_360_address: '42 Cedar Ave',
        client_360_city: 'Oceanside',
        client_360_zip: '92054',
      },
    ],
  });
  const change = vi.fn();
  const data = {
    proposalDate: '2026-11-24',
    client: { name: '', email: '', phone: '', property: '', city: '', leadId: '', clientId: '' },
  } as ReferenceProposal;
  render(<ReferenceClientStep data={data} onChange={change} onDateChange={vi.fn()} />);
  fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Alex' } });
  await waitFor(() => expect(screen.getByRole('button', { name: /Alex Morgan/ })).toBeVisible());
  fireEvent.click(screen.getByRole('button', { name: /Alex Morgan/ }));
  expect(change).toHaveBeenCalledWith(
    expect.objectContaining({
      name: 'Alex Morgan',
      leadId: '42',
      clientId: '7',
      property: '42 Cedar Ave',
      city: 'Oceanside 92054',
      email: 'alex@example.com',
    }),
  );
  expect(request).toHaveBeenCalledWith('/admin/leads?search=Alex&limit=25');
});
