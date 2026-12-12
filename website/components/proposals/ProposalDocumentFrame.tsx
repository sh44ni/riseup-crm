"use client";

import { useEffect, useRef, useState } from "react";

export function ProposalDocumentFrame({ url }: { url: string }) {
  const host = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(1);
  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      setScale(Math.max(0.2, Math.min(1, entry.contentRect.width / 816)));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return (
    <div className="rp-document-frame" ref={host}>
      <iframe
        title="Original proposal document"
        src={url}
        sandbox=""
        referrerPolicy="no-referrer"
        style={{
          width: 816,
          height: `calc(max(400px, var(--rp-frame-height)) / ${scale})`,
          transform: `scale(${scale})`,
        }}
      />
    </div>
  );
}
