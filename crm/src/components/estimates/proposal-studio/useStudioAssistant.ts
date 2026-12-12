import { useRef } from 'react';
import type { RefObject } from 'react';
import { useAiReceipt } from './useAiReceipt';
import type {
  AiRequest,
  AiReceipt,
  Selection,
  StudioSnapshot,
  StudioTransport,
  ChatMessage,
} from './studio.types';
import { errorMessage } from './editorValues';
import { ApiError } from '../../../shared/api/errors';

interface Options {
  id: string;
  transport: StudioTransport;
  selection: Selection;
  pageId?: string | null;
  save: () => Promise<StudioSnapshot | null>;
  adopt: (snapshot: StudioSnapshot) => void;
  initialMessages?: ChatMessage[];
  resume?: StudioSnapshot['resume'];
}
export function useStudioAssistant({
  id,
  transport,
  selection,
  pageId,
  save,
  adopt,
  initialMessages,
  resume,
}: Options) {
  const request = useRef<AiRequest | null>(resume?.request ?? null);
  const sending = useRef(false);
  const staleRequest = useRef(false);
  const {
    messages,
    setMessages,
    receipt,
    setReceipt,
    working,
    setWorking,
    running,
    error,
    setError,
    accept,
  } = useAiReceipt(id, transport, request, adopt, initialMessages, resume?.receipt);
  const execute = async (value: AiRequest) => {
    request.current = value;
    staleRequest.current = false;
    setError('');
    setWorking(true);
    setReceipt(null);
    try {
      await accept(await transport.runAi(id, value));
    } catch (cause) {
      staleRequest.current = ApiError.isApiError(cause) && cause.status === 409;
      try {
        await accept(await transport.pollAi(id, value.turnId));
      } catch {
        if (request.current.turnId !== value.turnId) return;
        setError(errorMessage(cause));
        setWorking(false);
      }
    }
  };
  const send = async (message: string, mode?: AiRequest['mode']) => {
    if (sending.current || running.current || !message.trim()) return false;
    sending.current = true;
    const saved = await save();
    if (!saved) {
      setError('Save your changes before asking the assistant to edit them.');
      sending.current = false;
      return false;
    }
    const value = createAiRequest(saved, selection, pageId, message, mode);
    setMessages((items) => [...items, { id: value.turnId, role: 'user', text: value.message }]);
    void execute(value);
    sending.current = false;
    return true;
  };
  const retry = async () => {
    if (!request.current || working) return;
    if (receipt?.status === 'failed' || staleRequest.current) {
      if (!(await refreshForRetry(transport, id, adopt, setError))) return;
      await send(request.current.message, request.current.mode);
      return;
    }
    await execute(request.current);
  };
  const cancel = () => cancelCurrentRequest(id, transport, request, accept, setError);
  return { messages, receipt, working, error, send, retry, cancel };
}

async function refreshForRetry(
  transport: StudioTransport,
  id: string,
  adopt: (snapshot: StudioSnapshot) => void,
  setError: (message: string) => void,
) {
  try {
    adopt(await transport.load(id));
    return true;
  } catch (cause) {
    setError(errorMessage(cause));
    return false;
  }
}

async function cancelCurrentRequest(
  id: string,
  transport: StudioTransport,
  request: RefObject<AiRequest | null>,
  accept: (value: AiReceipt) => Promise<void>,
  setError: (message: string) => void,
) {
  const active = request.current;
  if (!active) return;
  try {
    await transport.cancelAi(id, active.turnId);
    await accept(await transport.pollAi(id, active.turnId));
  } catch (cause) {
    if (request.current?.turnId === active.turnId) setError(errorMessage(cause));
  }
}

function createAiRequest(
  saved: StudioSnapshot,
  selection: Selection,
  pageId: string | null | undefined,
  message: string,
  mode?: AiRequest['mode'],
): AiRequest {
  return {
    turnId: crypto.randomUUID(),
    message: message.trim(),
    expectedRevision: saved.document.revision,
    guidedVersion: saved.guidance?.version ?? 0,
    mode: mode ?? (saved.guidance?.stage === 'preparation' ? 'prepare' : 'edit'),
    targetPageId: pageId ?? (selection.kind === 'page' ? selection.id : null),
    targetServiceId: selection.kind === 'service' ? selection.id : null,
    targetPlacementId: selection.kind === 'image' ? selection.id : null,
  };
}
