import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { StudioEntry } from '../StudioEntry';
import { httpClient } from '../../../../shared/api/client';
import { snapshot } from './studioFixture';

vi.mock('../../../../shared/api/client', () => ({ httpClient: { request: vi.fn() } }));
vi.mock('../../../../context/AuthContext', () => ({
  useAuth: () => ({ can: () => false, isOwner: false }),
}));
vi.mock('../../../pipeline/CreateLeadModal', () => ({ CreateLeadModal: () => null }));
vi.mock('../ProposalStudio', () => ({ ProposalStudio: () => <h1>Estimate preparation</h1> }));

beforeEach(() => {
  vi.mocked(httpClient.request).mockReset();
  vi.mocked(httpClient.request).mockImplementation((url, options) => {
    if (url.includes('/features')) return Promise.resolve({ enabled: true, canCreate: true });
    if (url.includes('/admin/clients'))
      return Promise.resolve({
        clients: [{ id: 7, full_name: 'Existing Customer', address: '10 Test Street' }],
      });
    if (url.includes('/admin/leads')) return Promise.resolve({ leads: [] });
    if (options?.method === 'POST') return Promise.resolve(snapshot());
    return Promise.reject(new Error('Unexpected request'));
  });
});

describe('customer-first estimate entry', () => {
  it('creates no draft until the person selects and confirms a customer', async () => {
    render(
      <QueryClientProvider
        client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      >
        <MemoryRouter initialEntries={['/estimates?mode=studio']}>
          <StudioEntry onClose={vi.fn()} />
        </MemoryRouter>
      </QueryClientProvider>,
    );
    const customer = await screen.findByRole('button', { name: /Existing Customer/ });
    expect(httpClient.request).not.toHaveBeenCalledWith(
      '/admin/proposal-studio',
      expect.objectContaining({ method: 'POST' }),
    );
    expect(screen.getByRole('button', { name: /Prepare estimate/ })).toBeDisabled();
    fireEvent.click(customer);
    fireEvent.click(screen.getByRole('button', { name: /Prepare estimate/ }));
    await screen.findByRole('heading', { name: 'Estimate preparation' });
    await waitFor(() => {
      expect(httpClient.request).toHaveBeenCalledWith(
        '/admin/proposal-studio',
        expect.objectContaining({ method: 'POST' }),
      );
    });
    const calls = vi
      .mocked(httpClient.request)
      .mock.calls.filter(
        ([url, options]) => url === '/admin/proposal-studio' && options?.method === 'POST',
      );
    expect(calls).toHaveLength(1);
    const payload = JSON.parse(calls[0][1]?.body as string) as { customer: { clientId: number } };
    expect(payload.customer.clientId).toBe(7);
  });
});
