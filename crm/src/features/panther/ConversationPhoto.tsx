import { useEffect, useState } from 'react';
import { Camera, LoaderCircle } from 'lucide-react';
import { getConversationPhoto } from './api';

export function ConversationPhoto({
  conversationId,
  attachmentId,
}: {
  conversationId: string;
  attachmentId: string;
}) {
  const [url, setUrl] = useState('');
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let active = true;
    let objectUrl = '';
    setFailed(false);
    setUrl('');
    getConversationPhoto(conversationId, attachmentId)
      .then((blob) => {
        if (!active) return;
        objectUrl = URL.createObjectURL(blob);
        setUrl(objectUrl);
      })
      .catch(() => {
        if (active) setFailed(true);
      });
    return () => {
      active = false;
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [conversationId, attachmentId]);
  if (failed)
    return (
      <span className="inline-flex items-center gap-1 text-xs text-amber-700 dark:text-amber-300">
        <Camera size={13} />
        Photo unavailable
      </span>
    );
  if (!url)
    return (
      <LoaderCircle
        size={16}
        className="animate-spin text-slate-400"
        aria-label="Loading private photo"
      />
    );
  return (
    <a href={url} target="_blank" rel="noreferrer" aria-label="Open visitor roof photo">
      <img
        src={url}
        alt="Roof photo attached by the visitor"
        className="h-24 w-32 rounded-xl border border-slate-200 dark:border-slate-700 object-cover"
      />
    </a>
  );
}
