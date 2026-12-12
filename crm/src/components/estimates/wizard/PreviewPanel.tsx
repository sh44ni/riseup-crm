import React, { useEffect, useRef, useState, useCallback } from 'react';
import { TwoOptionsEstimate } from '@/types/estimateContractTypes';
import { api } from '@/lib/api';
import { EstimatePreviewFrame } from './EstimatePreviewFrame';

interface PreviewPanelProps {
  estimateId: string | null;
  data: TwoOptionsEstimate;
  currentStep: number;
  previewPage: number;
  lastSaved: Date | null;
  initError?: string | null;
}

// Estimate Page dimensions at 96 DPI: 8.5in x 11in ≈ 816px x 1056px
const PAGE_WIDTH_PX = 816;
const PAGE_HEIGHT_PX = 1056;

export function PreviewPanel({
  estimateId,
  data,
  currentStep,
  previewPage,
  lastSaved,
  initError,
}: PreviewPanelProps) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [previewHtml, setPreviewHtml] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);

  const [pageOverride, setPageOverride] = useState<{ step: number; page: number } | null>(null);
  const selectedPage = pageOverride?.step === currentStep ? pageOverride.page : previewPage;
  const [renderedPage, setRenderedPage] = useState<number | null>(null);
  const previewRequest = useRef(0);

  // Immediate live sync of photo transforms inside preview iframe (0ms lag while dragging/zooming)
  useEffect(() => {
    try {
      const doc = iframeRef.current?.contentDocument;
      if (!doc) return;

      // Cover photo (Page 1)
      const coverImg = doc.querySelector<HTMLImageElement>('.c-photo .photo-rendered');
      if (coverImg && data.photo1) {
        const x = data.photo1.x ?? data.photo1.position?.x ?? 0;
        const y = data.photo1.y ?? data.photo1.position?.y ?? 0;
        const zoom = data.photo1.zoom ?? 1;
        coverImg.style.transform = `translate(${x}%, ${y}%) scale(${zoom})`;
      }

      // Page 2 overview photo
      const p2Img = doc.querySelector<HTMLImageElement>('.p-photo .photo-rendered');
      if (p2Img) {
        const p2Asset = data.photo2?.mode === 'upload' ? data.photo2.asset : data.photo1;
        if (p2Asset) {
          const x = p2Asset.x ?? p2Asset.position?.x ?? 0;
          const y = p2Asset.y ?? p2Asset.position?.y ?? 0;
          const zoom = p2Asset.zoom ?? 1;
          p2Img.style.transform = `translate(${x}%, ${y}%) scale(${zoom})`;
        }
      }
    } catch {
      // Cross-origin / silent handle
    }
  }, [data.photo1, data.photo2]);

  const fetchPreview = useCallback(async () => {
    if (!estimateId) return;
    const request = ++previewRequest.current;
    setLoading(true);
    setRenderError(null);
    try {
      const html = await api.request<string>(
        `/admin/estimates/${Number(estimateId)}/render-html?page=${selectedPage}`,
      );
      if (request !== previewRequest.current) return;
      if (html) {
        setPreviewHtml(typeof html === 'string' ? html : String(html));
        setRenderedPage(selectedPage);
      } else {
        setRenderError('Preview failed: empty response');
      }
    } catch (err) {
      if (request === previewRequest.current)
        setRenderError(err instanceof Error ? err.message : 'Could not load preview.');
    } finally {
      if (request === previewRequest.current) setLoading(false);
    }
  }, [estimateId, selectedPage]);

  // Fetch preview on initial load, page change, or after autosave completes
  useEffect(() => {
    if (!estimateId) return;
    void fetchPreview();
    return () => {
      previewRequest.current++;
    };
  }, [estimateId, lastSaved, fetchPreview]);

  return (
    <EstimatePreviewFrame
      html={renderedPage === selectedPage ? previewHtml : null}
      iframeRef={iframeRef}
      page={selectedPage}
      pageCount={2}
      width={PAGE_WIDTH_PX}
      height={PAGE_HEIGHT_PX}
      onPageChange={(page) => setPageOverride({ step: currentStep, page })}
      loading={loading}
      error={renderError || initError}
      onRetry={() => {
        void fetchPreview();
      }}
    />
  );
}
