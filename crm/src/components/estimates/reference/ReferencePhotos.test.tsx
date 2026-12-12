import { fireEvent, render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ReferencePhotos } from './ReferencePhotos';
import type { ReferenceProposal } from './referenceTypes';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { request }, API_ORIGIN: '' }));
vi.mock('../wizard/PhotoFrameEditor', () => ({ PhotoFrameEditor: () => <p>Crop controls</p> }));
const slots = [1, 2, 3].map((number) => ({
  id: `condition-${number}`,
  label: `Photo ${number}`,
  page: 3,
}));
const data = {
  schemaVersion: 1,
  templateVersion: 1,
  templateId: 'gutters-fascia-maintenance',
  proposalDate: '',
  client: { name: '', property: '', city: '', phone: '', email: '', leadId: '', clientId: '' },
  company: {},
  content: {},
  services: [],
  stages: [],
  payments: [],
  branding: {},
  pricingMode: 'alternative',
  selectedServiceIds: [],
  total: null,
  wizardStep: 0,
  photos: { 'condition-1': { url: '/kept.jpg', filename: 'kept.jpg' } },
  captions: {},
} satisfies ReferenceProposal;
afterEach(() => {
  cleanup();
  request.mockReset();
});

describe('Reference gallery upload', () => {
  it('snapshots the file selection and fills empty slots in order without replacing occupied frames', async () => {
    let completeFirst: (value: { url: string }) => void = () => {};
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          completeFirst = resolve;
        }),
    );
    request.mockResolvedValueOnce({ url: '/second.jpg', width: 800, height: 400 });
    const change = vi.fn();
    render(<ReferencePhotos data={data} slots={slots} onChange={change} />);
    const selection = [
      new File(['one'], 'one.png', { type: 'image/png' }),
      new File(['two'], 'two.png', { type: 'image/png' }),
    ];
    fireEvent.change(screen.getByLabelText('Upload gallery for page 3'), {
      target: { files: selection },
    });
    selection.length = 0; // Clearing the picker must not change the in-flight queue.
    completeFirst({ url: '/first.jpg' });
    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    const saved = change.mock.calls[0][0];
    expect(saved['condition-1']).toEqual(data.photos['condition-1']);
    expect(saved['condition-2']).toMatchObject({ filename: 'one.png', url: '/first.jpg' });
    expect(saved['condition-3']).toMatchObject({ filename: 'two.png', url: '/second.jpg' });
    expect(request).toHaveBeenCalledTimes(2);
  });

  it('keeps successful uploads when a later file fails', async () => {
    request
      .mockResolvedValueOnce({ url: '/first.jpg' })
      .mockRejectedValueOnce(new Error('Bad second image'));
    const change = vi.fn();
    render(<ReferencePhotos data={data} slots={slots} onChange={change} />);
    fireEvent.change(screen.getByLabelText('Upload gallery for page 3'), {
      target: { files: [new File(['one'], 'one.png'), new File(['two'], 'two.png')] },
    });
    await waitFor(() => expect(change).toHaveBeenCalledTimes(1));
    expect(change.mock.calls[0][0]['condition-2'].url).toBe('/first.jpg');
    expect(change.mock.calls[0][0]['condition-3']).toBeUndefined();
    expect(screen.getByRole('alert')).toHaveTextContent('Bad second image');
  });
});
