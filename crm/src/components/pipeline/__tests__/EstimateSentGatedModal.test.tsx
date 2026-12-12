import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { EstimateSentGatedModal } from '../EstimateSentGatedModal';

const mockUploadContractPdf = vi.fn(async (_payload?: unknown) => ({
  ok: true,
  success: true,
  contract_id: 99,
  contract_number: 'RU-2026-00040',
  pdf_url: '/static/uploads/contracts/Contract_RU-2026-00040_uploaded.pdf',
  status: 'sent',
  message: 'Contract uploaded and attached.',
}));

vi.mock('@/api/contractApi', () => ({
  uploadContractPdf: (payload: unknown) => mockUploadContractPdf(payload),
}));

vi.mock('@/context/ToastContext', () => ({
  useToast: () => ({
    toast: {
      success: vi.fn(),
      error: vi.fn(),
      warning: vi.fn(),
    },
  }),
}));

describe('EstimateSentGatedModal — Contract Sent Upload Option', () => {
  beforeEach(() => {
    mockUploadContractPdf.mockClear();
  });

  it('shows Build in Contract Studio and Upload Existing Contract PDF when moving to contract_sent', async () => {
    const queryClient = new QueryClient();
    const onClose = vi.fn();
    const onUploaded = vi.fn();

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <EstimateSentGatedModal
            isOpen={true}
            onClose={onClose}
            onUploaded={onUploaded}
            deal={{
              id: 40,
              name: 'Christian Lavalle',
              phone: '(760) 212-5500',
              email: 'spitz760@gmail.com',
              address: '3636 8th St',
              city: 'San Marcos',
              service: 'Roof Replacement',
              value: 26870,
              targetStage: 'contract_sent',
            }}
          />
        </MemoryRouter>
      </QueryClientProvider>
    );

    expect(screen.getByText('Move to Contract Sent')).toBeDefined();
    expect(screen.getByText('Build in Contract Studio')).toBeDefined();
    expect(screen.getByText('Upload Existing Contract PDF')).toBeDefined();

    fireEvent.click(screen.getByTestId('gated-modal-upload-option'));

    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const pdfFile = new File(['%PDF-1.4 dummy'], 'external_contract.pdf', { type: 'application/pdf' });
    fireEvent.change(fileInput, { target: { files: [pdfFile] } });

    const submitBtn = screen.getByTestId('confirm-upload-gated-btn');
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(mockUploadContractPdf).toHaveBeenCalledTimes(1);
    });
    expect(onUploaded).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
