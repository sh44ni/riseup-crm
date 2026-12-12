import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi, beforeEach } from 'vitest';
import { ReferenceEstimateStudio } from './ReferenceEstimateStudio';
import { mergeReferenceDraft } from './mergeReferenceDraft';
import type { ReferenceDefaults, ReferenceProposal } from './referenceTypes';

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock('@/lib/api', () => ({ api: { request }, API_ORIGIN: '' }));
vi.mock('@/lib/sidebarPrefStore', () => ({ useSidebarPin: () => ({ isPinned: false }) }));

const proposal: ReferenceProposal = {
  schemaVersion: 1,
  templateVersion: 1,
  templateId: 'solar-tile-repair-maintenance',
  proposalDate: '2026-11-24',
  client: {
    name: 'Original',
    property: '',
    city: '',
    phone: '',
    email: '',
    leadId: '',
    clientId: '',
  },
  company: {},
  content: {},
  services: [],
  stages: [],
  payments: [],
  photos: {},
  captions: {},
  branding: {},
  pricingMode: 'components',
  selectedServiceIds: [],
  total: null,
  wizardStep: 0,
};
const defaults: ReferenceDefaults = {
  template: {
    id: proposal.templateId,
    templateKey: 'solar_tile_repair_maintenance',
    label: 'Solar & tile',
    status: 'soon',
    description: '',
    version: 1,
    schemaVersion: 1,
    pageCount: 5,
    steps: [],
    pages: Array.from({ length: 5 }, (_, i) => ({
      number: i + 1,
      role: 'test',
      widthPt: 612,
      heightPt: 792,
    })),
  },
  proposalData: proposal,
  photoSlots: [],
};

beforeEach(() => {
  window.history.replaceState(null, '', '/');
  request.mockReset();
  request.mockImplementation(async (path: string) =>
    path.includes('/preview') ? '<p>Rendered preview</p>' : { estimate: { id: 42, version: 1 } },
  );
});

describe('Reference estimate draft studio', () => {
  it('uses Next and Back navigation and saves the current step for reopening', async () => {
    render(<ReferenceEstimateStudio defaults={defaults} onBack={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Wizard owner' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Next Step' }));
    await waitFor(() =>
      expect(screen.getByRole('combobox', { name: 'Wizard step' })).toHaveValue('1'),
    );
    expect(window.location.search).toContain('step=1');
    fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Wizard owner');
    expect(screen.getByRole('combobox', { name: 'Wizard step' })).toHaveValue('0');
  });

  it('restores the saved step and waits for a successful save before closing', async () => {
    const back = vi.fn();
    render(
      <ReferenceEstimateStudio
        defaults={defaults}
        initial={{
          id: 42,
          version: 1,
          status: 'draft',
          template_key: defaults.template.templateKey,
          proposal_data: { ...proposal, wizardStep: 6 },
        }}
        onBack={back}
      />,
    );
    expect(screen.getByRole('combobox', { name: 'Wizard step' })).toHaveValue('6');
    fireEvent.click(screen.getByRole('button', { name: 'Save & Close' }));
    await waitFor(() => expect(back).toHaveBeenCalledTimes(1));
  });
  it('preserves entered values and older uploads when a draft gains an additional frame', () => {
    const layout: ReferenceProposal = {
      ...proposal,
      services: [
        {
          id: 'repair',
          title: 'Default scope',
          price: null,
          photoSlot: 'roof',
          productSlot: 'tiles',
          secondaryProductSlot: 'plywood',
          secondaryAllowance: 'Plywood allowance',
        },
      ],
      photos: { tiles: null, plywood: null },
    };
    const saved: ReferenceProposal = {
      ...proposal,
      services: [
        {
          id: 'repair',
          title: 'Entered scope',
          price: '1234.56',
          photoSlot: 'roof',
          productSlot: 'tiles',
        },
      ],
      photos: { 'product-solar': { url: '/older-upload.jpg', filename: 'older.jpg' } },
    };
    const merged = mergeReferenceDraft(layout, saved);
    expect(merged.services[0]).toMatchObject({
      title: 'Entered scope',
      price: '1234.56',
      secondaryProductSlot: 'plywood',
      secondaryAllowance: 'Plywood allowance',
    });
    expect(merged.photos.plywood).toBeNull();
    expect(merged.photos['product-solar']?.url).toBe('/older-upload.jpg');
    expect(saved.photos).not.toHaveProperty('plywood');
  });
  it('saves the latest field edits and lets the user inspect the fifth page', async () => {
    render(<ReferenceEstimateStudio defaults={defaults} onBack={vi.fn()} />);
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'New homeowner' },
    });
    fireEvent.change(screen.getByRole('combobox', { name: 'Preview page' }), {
      target: { value: '5' },
    });
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        expect.stringContaining('preview?page=5'),
        expect.objectContaining({ body: expect.stringContaining('New homeowner') }),
      ),
    );
    fireEvent.change(screen.getByRole('combobox', { name: 'Wizard step' }), {
      target: { value: '6' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Save draft' }));
    await waitFor(() =>
      expect(request).toHaveBeenCalledWith(
        '/admin/estimate-template-drafts',
        expect.objectContaining({ method: 'POST', body: expect.stringContaining('New homeowner') }),
      ),
    );
    expect(
      screen.getByText(/Download and sending become available after verification/),
    ).toBeVisible();
    expect(screen.queryByRole('button', { name: /send estimate/i })).not.toBeInTheDocument();
  });

  it('keeps unsaved edits and reports a revision conflict instead of leaving the editor', async () => {
    request.mockImplementation(async (path: string) => {
      if (path.includes('/preview')) return '<p>Preview</p>';
      throw new Error('This draft changed. Reload before saving again.');
    });
    const back = vi.fn();
    render(
      <ReferenceEstimateStudio
        defaults={defaults}
        initial={{
          id: 42,
          version: 3,
          status: 'draft',
          template_key: defaults.template.templateKey,
          proposal_data: proposal,
        }}
        onBack={back}
      />,
    );
    fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), {
      target: { value: 'Unsaved owner' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Back to Estimates' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('This draft changed'));
    expect(back).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('Unsaved owner');
  });
});
