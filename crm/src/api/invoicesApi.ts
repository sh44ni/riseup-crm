// Rise Up CRM — Client Invoices & Payments API
// Handles invoice creation, PDF generation, email sending, and payment tracking

import { httpClient } from '@/shared/api/client';
import { InvoiceLineItem, InvoicePaymentRecord, ClientInvoice } from '@/types/client360Types';

export interface CreateInvoicePayload {
  clientId?: number;
  jobId?: number | null;
  estimateId?: number | null;
  invoiceNumber?: string;
  milestoneName?: string;
  amount?: number;
  dueDate?: string;
  paymentTerms?: string;
  lineItems?: InvoiceLineItem[];
  notes?: string;
  status?: string;
  taxRate?: number;
  discountType?: 'flat' | 'percent';
  discountValue?: number;
  depositAmount?: number;
  acceptedMethods?: { type: string; name?: string; fields: { label: string; value: string }[] }[];
  paymentInstructions?: string;
}

export interface RecordPaymentPayload {
  amount: number;
  paymentMethod: string;
  transactionId?: string;
  notes?: string;
  paymentDate?: string;
}

export interface SendInvoicePayload {
  customerEmail?: string;
  customerName?: string;
  customMessage?: string;
}

export interface BackendInvoiceRecord extends ClientInvoice {
  invoice_number: string;
  client_id?: number;
  job_id?: number | null;
  estimate_id?: number | null;
  milestone_name?: string;
  due_date?: string;
  payment_terms?: string;
  pdf_url?: string;
  sent_at?: string;
  sent_to_email?: string;
  created_at?: string;
  line_items?: InvoiceLineItem[];
  [key: string]: unknown;
}

interface InvoiceDetailResponse {
  ok: boolean;
  invoice: BackendInvoiceRecord;
}

export interface RenderPdfResponse {
  ok: boolean;
  pdfUrl: string;
  url: string;
  filename: string;
}

export interface SendInvoiceResponse {
  ok: boolean;
  message: string;
  emailResult?: Record<string, unknown>;
  pdfUrl?: string;
}

export async function createClientInvoice(
  clientId: string | number,
  payload: CreateInvoicePayload
): Promise<{ ok: boolean; invoice: BackendInvoiceRecord }> {
  return httpClient.post<{ ok: boolean; invoice: BackendInvoiceRecord }>(
    `/api/admin/clients/${clientId}/invoices`,
    payload
  );
}

async function getClientInvoices(
  clientId: string | number
): Promise<{ ok: boolean; invoices: BackendInvoiceRecord[] }> {
  return httpClient.get<{ ok: boolean; invoices: BackendInvoiceRecord[] }>(
    `/api/admin/clients/${clientId}/invoices`
  );
}

async function getInvoice(
  invoiceId: string | number
): Promise<InvoiceDetailResponse> {
  return httpClient.get<InvoiceDetailResponse>(
    `/api/admin/invoices/${invoiceId}`
  );
}

export async function renderInvoicePdf(
  invoiceId: string | number
): Promise<RenderPdfResponse> {
  return httpClient.get<RenderPdfResponse>(
    `/api/admin/invoices/${invoiceId}/render-pdf`
  );
}

export async function sendInvoiceEmail(
  invoiceId: string | number,
  payload?: SendInvoicePayload
): Promise<SendInvoiceResponse> {
  return httpClient.post<SendInvoiceResponse>(
    `/api/admin/invoices/${invoiceId}/send`,
    payload || {}
  );
}

export async function recordInvoicePayment(
  invoiceId: string | number,
  payload: RecordPaymentPayload
): Promise<{ ok: boolean; message: string; invoice: BackendInvoiceRecord; payment: InvoicePaymentRecord }> {
  return httpClient.post<{ ok: boolean; message: string; invoice: BackendInvoiceRecord; payment: InvoicePaymentRecord }>(
    `/api/admin/invoices/${invoiceId}/payments`,
    payload
  );
}

async function deleteInvoice(
  invoiceId: string | number
): Promise<{ ok: boolean; message: string }> {
  return httpClient.delete<{ ok: boolean; message: string }>(
    `/api/admin/invoices/${invoiceId}`
  );
}
