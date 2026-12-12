import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderWithProviders } from '@/test/render';
import { ClientEditContactModal } from '../ClientEditContactModal';
import { backendClientToClient360, roofSpecsToBackendPayload } from '@/lib/clientAdapter';

describe('Unified ClientEditContactModal (Contact + Property & Roof Specs)', () => {
  const defaultInitialData = {
    name: 'Carol Davis',
    email: 'carol@example.com',
    phone: '(760) 550-1033',
    address: '303 Vista Way',
    city: 'Oceanside',
    zip: '92054',
    stories: '1-story',
    hoaCommunity: 'No',
    roofMaterial: 'Eagle Concrete Tile',
    roofAreaSqFt: 2400,
    roofAgeYears: 10,
    pitch: '4/12',
    deckingCondition: 'Original plywood',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('allows editing contact info and property/roof specs (Stories 1/2/3-story & HOA Yes/No) in one unified modal', async () => {
    const onSave = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    renderWithProviders(
      <ClientEditContactModal
        isOpen={true}
        onClose={onClose}
        clientName="Carol Davis"
        initialData={defaultInitialData}
        onSave={onSave}
      />
    );

    // Open Stories dropdown (currently showing '1-story')
    const storiesTrigger = screen.getByRole('button', { name: /1-story/i });
    await userEvent.click(storiesTrigger);

    // Verify 1-story, 2-story, 3-story, and Custom... are available
    expect(screen.getByRole('option', { name: '1-story' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '2-story' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '3-story' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Custom...' })).toBeInTheDocument();

    await userEvent.click(screen.getByRole('option', { name: '2-story' }));

    // Open HOA Community dropdown (currently showing 'No')
    const hoaTrigger = screen.getByRole('button', { name: /^No$/i });
    await userEvent.click(hoaTrigger);

    expect(screen.getByRole('option', { name: 'No' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'Yes' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('option', { name: 'Yes' }));

    // Change Roof Material in the same unified modal
    const materialTrigger = screen.getByRole('button', { name: /Eagle Concrete Tile/i });
    await userEvent.click(materialTrigger);
    await userEvent.click(screen.getByRole('option', { name: 'Standing Seam Metal' }));

    const saveBtn = screen.getByRole('button', { name: /Save to Client 360/i });
    await userEvent.click(saveBtn);

    await waitFor(() => {
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({
          name: 'Carol Davis',
          address: '303 Vista Way',
          city: 'Oceanside',
          zip: '92054',
          stories: '2-story',
          hoaCommunity: 'Yes',
          roofMaterial: 'Standing Seam Metal',
          roofAreaSqFt: 2400,
          roofAgeYears: 10,
        })
      );
    });
  });

  it('allows entering and updating a custom Stories value in the unified modal', async () => {
    const onSaveContact = vi.fn().mockResolvedValue(undefined);

    const { unmount } = renderWithProviders(
      <ClientEditContactModal
        isOpen={true}
        onClose={vi.fn()}
        clientName="Carol Davis"
        initialData={defaultInitialData}
        onSave={onSaveContact}
      />
    );

    await userEvent.click(screen.getByRole('button', { name: /1-story/i }));
    await userEvent.click(screen.getByRole('option', { name: 'Custom...' }));

    const customInput = screen.getByTestId('contact-stories-custom-input');
    await userEvent.type(customInput, 'Split-level');

    await userEvent.click(screen.getByRole('button', { name: /Save to Client 360/i }));

    await waitFor(() => {
      expect(onSaveContact).toHaveBeenCalledWith(
        expect.objectContaining({
          stories: 'Split-level',
          hoaCommunity: 'No',
        })
      );
    });

    unmount();

    // Reopen with pre-existing custom value 'Split-level'
    const onSaveUpdated = vi.fn().mockResolvedValue(undefined);
    renderWithProviders(
      <ClientEditContactModal
        isOpen={true}
        onClose={vi.fn()}
        clientName="Carol Davis"
        initialData={{
          ...defaultInitialData,
          stories: 'Split-level',
          hoaCommunity: 'Yes',
        }}
        onSave={onSaveUpdated}
      />
    );

    const contactCustomInput = screen.getByTestId('contact-stories-custom-input');
    expect(contactCustomInput).toHaveValue('Split-level');

    await userEvent.clear(contactCustomInput);
    await userEvent.type(contactCustomInput, '4-story');

    await userEvent.click(screen.getByRole('button', { name: /Save to Client 360/i }));

    await waitFor(() => {
      expect(onSaveUpdated).toHaveBeenCalledWith(
        expect.objectContaining({
          stories: '4-story',
          hoaCommunity: 'Yes',
        })
      );
    });
  });

  it('round-trips Stories and HOA Community consistently through clientAdapter', () => {
    const backendPayload = roofSpecsToBackendPayload({
      stories: 'Split-level',
      hoaCommunity: 'Yes',
    });
    expect(backendPayload).toEqual({
      stories: 1,
      property_type: 'Split-level',
      hoa: true,
    });

    const adapted = backendClientToClient360({
      id: 101,
      full_name: 'Carol Davis',
      created_at: '2026-01-01T00:00:00Z',
      stories: backendPayload.stories as number,
      property_type: backendPayload.property_type as string,
      hoa: backendPayload.hoa as boolean,
    });
    expect(adapted.roofSpecs.stories).toBe('Split-level');
    expect(adapted.roofSpecs.hoaCommunity).toBe('Yes');
  });
});
