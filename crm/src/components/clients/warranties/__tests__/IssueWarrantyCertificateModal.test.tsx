import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { IssueWarrantyCertificateModal } from '../IssueWarrantyCertificateModal';
import { ModulePermissionRow } from '@/components/rbac/matrix/ModulePermissionRow';
import { MODULE_DEFINITIONS } from '@/components/rbac/types';
import { Client360Record } from '@/types/client360Types';
import * as warrantiesApi from '@/api/warrantiesApi';

vi.mock('@/api/warrantiesApi', () => ({
  issueClientWarranty: vi.fn(),
  renderWarrantyPdf: vi.fn(),
  sendWarrantyCertificate: vi.fn(),
  getMyWarrantySignature: vi.fn(),
  updateMyWarrantySignature: vi.fn(),
}));

const mockClient: Client360Record = {
  id: '42',
  name: 'Elena Vance',
  phone: '(760) 555-0199',
  email: 'elena@example.com',
  address: '123 Ocean View Dr',
  city: 'Carlsbad',
  zip: '92008',
  status: 'completed',
  statusLabel: 'Lifetime Client • 50-Year Warranty',
  assignedRep: {
    name: 'Staff',
    role: 'Owner',
    badge: 'Certified',
  },
  originSource: 'Website Inbound',
  roofSpecs: {
    address: '123 Ocean View Dr',
    cityZip: 'Carlsbad 92008',
    roofMaterial: 'Clay Tile',
    roofAreaSqFt: 2800,
    roofSquares: 28,
    stories: '2-story',
    roofAgeYears: 18,
    hoaCommunity: 'Yes',
    originRepName: 'Marc Sarellano',
  },
  billingSummary: {
    totalBilled: 28500,
    collectedCash: 28500,
    pendingDeposit: 0,
    invoicesOnFileCount: 1,
    paymentHealthStatus: 'current_and_paid',
    paymentHealthMessage: 'Paid in full',
    invoices: [],
  },
  warrantySummary: {
    warrantiesCount: 0,
    hasCertificate: false,
    statusText: 'No warranty certificate issued yet',
    certificates: [],
  },
  tasks: [],
  timeline: [],
  quotes: [],
};

describe('IssueWarrantyCertificateModal & Warranty RBAC', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.spyOn(window, 'open').mockImplementation(() => null);
    vi.mocked(warrantiesApi.getMyWarrantySignature).mockResolvedValue({
      signerName: 'Marc Sarellano',
      signatureType: 'typed',
      signatureData: null,
    });
  });

  it('renders 3 warranty options, replaces generic Staff rep name with Marc Sarellano, and supports drawn/typed signature pad', async () => {
    render(
      <IssueWarrantyCertificateModal
        isOpen={true}
        onClose={vi.fn()}
        client={mockClient}
        onWarrantyIssued={vi.fn()}
      />
    );

    expect(screen.getByText('Combined 30-Year + 10-Year')).toBeTruthy();
    expect(screen.getByText('30-Year Material Only')).toBeTruthy();
    expect(screen.getByText('10-Year Workmanship Only')).toBeTruthy();

    // Generic 'Staff' rep name is cleaned to 'Marc Sarellano'
    expect((screen.getByLabelText(/Authorized Representative/i) as HTMLInputElement).value).toBe(
      'Marc Sarellano'
    );

    // Dedicated Warranty Signature Pad is rendered
    expect(screen.getByText(/Warranty Representative Signature/i)).toBeTruthy();
    expect(screen.getByRole('button', { name: /Draw Signature/i })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Type Script/i })).toBeTruthy();

    const preview = screen.getByTestId('branded-warranty-preview');
    expect(preview.textContent).toContain('30-YEAR MATERIAL WARRANTY');
    expect(preview.textContent).toContain('10-YEAR WORKMANSHIP WARRANTY');
    expect(preview.textContent).toContain('WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT');
    expect(preview.textContent).toContain('CSLB #1096492');
  });

  it('loads drawn PNG signature from getMyWarrantySignature and submits signatureType and signatureData', async () => {
    const fakePng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
    vi.mocked(warrantiesApi.getMyWarrantySignature).mockResolvedValue({
      signerName: 'Marc Sarellano',
      signatureType: 'drawn',
      signatureData: fakePng,
    });
    const mockIssue = vi.mocked(warrantiesApi.issueClientWarranty).mockResolvedValue({
      ok: true,
      warranty: { id: 99, warranty_number: 'WAR-2026-0001' },
      pdfUrl: '/static/uploads/warranties/Warranty_WAR-2026-0001.pdf',
      smsStatus: 'queued_pending_provider',
    });
    const onIssued = vi.fn();

    render(
      <IssueWarrantyCertificateModal
        isOpen={true}
        onClose={vi.fn()}
        client={mockClient}
        onWarrantyIssued={onIssued}
      />
    );

    await waitFor(() => {
      expect(screen.getByAltText('Representative Signature')).toBeTruthy();
    });

    const sendBtn = screen.getByRole('button', { name: /Send via SMS & Email/i });
    fireEvent.click(sendBtn);

    await waitFor(() => {
      expect(mockIssue).toHaveBeenCalledWith(
        '42',
        expect.objectContaining({
          templateKey: 'combined_30_10',
          customerName: 'Elena Vance',
          customerEmail: 'elena@example.com',
          representativeName: 'Marc Sarellano',
          signatureType: 'drawn',
          signatureData: fakePng,
          sendNow: true,
        })
      );
      expect(onIssued).toHaveBeenCalled();
    });
  });

  it('renders Can Issue Warranties radio button on the warranties module row in Role Permissions Studio', () => {
    const warrantyMod = MODULE_DEFINITIONS.find((m) => m.id === 'warranties')!;
    const onManageChange = vi.fn();

    render(
      <ModulePermissionRow
        module={warrantyMod}
        modConfig={{ view: 'all', manage: true }}
        onViewChange={vi.fn()}
        onManageChange={onManageChange}
      />
    );

    expect(screen.getByText('Can Issue Warranties (Org-Wide)')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Can Issue Warranties' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'View Only' })).toBeTruthy();
  });
});
