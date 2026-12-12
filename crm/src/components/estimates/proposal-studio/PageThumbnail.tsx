import { useEffect, useRef, useState } from 'react';
import type { ProposalDocument } from './document.types';
import type { StudioTransport } from './studio.types';

export function PageThumbnail({
  document,
  pageId,
  transport,
  children,
}: {
  document: ProposalDocument;
  pageId: string;
  transport: StudioTransport;
  children: React.ReactNode;
}) {
  const element = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [url, setUrl] = useState('');
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    const target = element.current;
    if (!target) return;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible(entries.some((entry) => entry.isIntersecting));
      },
      { rootMargin: '80px' },
    );
    observer.observe(target);
    return () => {
      observer.disconnect();
    };
  }, []);
  useEffect(() => {
    if (!visible || !document.pages.some((page) => page.id === pageId)) return;
    let active = true;
    const timer = setTimeout(() => {
      void transport
        .thumbnail(document, pageId)
        .then((blob) => {
          if (active) {
            setUrl(URL.createObjectURL(blob));
          }
        })
        .catch(() => {
          /* Page labels remain usable if a thumbnail cannot render. */
        });
    }, 900);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [visible, document, pageId, transport]);
  return (
    <span
      className={`ps-mini-page ${url ? 'ps-mini-rendered' : ''}`}
      ref={element}
      aria-hidden="true"
    >
      {url ? <img src={url} alt="" /> : children}
    </span>
  );
}
