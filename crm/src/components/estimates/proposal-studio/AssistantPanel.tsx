/* eslint-disable jsx-a11y/no-noninteractive-tabindex -- Keyboard users need to focus and scroll conversation history. */
import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { ArrowUp } from 'lucide-react';
import type { AiReceipt, ChatMessage } from './studio.types';
import { AssistantActivity } from './AssistantActivity';
import {
  AssistantIdentity,
  AssistantChatMessage,
  AssistantWelcome,
  ConversationStatus,
  NextPageSuggestion,
} from './AssistantExperience';

interface Props {
  pageTitle?: string;
  customerName?: string;
  reviewStatus?: 'draft' | 'reviewed' | 'changed';
  suggestedTitle?: string;
  suggestionReason?: string;
  tools?: ReactNode;
  messages: ChatMessage[];
  receipt: AiReceipt | null;
  working: boolean;
  error: string;
  target: string;
  disabled: boolean;
  send: (message: string) => Promise<boolean>;
  retry: () => Promise<void>;
  cancel: () => Promise<void>;
}

export function AssistantPanel({
  messages,
  receipt,
  working,
  error,
  target,
  disabled,
  send,
  retry,
  cancel,
  pageTitle,
  customerName,
  reviewStatus,
  suggestedTitle,
  suggestionReason,
  tools,
}: Props) {
  const conversation = useRef<HTMLDivElement>(null);
  const latest = receipt?.events.at(-1);
  useEffect(() => {
    const element = conversation.current;
    if (element) element.scrollTop = element.scrollHeight;
  }, [messages.length, working, latest?.sequence]);
  return (
    <section className="ps-assistant" aria-label="Proposal assistant" data-working={working}>
      <AssistantIdentity pageTitle={pageTitle} reviewStatus={reviewStatus} working={working} />
      <div
        className="ps-conversation"
        ref={conversation}
        role="log"
        aria-label="Conversation"
        aria-live="polite"
        tabIndex={0}
      >
        {!messages.length && (
          <AssistantWelcome
            customerName={customerName}
            pageTitle={pageTitle}
            disabled={disabled || working}
            send={send}
          />
        )}
        {messages.map((message) => (
          <AssistantChatMessage key={message.id} message={message} />
        ))}
        <ConversationStatus
          working={working}
          latest={latest}
          cancel={cancel}
          error={error}
          retry={retry}
        />
        <AssistantActivity receipt={receipt} />
      </div>
      {suggestedTitle && (
        <NextPageSuggestion
          title={suggestedTitle}
          reason={suggestionReason}
          disabled={disabled || working}
          send={send}
        />
      )}
      <div className="ps-input-dock">
        <AssistantComposer
          target={target}
          disabled={disabled}
          working={working}
          send={send}
          tools={tools}
        />
      </div>
    </section>
  );
}

function AssistantComposer({
  target,
  disabled,
  working,
  send,
  tools,
}: Pick<Props, 'target' | 'disabled' | 'working' | 'send' | 'tools'>) {
  const [input, setInput] = useState('');
  const submit = () => {
    if (!input.trim() || working || disabled) return;
    const text = input;
    void send(text).then((accepted) => {
      if (accepted) setInput((current) => (current === text ? '' : current));
    });
  };
  return (
    <form
      className={`ps-composer ${input.trim() ? 'has-input' : ''}`}
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <span id="ps-context" className="ps-sr">
        {target}
      </span>
      <ComposerInput
        value={input}
        onChange={setInput}
        submit={submit}
        disabled={working || disabled}
      />
      <div className="ps-composer-bottom">
        {tools}
        <button
          type="submit"
          aria-label="Send request"
          disabled={!input.trim() || working || disabled}
        >
          <ArrowUp size={18} />
        </button>
      </div>
    </form>
  );
}

function ComposerInput({
  value,
  onChange,
  submit,
  disabled,
}: {
  value: string;
  onChange: (value: string) => void;
  submit: () => void;
  disabled: boolean;
}) {
  return (
    <>
      <label className="ps-sr" htmlFor="ps-message">
        Message the proposal assistant
      </label>
      <textarea
        id="ps-message"
        aria-describedby="ps-context"
        placeholder="Ask for a change or add project details…"
        value={value}
        maxLength={20000}
        disabled={disabled}
        onChange={(event) => {
          onChange(event.target.value);
        }}
        rows={2}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            submit();
          }
        }}
      />
    </>
  );
}
