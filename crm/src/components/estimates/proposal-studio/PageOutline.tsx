import { FileText, GripVertical, Image, Map, ShieldCheck, ListChecks, Wallet } from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type { StudioTransport } from './studio.types';
import { PageThumbnail } from './PageThumbnail';

const ICONS = {
  cover: FileText,
  scope: ListChecks,
  map: Map,
  gallery: Image,
  warranty: ShieldCheck,
  payments: Wallet,
  pricing: Wallet,
  inspection: ListChecks,
  appendix: FileText,
};
export function PageOutline({
  document,
  selectedId,
  onSelect,
  transport,
  thumbnailDocument,
}: {
  document: ProposalDocument;
  selectedId: string | null;
  onSelect: (id: string) => void;
  transport: StudioTransport;
  thumbnailDocument: ProposalDocument;
}) {
  const pages = document.pages.filter((page) => !page.hidden);
  return (
    <nav className="ps-outline" aria-label="Proposal pages">
      <div className="ps-outline-title">
        <span>Pages</span>
        <span>{pages.length}</span>
      </div>
      <ol>
        {pages.map((page, index) => {
          const Icon = ICONS[page.category];
          return (
            <li key={page.id}>
              <button
                type="button"
                className={page.id === selectedId ? 'ps-page-active' : ''}
                onClick={() => {
                  onSelect(page.id);
                }}
                aria-current={page.id === selectedId ? 'page' : undefined}
              >
                <PageThumbnail document={thumbnailDocument} pageId={page.id} transport={transport}>
                  <span className="ps-mini-brand" />
                  <Icon size={20} />
                  <i />
                  <i />
                  <i />
                </PageThumbnail>
                <span className="ps-page-label">
                  <strong>{String(index + 1).padStart(2, '0')}</strong>
                  <span>{page.title || page.category}</span>
                  {page.locked && <small>Locked</small>}
                </span>
                <GripVertical size={12} aria-hidden="true" />
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
