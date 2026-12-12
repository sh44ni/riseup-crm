import { httpClient } from '../../../shared/api/client';

export interface EstimatePublication {
  publicationId: string;
  revision: number;
  url: string;
}
export interface EstimateEmail {
  requestId: string;
  publicationId: string;
  recipient: string;
  subject: string;
  message: string;
}
export interface EstimateDelivery {
  id: string;
  status: 'pending' | 'sent' | 'failed' | 'unknown';
  errorCode: string | null;
}
export interface SavedEstimateEmail {
  revision: number;
  request: EstimateEmail;
}
const path = (id: string) => `/admin/proposal-studio/${encodeURIComponent(id)}`;
const json = (value: unknown) => ({ method: 'POST' as const, body: JSON.stringify(value) });
export const estimateSharing = {
  publish: (id: string, revision: number, channel: 'link' | 'email') =>
    httpClient.request<EstimatePublication>(`${path(id)}/publish`, {
      ...json({ expectedRevision: revision, channel }),
      timeoutMs: 90_000,
    }),
  send: (id: string, request: EstimateEmail) =>
    httpClient.request<EstimateDelivery>(`${path(id)}/send`, {
      ...json(request),
      timeoutMs: 45_000,
    }),
  receipt: (id: string, deliveryId: string) =>
    httpClient.request<EstimateDelivery>(
      `${path(id)}/deliveries/${encodeURIComponent(deliveryId)}`,
    ),
};

const key = (id: string) => `proposal-email:${id}`;
export function savedEstimateEmail(id: string): SavedEstimateEmail | null {
  try {
    const raw: unknown = JSON.parse(sessionStorage.getItem(key(id)) || 'null');
    if (!raw || typeof raw !== 'object') return null;
    const value = raw as Partial<SavedEstimateEmail>;
    return typeof value.revision === 'number' &&
      typeof value.request?.requestId === 'string' &&
      typeof value.request.publicationId === 'string' &&
      typeof value.request.recipient === 'string' &&
      typeof value.request.subject === 'string' &&
      typeof value.request.message === 'string'
      ? (value as SavedEstimateEmail)
      : null;
  } catch {
    return null;
  }
}
export function persistEstimateEmail(id: string, value: SavedEstimateEmail | null) {
  if (value) sessionStorage.setItem(key(id), JSON.stringify(value));
  else sessionStorage.removeItem(key(id));
}
