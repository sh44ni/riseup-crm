import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MarkLeadLostModal } from '../MarkLeadLostModal';

const mockLead = {
  id: 'lead-101',
  name: 'Alex Homeowner',
  city: 'Carlsbad',
  value: 16400,
} as any;

describe('MarkLeadLostModal', () => {
  it('does not auto-select any loss reason and disables submit until a reason or meaningful note is entered', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(<MarkLeadLostModal lead={mockLead} onClose={onClose} onConfirm={onConfirm} />);

    // Step 1 -> Step 2
    fireEvent.click(screen.getByRole('button', { name: /Yes, Continue/i }));

    const submitBtn = screen.getByRole('button', { name: /Confirm Mark as Lost/i });
    expect(submitBtn).toBeDisabled();

    // Short note (< 3 chars) is not enough
    const noteInput = screen.getByPlaceholderText(/Homeowner selected competitor/i);
    fireEvent.change(noteInput, { target: { value: 'ab' } });
    expect(submitBtn).toBeDisabled();

    // Meaningful note (>= 3 chars) enables submit even without selecting a preset reason
    fireEvent.change(noteInput, { target: { value: 'Homeowner decided to wait until spring' } });
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith(
        'Homeowner decided to wait until spring',
        'Homeowner decided to wait until spring'
      );
    });
  });

  it('enables submit when an explicit loss reason is selected', async () => {
    const onConfirm = vi.fn().mockResolvedValue(undefined);
    const onClose = vi.fn();

    render(<MarkLeadLostModal lead={mockLead} onClose={onClose} onConfirm={onConfirm} />);
    fireEvent.click(screen.getByRole('button', { name: /Yes, Continue/i }));

    const submitBtn = screen.getByRole('button', { name: /Confirm Mark as Lost/i });
    expect(submitBtn).toBeDisabled();

    // Explicitly click "Project Postponed"
    fireEvent.click(screen.getByRole('button', { name: /Project Postponed/i }));
    expect(submitBtn).not.toBeDisabled();

    fireEvent.click(submitBtn);
    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith('postponed', undefined);
    });
  });
});
