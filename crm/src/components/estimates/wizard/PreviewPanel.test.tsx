import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { expect, it, vi } from 'vitest';
import { PreviewPanel } from './PreviewPanel';
import {
  DEFAULT_PLAN_A,
  DEFAULT_PLAN_B,
  DEFAULT_ADDON_1,
  DEFAULT_ADDON_2,
  DEFAULT_PRICING,
} from '@/shared/config/estimateConstants';
import type { TwoOptionsEstimate } from '@/types/estimateContractTypes';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { request } }));
const data: TwoOptionsEstimate = {
  templateId: 'two-options',
  status: 'draft',
  proposalDate: '2026-11-24',
  client: { name: 'Test', property: '', email: '', phone: '', leadId: '' },
  plans: [DEFAULT_PLAN_A, DEFAULT_PLAN_B],
  addons: [DEFAULT_ADDON_1, DEFAULT_ADDON_2],
  pricing: DEFAULT_PRICING,
  photo2: { mode: 'reuse-photo1' },
};

it('does not replace a newer page with a slower previous-page response', async () => {
  let first: (value: string) => void = () => {};
  let second: (value: string) => void = () => {};
  request
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          first = resolve;
        }),
    )
    .mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          second = resolve;
        }),
    );
  render(
    <PreviewPanel estimateId="42" data={data} currentStep={1} previewPage={1} lastSaved={null} />,
  );
  await waitFor(() => expect(request).toHaveBeenCalledOnce());
  fireEvent.click(screen.getByRole('button', { name: 'Next preview page' }));
  await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
  await act(async () => {
    second('<p>Page two</p>');
  });
  await waitFor(() =>
    expect(screen.getByTitle('Estimate PDF Preview')).toHaveAttribute('srcdoc', '<p>Page two</p>'),
  );
  await act(async () => {
    first('<p>Old page one</p>');
  });
  expect(screen.getByTitle('Estimate PDF Preview')).toHaveAttribute('srcdoc', '<p>Page two</p>');
});
