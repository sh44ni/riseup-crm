import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { WizardShell } from './WizardShell';
import {
  DEFAULT_PLAN_A,
  DEFAULT_PLAN_B,
  DEFAULT_ADDON_1,
  DEFAULT_ADDON_2,
  DEFAULT_PRICING,
} from '@/shared/config/estimateConstants';
import type { TwoOptionsEstimate } from '@/types/estimateContractTypes';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { request }, API_ORIGIN: '' }));
vi.mock('@/lib/sidebarPrefStore', () => ({ useSidebarPin: () => ({ isPinned: false }) }));
vi.mock('@/lib/cacheSync', () => ({ invalidateCrmGraph: vi.fn() }));
vi.mock('./PreviewPanel', () => ({ PreviewPanel: () => <p>Preview</p> }));
vi.mock('./steps/DetailsStep', () => ({
  DetailsStep: ({
    data,
    onDataChange,
  }: {
    data: TwoOptionsEstimate;
    onDataChange: (value: Partial<TwoOptionsEstimate>) => void;
  }) => (
    <input
      aria-label="Client name"
      value={data.client.name}
      onChange={(event) => onDataChange({ client: { ...data.client, name: event.target.value } })}
    />
  ),
}));
const data: TwoOptionsEstimate = {
  templateId: 'two-options',
  status: 'draft',
  proposalDate: '2026-11-24',
  client: { name: 'Original', property: '', email: '', phone: '', leadId: '' },
  plans: [DEFAULT_PLAN_A, DEFAULT_PLAN_B],
  addons: [DEFAULT_ADDON_1, DEFAULT_ADDON_2],
  pricing: DEFAULT_PRICING,
  photo2: { mode: 'reuse-photo1' },
  wizardStep: 1,
};
beforeEach(() => {
  window.history.replaceState(null, '', '/?mode=studio&id=42');
  request.mockReset();
});
function open(onBack: () => void) {
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <WizardShell estimateId="42" onBack={onBack} />
    </QueryClientProvider>,
  );
}

it('saves the latest edit after an in-flight autosave before leaving the original wizard', async () => {
  let completeFirst: () => void = () => {};
  const writes: string[] = [];
  request.mockImplementation(async (path: string, options?: { method: string; body: string }) => {
    if (path === '/admin/estimates/42')
      return { estimate: { id: 42, status: 'draft', proposal_data: data } };
    if (options?.method === 'PATCH') {
      const name = (JSON.parse(options.body) as TwoOptionsEstimate).client.name;
      writes.push(name);
      if (name === 'First edit')
        await new Promise<void>((resolve) => {
          completeFirst = resolve;
        });
    }
    return { ok: true };
  });
  const back = vi.fn();
  open(back);
  const name = await screen.findByRole('textbox', { name: 'Client name' });
  fireEvent.change(name, { target: { value: 'First edit' } });
  await waitFor(() => expect(writes).toEqual(['First edit']), { timeout: 2500 });
  fireEvent.change(name, { target: { value: 'Latest edit' } });
  fireEvent.click(screen.getByRole('button', { name: 'Back to Estimates' }));
  expect(back).not.toHaveBeenCalled();
  await act(async () => {
    completeFirst();
  });
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(writes).toEqual(['First edit', 'Latest edit']);
});

it('keeps edits visible when saving before exit fails', async () => {
  request.mockImplementation(async (path: string) => {
    if (path === '/admin/estimates/42')
      return { estimate: { id: 42, status: 'draft', proposal_data: data } };
    throw new Error('Could not save changes');
  });
  const back = vi.fn();
  open(back);
  fireEvent.change(await screen.findByRole('textbox', { name: 'Client name' }), {
    target: { value: 'Keep this edit' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'Back to Estimates' }));
  await waitFor(() =>
    expect(screen.getByRole('alert')).toHaveTextContent('Could not save changes'),
  );
  expect(back).not.toHaveBeenCalled();
  expect(screen.getByRole('textbox', { name: 'Client name' })).toHaveValue('Keep this edit');
});

it('leaves an unchanged saved draft without an unnecessary write', async () => {
  request.mockResolvedValue({ estimate: { id: 42, status: 'draft', proposal_data: data } });
  const back = vi.fn();
  open(back);
  await screen.findByRole('textbox', { name: 'Client name' });
  fireEvent.click(screen.getByRole('button', { name: 'Back to Estimates' }));
  await waitFor(() => expect(back).toHaveBeenCalledOnce());
  expect(request.mock.calls.filter(([, options]) => options?.method === 'PATCH')).toHaveLength(0);
});
