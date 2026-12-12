import { useEffect, useRef, useState } from 'react';
import type { RefObject } from 'react';
import type {
  AiReceipt,
  AiRequest,
  ChatMessage,
  StudioSnapshot,
  StudioTransport,
} from './studio.types';
import { useIsMounted } from './useIsMounted';

export function useAiReceipt(
  id: string,
  transport: StudioTransport,
  request: RefObject<AiRequest | null>,
  adopt: (value: StudioSnapshot) => void,
  initialMessages: ChatMessage[] = [],
  initialReceipt?: AiReceipt,
) {
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [receipt, setReceipt] = useState<AiReceipt | null>(initialReceipt ?? null);
  const [working, setWorking] = useState(initialReceipt?.status === 'pending');
  const running = useRef(initialReceipt?.status === 'pending');
  const markWorking = (value: boolean) => {
    running.current = value;
    setWorking(value);
  };
  const [error, setError] = useState(
    initialReceipt?.status === 'failed'
      ? 'The previous request did not finish. Your draft is preserved; retry to continue.'
      : '',
  );
  const applied = useRef(new Set<string>());
  const applying = useRef(new Set<string>());
  const alive = useIsMounted();
  const accept = async (value: AiReceipt) => {
    if (!alive() || value.turnId !== request.current?.turnId || applied.current.has(value.turnId))
      return;
    setReceipt(value);
    if (value.status === 'pending' || applying.current.has(value.turnId)) return;
    applying.current.add(value.turnId);
    try {
      if (value.revision !== null) {
        const latest = await transport.load(id);
        if (!alive()) return;
        adopt(latest);
      }
      if (value.reply)
        setMessages((items) => [
          ...items,
          {
            id: `${value.turnId}-reply`,
            role: 'assistant',
            text: [value.reply, ...value.questions].join('\n\n'),
          },
        ]);
      applied.current.add(value.turnId);
      if (value.status === 'failed')
        setError(
          'The assistant could not complete this request. Your draft is preserved; retry to continue.',
        );
      markWorking(false);
    } finally {
      applying.current.delete(value.turnId);
    }
  };
  usePollAi(id, transport, request, working, accept);
  return {
    messages,
    setMessages,
    receipt,
    setReceipt,
    working,
    setWorking: markWorking,
    running,
    error,
    setError,
    accept,
  };
}

function usePollAi(
  id: string,
  transport: StudioTransport,
  request: RefObject<AiRequest | null>,
  working: boolean,
  accept: (value: AiReceipt) => Promise<void>,
) {
  const latest = useRef(accept);
  latest.current = accept;
  useEffect(() => {
    if (!working || !request.current) return;
    const timer = window.setInterval(() => {
      const active = request.current;
      if (active)
        void transport
          .pollAi(id, active.turnId)
          .then((value) => latest.current(value))
          .catch(() => {
            /* The original request may still be running. */
          });
    }, 1500);
    return () => {
      window.clearInterval(timer);
    };
  }, [working, id, transport, request]);
}
