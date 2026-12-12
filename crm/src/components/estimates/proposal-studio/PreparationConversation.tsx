import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { AssistantChatMessage, ConversationStatus } from './AssistantExperience';
import type { PreparationParts } from './useEstimatePreparation';

export function PreparationConversation({ c, p, disabled }: PreparationParts) {
  const [answer, setAnswer] = useState('');
  const messages = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (messages.current) messages.current.scrollTop = messages.current.scrollHeight;
  }, [c.assistant.messages.length, c.assistant.working]);
  if (!c.assistant.messages.length && !c.assistant.working && !c.assistant.error) return null;
  const submit = async () => {
    const value = answer;
    if (await p.run('prepare', value)) setAnswer('');
  };
  return (
    <section className="ps-brief-section ps-brief-clarifications" aria-label="Brief discussion">
      <h3>Brief discussion</h3>
      <div
        ref={messages}
        className="ps-brief-conversation"
        role="log"
        aria-label="Preparation conversation"
        aria-live="polite"
        // Keyboard users can scroll the conversation log.
        // eslint-disable-next-line jsx-a11y/no-noninteractive-tabindex
        tabIndex={0}
      >
        {c.assistant.messages.map((message) => (
          <AssistantChatMessage key={message.id} message={message} />
        ))}
      </div>
      <ConversationStatus {...c.assistant} latest={c.assistant.receipt?.events.at(-1)} />
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (answer.trim()) void submit();
        }}
      >
        <label htmlFor="brief-clarification">Answer the assistant or add instructions</label>
        <textarea
          id="brief-clarification"
          value={answer}
          onChange={(e) => {
            setAnswer(e.target.value);
          }}
          rows={3}
          maxLength={20000}
          disabled={disabled}
        />
        <button type="submit" disabled={disabled || !answer.trim()}>
          Send answer <ArrowRight size={14} />
        </button>
      </form>
    </section>
  );
}
