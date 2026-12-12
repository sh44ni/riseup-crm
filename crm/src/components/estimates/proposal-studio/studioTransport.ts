import { httpClient } from '../../../shared/api/client';
import type {
  AiReceipt,
  LayoutChoice,
  Revision,
  StudioSnapshot,
  StudioTransport,
} from './studio.types';

interface RawLayout {
  id: string;
  version: number;
  category: string;
  description: string;
  min_services: number;
  max_services: number;
  min_photos: number;
  max_photos: number;
  min_offers: number;
  max_offers: number;
  min_warranties: number;
  max_warranties: number;
  min_payments: number;
  max_payments: number;
  max_findings: number;
}
const json = (body: unknown): RequestInit => ({ method: 'POST', body: JSON.stringify(body) });
export function createStudioTransport(base = '/admin/proposal-studio'): StudioTransport {
  const path = (id: string) => `${base}/${encodeURIComponent(id)}`;
  return {
    ...createBriefTransport(path),
    navigate: createGuidedNavigation(path),
    catalog: (kind, includeDrafts = false) =>
      httpClient.request(`${base}/catalog/${kind}?includeDrafts=${String(includeDrafts)}`),
    appendCatalog: (entry, expectedVersion) =>
      httpClient.request(`${base}/catalog`, json({ entry, expectedVersion })),
    load: (id) => httpClient.request<StudioSnapshot>(path(id)),
    save: (document) =>
      httpClient.request<StudioSnapshot>(path(document.id), {
        method: 'PUT',
        body: JSON.stringify({ document, expectedRevision: document.revision }),
        timeoutMs: 90_000,
      }),
    preview: (document, pageId) =>
      httpClient.request<string>(`${path(document.id)}/preview`, json({ document, pageId })),
    revisions: (id) => httpClient.request<Revision[]>(`${path(id)}/revisions`),
    restore: (id, revision, expectedRevision) =>
      httpClient.request<StudioSnapshot>(`${path(id)}/restore`, {
        ...json({ revision, expectedRevision }),
        timeoutMs: 90_000,
      }),
    thumbnail: (document, pageId) =>
      httpClient.getBlob(`${path(document.id)}/thumbnail`, {
        ...json({ document, pageId }),
        timeoutMs: 60_000,
      }),
    runAi: (id, request) =>
      httpClient.request<AiReceipt>(`${path(id)}/ai`, { ...json(request), timeoutMs: 200_000 }),
    pollAi: (id, turnId) =>
      httpClient.request<AiReceipt>(`${path(id)}/ai/${encodeURIComponent(turnId)}`),
    cancelAi: async (id, turnId) => {
      await httpClient.request(`${path(id)}/ai/${encodeURIComponent(turnId)}/cancel`, json({}));
    },
    upload: (document, request) => {
      if (request.file.size > 15 * 1024 * 1024)
        return Promise.reject(new Error('Choose an image smaller than 15 MB.'));
      const body = new FormData();
      body.set('file', request.file);
      body.set('purpose', request.purpose);
      body.set('origin', request.origin);
      body.set('token', request.requestId);
      body.set('expectedRevision', String(document.revision));
      if (request.replacePlacementId) body.set('replacePlacementId', request.replacePlacementId);
      return httpClient.request<StudioSnapshot>(`${path(document.id)}/media`, {
        method: 'POST',
        body,
        timeoutMs: 60_000,
      });
    },
    image: (id, assetId) => httpClient.getBlob(`${path(id)}/images/${encodeURIComponent(assetId)}`),
    command: (document, command) =>
      httpClient.request<StudioSnapshot>(`${path(document.id)}/commands`, {
        ...json({ command, expectedRevision: document.revision }),
        timeoutMs: 90_000,
      }),
    layouts: async () =>
      (await httpClient.request<RawLayout[]>(`${base}/layouts`)).map((layout): LayoutChoice => ({
        ...layout,
        label: layout.description,
        minServices: layout.min_services,
        maxServices: layout.max_services,
        minPhotos: layout.min_photos,
        maxPhotos: layout.max_photos,
        minOffers: layout.min_offers,
        maxOffers: layout.max_offers,
        minWarranties: layout.min_warranties,
        maxWarranties: layout.max_warranties,
        minPayments: layout.min_payments,
        maxPayments: layout.max_payments,
        maxFindings: layout.max_findings,
      })),
    exportPdf: (id, revision) =>
      httpClient.getBlob(`${path(id)}/pdf?revision=${String(revision)}`, { timeoutMs: 90_000 }),
  };
}

function createBriefTransport(path: (id: string) => string) {
  return {
    saveBrief: (document: StudioSnapshot['document'], brief: string, expectedVersion: number) =>
      httpClient.request<StudioSnapshot>(`${path(document.id)}/brief`, {
        method: 'PUT',
        body: JSON.stringify({ brief, expectedVersion, expectedRevision: document.revision }),
      }),
    attachReference: (
      document: StudioSnapshot['document'],
      file: File,
      token: string,
      version: number,
    ) => {
      const body = new FormData();
      body.set('file', file);
      body.set('token', token);
      body.set('expectedVersion', String(version));
      body.set('expectedRevision', String(document.revision));
      return httpClient.request<StudioSnapshot>(`${path(document.id)}/brief/references`, {
        method: 'POST',
        body,
        timeoutMs: 60_000,
      });
    },
    removeReference: (document: StudioSnapshot['document'], id: string, expectedVersion: number) =>
      httpClient.request<StudioSnapshot>(
        `${path(document.id)}/brief/references/${encodeURIComponent(id)}/remove`,
        json({ expectedVersion, expectedRevision: document.revision }),
      ),
  };
}

function createGuidedNavigation(
  path: (id: string) => string,
): NonNullable<StudioTransport['navigate']> {
  return (document, pageId, expectedVersion) =>
    httpClient.request(
      `${path(document.id)}/guidance`,
      json({ pageId, expectedVersion, expectedRevision: document.revision }),
    );
}
