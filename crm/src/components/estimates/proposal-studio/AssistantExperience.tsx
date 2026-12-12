import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  FileText,
  LoaderCircle,
  RotateCcw,
  Square,
  UserRound,
} from 'lucide-react';
import type { AiEvent, ChatMessage } from './studio.types';
import { describeAiEvent } from './assistantLabels';

export function AssistantIdentity({
  pageTitle,
  reviewStatus,
  working,
}: {
  pageTitle?: string;
  reviewStatus?: 'draft' | 'reviewed' | 'changed';
  working: boolean;
}) {
  const status =
    reviewStatus === 'reviewed'
      ? 'Reviewed · still editable'
      : reviewStatus === 'changed'
        ? 'Changed since review'
        : 'Working draft';
  return (
    <header className="ps-panel-heading ps-ai-heading">
      <h2>Your estimating assistant</h2>
      <span className="ps-ai-page-context" title={status}>
        {working ? <LoaderCircle size={13} className="ps-spin" /> : <FileText size={13} />}
        <span>{pageTitle || 'Cover'}</span>
        {reviewStatus === 'reviewed' && <CheckCircle2 size={12} />}
      </span>
    </header>
  );
}

export function AssistantChatMessage({ message }: { message: ChatMessage }) {
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  useEffect(() => {
    if (copyState === 'idle') return;
    const timer = window.setTimeout(() => {
      setCopyState('idle');
    }, 2000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [copyState]);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(message.text);
      setCopyState('copied');
    } catch {
      setCopyState('failed');
    }
  };
  const assistant = message.role === 'assistant';
  return (
    <div className={`ps-message ps-message-${message.role}`}>
      <div className="ps-message-meta">
        <span className={`ps-message-avatar ${assistant ? 'is-ai' : ''}`} aria-hidden="true">
          {assistant ? 'R' : <UserRound size={12} />}
        </span>
        <span>{assistant ? 'RiseUp AI' : 'You'}</span>

        {assistant && (
          <button
            type="button"
            className="ps-message-copy"
            aria-label={copyState === 'copied' ? 'Message copied' : 'Copy assistant message'}
            onClick={() => {
              void copy();
            }}
            title="Copy message"
          >
            {copyState === 'copied' ? <Check size={13} /> : <Copy size={13} />}
          </button>
        )}
        {copyState === 'failed' && <small role="status">Could not copy</small>}
      </div>
      <ChatText text={message.text} />
    </div>
  );
}

function ChatText({ text }: { text: string }) {
  return (
    <p>
      {text
        .split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*\n]+\*)/)
        .map((part, index) =>
          part.startsWith('**') ? (
            <strong key={index}>{part.slice(2, -2)}</strong>
          ) : part.startsWith('`') ? (
            <code key={index}>{part.slice(1, -1)}</code>
          ) : part.startsWith('*') ? (
            <em key={index}>{part.slice(1, -1)}</em>
          ) : (
            part
          ),
        )}
    </p>
  );
}

export function AssistantWelcome({
  customerName,
  pageTitle,
  disabled,
  send,
}: {
  customerName?: string;
  pageTitle?: string;
  disabled: boolean;
  send: (message: string) => Promise<boolean>;
}) {
  return (
    <div className="ps-welcome ps-ai-welcome">
      <h3>Let’s work on the {pageTitle?.toLowerCase() || 'cover'}.</h3>
      <p>
        {customerName
          ? `${customerName}’s estimate is ready to start.`
          : 'Your estimate is ready to start.'}{' '}
        Describe the project or ask for a change. I’ll prepare the page with you, then suggest what
        comes next.
      </p>
      <div className="ps-welcome-prompts">
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            void send(
              'Help me prepare this page using the information already available. What do you need from me?',
            );
          }}
        >
          Help with this page <ArrowRight size={13} />
        </button>
        <button
          type="button"
          disabled={disabled}
          onClick={() => {
            void send(
              'Suggest wording for this page using known job details. Ask for missing facts before making assumptions.',
            );
          }}
        >
          Suggest wording <ArrowRight size={13} />
        </button>
      </div>
    </div>
  );
}

export function NextPageSuggestion({
  title,
  reason,
  disabled,
  send,
}: {
  title: string;
  reason?: string;
  disabled: boolean;
  send: (message: string) => Promise<boolean>;
}) {
  return (
    <div className="ps-next-suggestion">
      <div className="ps-next-copy">
        <span>Next suggested page</span>
        <strong>{title}</strong>
        <p>{reason}</p>
      </div>
      <button
        type="button"
        disabled={disabled}
        onClick={() => {
          void send('continue');
        }}
        aria-label={`Continue to ${title}`}
      >
        Continue <ArrowRight size={13} />
      </button>
    </div>
  );
}

export function ConversationStatus({
  working,
  latest,
  cancel,
  error,
  retry,
}: {
  working: boolean;
  latest?: AiEvent;
  cancel: () => Promise<void>;
  error: string;
  retry: () => Promise<void>;
}) {
  return (
    <>
      {working && (
        <div className="ps-progress ps-ai-working" role="status">
          <LoaderCircle size={15} className="ps-spin" />
          <span>{latest ? describeAiEvent(latest) : 'Connecting to the assistant'}</span>
          <button
            type="button"
            onClick={() => {
              void cancel();
            }}
            aria-label="Stop assistant"
          >
            <Square size={12} />
          </button>
        </div>
      )}
      {error && (
        <div className="ps-error" role="alert">
          <p>{error}</p>
          <button
            type="button"
            disabled={working}
            onClick={() => {
              void retry();
            }}
          >
            <RotateCcw size={14} /> Check / retry request
          </button>
        </div>
      )}
    </>
  );
}
