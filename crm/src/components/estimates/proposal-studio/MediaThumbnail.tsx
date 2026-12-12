import { useEffect, useRef, useState } from 'react';
import { Image } from 'lucide-react';
import type { ImagePlacement } from './document.types';
import type { StudioTransport } from './studio.types';

export function MediaThumbnail({
  documentId,
  placement,
  transport,
}: {
  documentId: string;
  placement: ImagePlacement;
  transport: StudioTransport;
}) {
  const element = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  const [image, setImage] = useState({ assetId: '', url: '' });
  useEffect(
    () => () => {
      if (image.url) URL.revokeObjectURL(image.url);
    },
    [image],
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
    if (!visible) return;
    let active = true;
    void transport
      .image(documentId, placement.assetId)
      .then((blob) => {
        if (active) setImage({ assetId: placement.assetId, url: URL.createObjectURL(blob) });
      })
      .catch(() => {
        /* The image remains selectable if its thumbnail is unavailable. */
      });
    return () => {
      active = false;
    };
  }, [documentId, placement.assetId, transport, visible]);
  return (
    <span ref={element} className="ps-media-thumb" aria-hidden="true">
      {image.assetId === placement.assetId && image.url ? (
        <img
          src={image.url}
          alt=""
          style={{
            objectFit: placement.fit,
            objectPosition: `${String(placement.x * 100)}% ${String(placement.y * 100)}%`,
            transform: `scale(${String(placement.zoom)})`,
          }}
        />
      ) : (
        <Image size={16} />
      )}
    </span>
  );
}
