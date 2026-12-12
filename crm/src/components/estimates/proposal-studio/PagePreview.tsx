/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- The bounded preview scroll region needs keyboard focus to scroll its page. */
import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import { ChevronLeft, ChevronRight, FileText, Minus, Plus, Maximize2 } from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type { Selection, StudioTransport } from './studio.types';
import { errorMessage } from './editorValues';

interface Props {
  document: ProposalDocument;
  pageId: string | null;
  transport: StudioTransport;
  onPage: (id: string) => void;
  onSelect: (value: Selection) => void;
}
export function PagePreview({ document: proposal, pageId, transport, onPage, onSelect }: Props) {
  const { html, error, loading } = useRenderedPage(proposal, pageId, transport);
  const [zoom, setZoom] = useState(1);
  const container = useRef<HTMLDivElement>(null);
  const frame = useRef<HTMLIFrameElement>(null);
  const scale = usePreviewScale(container, pageId);
  const pages = proposal.pages.filter((page) => !page.hidden);
  const index = pages.findIndex((page) => page.id === pageId);
  const connectSelection = () => {
    connectPreviewSelection(frame.current?.contentDocument, pageId, onSelect);
  };
  return (
    <section className="ps-preview" aria-label="Document preview">
      <PreviewToolbar pages={pages} index={index} scale={scale} zoom={zoom} setZoom={setZoom} />
      <div
        className="ps-paper-scroll"
        ref={container}
        aria-busy={loading}
        tabIndex={0}
        role="region"
        aria-label="Scrollable proposal page"
      >
        {error && (
          <div className="ps-preview-error" role="alert">
            Preview needs attention: {error}
            <p>Your edits are preserved. Adjust the content and try again.</p>
          </div>
        )}
        {html ? (
          <div
            className="ps-paper"
            style={{ width: 816 * scale * zoom, height: 1056 * scale * zoom }}
          >
            <iframe
              ref={frame}
              title="Proposal page preview"
              sandbox="allow-same-origin"
              srcDoc={html}
              onLoad={connectSelection}
              style={{ width: 816, height: 1056, transform: `scale(${String(scale * zoom)})` }}
            />
          </div>
        ) : (
          <div className="ps-empty-paper">
            <span className="ps-kicker">YOUR NEXT GREAT PROJECT</span>
            <h3>
              A clear proposal
              <br />
              starts here.
            </h3>
            <p>
              Add the project details and scope.
              <br />
              Your pages will appear as you build.
            </p>
          </div>
        )}
      </div>
      <PreviewFooter pages={pages} index={index} loading={loading} onPage={onPage} />
    </section>
  );
}

function PreviewToolbar({
  pages,
  index,
  scale,
  zoom,
  setZoom,
}: {
  pages: ProposalDocument['pages'];
  index: number;
  scale: number;
  zoom: number;
  setZoom: React.Dispatch<React.SetStateAction<number>>;
}) {
  return (
    <>
      {' '}
      <div className="ps-preview-toolbar">
        <div className="ps-preview-title">
          <FileText size={14} />
          <strong>{pages[index]?.title || pages[index]?.category || 'Your proposal'}</strong>
        </div>
        <div className="ps-preview-controls">
          <button
            type="button"
            aria-label="Zoom out"
            disabled={zoom <= 0.5}
            onClick={() => {
              setZoom((value) => Math.max(0.5, value - 0.1));
            }}
          >
            <Minus size={15} />
          </button>
          <output aria-label="Preview zoom">{Math.round(scale * zoom * 100)}%</output>
          <button
            type="button"
            aria-label="Zoom in"
            disabled={zoom >= 2}
            onClick={() => {
              setZoom((value) => Math.min(2, value + 0.1));
            }}
          >
            <Plus size={15} />
          </button>
          <button
            type="button"
            aria-label="Fit page"
            onClick={() => {
              setZoom(1);
            }}
          >
            <Maximize2 size={15} />
          </button>
        </div>
      </div>
    </>
  );
}

function PreviewFooter({
  pages,
  index,
  loading,
  onPage,
}: {
  pages: ProposalDocument['pages'];
  index: number;
  loading: boolean;
  onPage: (id: string) => void;
}) {
  return (
    <>
      {' '}
      <div className="ps-preview-footer">
        <span>US Letter · 8.5 × 11 in</span>
        <div>
          <button
            type="button"
            aria-label="Previous page"
            disabled={index <= 0}
            onClick={() => {
              const previous = pages.at(index - 1);
              if (previous) onPage(previous.id);
            }}
          >
            <ChevronLeft size={16} />
          </button>
          <span>
            {index < 0 ? 'No pages yet' : `${String(index + 1)} / ${String(pages.length)}`}
          </span>
          <button
            type="button"
            aria-label="Next page"
            disabled={index < 0 || index >= pages.length - 1}
            onClick={() => {
              const next = pages.at(index + 1);
              if (next) onPage(next.id);
            }}
          >
            <ChevronRight size={16} />
          </button>
        </div>
        <span role="status">{loading ? 'Updating preview…' : 'Print preview'}</span>
      </div>
    </>
  );
}

function useRenderedPage(
  proposal: ProposalDocument,
  pageId: string | null,
  transport: StudioTransport,
) {
  const [html, setHtml] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!pageId) return;
    let alive = true;
    setLoading(true);
    const timer = setTimeout(() => {
      void transport
        .preview(proposal, pageId)
        .then((value) => {
          if (alive) {
            setHtml(value);
            setError('');
          }
        })
        .catch((cause: unknown) => {
          if (alive) setError(errorMessage(cause));
        })
        .finally(() => {
          if (alive) setLoading(false);
        });
    }, 350);
    return () => {
      alive = false;
      clearTimeout(timer);
    };
  }, [proposal, pageId, transport]);
  return { html, error, loading };
}

function connectPreviewSelection(
  content: Document | null | undefined,
  pageId: string | null,
  onSelect: (selection: Selection) => void,
) {
  if (!content) return;
  content.addEventListener('click', (event) => {
    const target = event.target;
    const ElementClass = content.defaultView?.Element;
    if (!ElementClass || !(target instanceof ElementClass)) return;
    const placement = target.closest<HTMLElement>('[data-placement-id]')?.dataset.placementId;
    const component = target.closest<HTMLElement>('[data-component-id]')?.dataset.componentId;
    if (placement) onSelect({ kind: 'image', id: placement });
    else if (component?.startsWith('service-'))
      onSelect({ kind: 'service', id: component.slice(8) });
    else if (pageId) onSelect({ kind: 'page', id: pageId });
  });
}

function usePreviewScale(container: RefObject<HTMLDivElement | null>, pageId: string | null) {
  const [scale, setScale] = useState(0.7);
  useEffect(() => {
    const element = container.current;
    if (element) {
      element.scrollTop = 0;
      element.scrollLeft = 0;
    }
  }, [pageId, container]);
  useEffect(() => {
    const element = container.current;
    if (!element) return;
    const observer = new ResizeObserver((entries) => {
      const entry = entries.at(0);
      if (entry)
        setScale(
          Math.min(
            1,
            Math.max(
              0.2,
              Math.min(
                (entry.contentRect.width - 56) / 816,
                (entry.contentRect.height - 32) / 1056,
              ),
            ),
          ),
        );
    });
    observer.observe(element);
    return () => {
      observer.disconnect();
    };
  }, [container]);

  return scale;
}
