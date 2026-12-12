// Rise Up CRM — Client Warranty Certificates API
// Handles branded warranty issuance, Playwright PDF rendering, representative signature, and SMS/Email delivery

import { httpClient } from '@/shared/api/client';
import { WarrantyTemplateKey } from '@/types/client360Types';

export type WarrantySignatureMode = 'typed' | 'drawn';

export interface WarrantySignatureProfile {
  signerName: string;
  signatureType: WarrantySignatureMode;
  signatureData: string | null;
}

export interface IssueClientWarrantyPayload {
  templateKey?: WarrantyTemplateKey;
  warrantyType?: string;
  yearsDuration?: number;
  startDate?: string;
  projectTitle?: string;
  materialSubtitle?: string;
  representativeName?: string;
  representativeEmail?: string;
  signatureType?: WarrantySignatureMode;
  signatureData?: string | null;
  coverageDetails?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  propertyAddress?: string;
  sendNow?: boolean;
  customMessage?: string;
}

export interface SendWarrantyPayload {
  customerEmail?: string;
  customerPhone?: string;
  customerName?: string;
  customMessage?: string;
}

export interface IssueClientWarrantyResponse {
  ok: boolean;
  warranty: Record<string, unknown>;
  pdfUrl?: string | null;
  emailResult?: Record<string, unknown> | null;
  smsStatus?: string | null;
}

export interface RenderWarrantyPdfResponse {
  ok: boolean;
  pdfUrl: string;
  url: string;
  filename: string;
}

export interface SendWarrantyResponse {
  ok: boolean;
  message: string;
  emailResult?: Record<string, unknown>;
  smsStatus?: string;
  pdfUrl?: string | null;
}

export async function getMyWarrantySignature(): Promise<WarrantySignatureProfile> {
  return httpClient.get<WarrantySignatureProfile>('/api/admin/me/warranty-signature');
}

export async function updateMyWarrantySignature(
  payload: WarrantySignatureProfile
): Promise<WarrantySignatureProfile & { ok: boolean }> {
  return httpClient.put<WarrantySignatureProfile & { ok: boolean }>(
    '/api/admin/me/warranty-signature',
    payload
  );
}

export async function issueClientWarranty(
  clientId: string | number,
  payload: IssueClientWarrantyPayload
): Promise<IssueClientWarrantyResponse> {
  return httpClient.post<IssueClientWarrantyResponse>(
    `/api/admin/clients/${clientId}/warranties`,
    payload
  );
}

export async function renderWarrantyPdf(
  warrantyId: string | number
): Promise<RenderWarrantyPdfResponse> {
  return httpClient.get<RenderWarrantyPdfResponse>(
    `/api/admin/warranties/${warrantyId}/render-pdf`
  );
}

export async function sendWarrantyCertificate(
  warrantyId: string | number,
  payload?: SendWarrantyPayload
): Promise<SendWarrantyResponse> {
  return httpClient.post<SendWarrantyResponse>(
    `/api/admin/warranties/${warrantyId}/send`,
    payload || {}
  );
}
