import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { ClientMediaSection } from '../ClientMediaSection';
import { ClientMediaItem } from '@/types/client360Types';

function makePhotos(count: number): ClientMediaItem[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `photo-${idx + 1}`,
    name: `Roof Photo ${idx + 1}.jpg`,
    url: `https://example.com/photo-${idx + 1}.jpg`,
    mediaType: 'photo' as const,
    fileType: 'image/jpeg',
    uploadedBy: 'Inspector',
    createdAt: '2026-10-15T10:00:00Z',
    fileSize: '1.2 MB',
  }));
}

describe('ClientMediaSection at-a-glance 8-photo limit & +N chip', () => {
  it('displays at most 8 photos without a +N chip when 8 or fewer photos exist', () => {
    render(
      <ClientMediaSection
        clientId="client-1"
        clientName="Jane Homeowner"
        media={makePhotos(6)}
        onUploadMedia={vi.fn()}
        onDeleteMedia={vi.fn()}
      />
    );

    expect(screen.getAllByTestId('client-media-card')).toHaveLength(6);
    expect(screen.queryByTestId('media-remaining-chip')).toBeNull();
  });

  it('displays a maximum of 8 photos at a glance and shows "+20" when 28 photos exist, updating dynamically on add/remove and opening the full gallery on click', () => {
    function StatefulHarness() {
      const [items, setItems] = useState<ClientMediaItem[]>(() => makePhotos(28));
      return (
        <div>
          <button
            type="button"
            data-testid="simulate-add-photo"
            onClick={() =>
              setItems((prev) => [
                ...prev,
                {
                  id: `photo-${prev.length + 1}`,
                  name: `Roof Photo ${prev.length + 1}.jpg`,
                  url: `https://example.com/photo-${prev.length + 1}.jpg`,
                  mediaType: 'photo',
                  fileType: 'image/jpeg',
                  fileSize: '1.2 MB',
                  uploadedBy: 'Inspector',
                  createdAt: '2026-10-15T10:00:00Z',
                },
              ])
            }
          >
            Add
          </button>
          <button
            type="button"
            data-testid="simulate-remove-photo"
            onClick={() => setItems((prev) => prev.slice(0, -1))}
          >
            Remove
          </button>
          <ClientMediaSection
            clientId="client-1"
            clientName="Jane Homeowner"
            media={items}
            onUploadMedia={vi.fn()}
            onDeleteMedia={vi.fn()}
          />
        </div>
      );
    }

    render(<StatefulHarness />);

    // 1. With 28 photos total, 8 are shown at a glance and the chip shows "+20"
    expect(screen.getAllByTestId('client-media-card')).toHaveLength(8);
    const chip = screen.getByTestId('media-remaining-chip');
    expect(chip.textContent).toBe('+20');

    // 2. Add a photo (29 total) -> still 8 shown at a glance, chip updates to "+21"
    fireEvent.click(screen.getByTestId('simulate-add-photo'));
    expect(screen.getAllByTestId('client-media-card')).toHaveLength(8);
    expect(screen.getByTestId('media-remaining-chip').textContent).toBe('+21');

    // 3. Remove two photos (27 total) -> still 8 shown at a glance, chip updates to "+19"
    fireEvent.click(screen.getByTestId('simulate-remove-photo'));
    fireEvent.click(screen.getByTestId('simulate-remove-photo'));
    expect(screen.getAllByTestId('client-media-card')).toHaveLength(8);
    expect(screen.getByTestId('media-remaining-chip').textContent).toBe('+19');

    // 4. Add one back (28 total -> "+20") and click the chip -> opens the full gallery (all 28 photos rendered)
    fireEvent.click(screen.getByTestId('simulate-add-photo'));
    expect(screen.getByTestId('media-remaining-chip').textContent).toBe('+20');
    fireEvent.click(screen.getByTestId('media-remaining-chip'));

    expect(screen.getAllByTestId('client-media-card')).toHaveLength(28);
    expect(screen.queryByTestId('media-remaining-chip')).toBeNull();
  });
});
