import { vi } from 'vitest';
import fixture from '../../../../../qa/proposal-studio-intake.json';
import type { ProposalDocument } from '../document.types';
import type { StudioSnapshot, StudioTransport } from '../studio.types';

export function snapshot(): StudioSnapshot {
  return {
    document: structuredClone(fixture) as ProposalDocument,
    evaluation: { totalCents: 170000, offers: [], paymentAmountsCents: {}, errors: [] },
  };
}
export function transport(): StudioTransport {
  const missing = () => Promise.reject(new Error('Unexpected test transport call'));
  return {
    catalog: vi.fn().mockResolvedValue([]),
    appendCatalog: vi.fn(missing),
    load: vi.fn(missing),
    save: vi.fn(missing),
    preview: vi.fn(missing),
    thumbnail: vi.fn(missing),
    revisions: vi.fn(missing),
    restore: vi.fn(missing),
    runAi: vi.fn(missing),
    pollAi: vi.fn(missing),
    cancelAi: vi.fn(missing),
    upload: vi.fn(missing),
    command: vi.fn(missing),
    image: vi.fn(missing),
    layouts: vi.fn(missing),
    exportPdf: vi.fn(missing),
  };
}
