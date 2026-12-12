import type { AiReceipt } from './studio.types';
import { describeAiEvent } from './assistantLabels';
import { Check, ChevronDown, CircleAlert, Workflow } from 'lucide-react';

export function AssistantActivity({ receipt }: { receipt: AiReceipt | null }) {
  const events = receipt?.events.filter((event) => event.status !== 'started').slice(-12) ?? [];
  if (!events.length) return null;
  return (
    <details className="ps-ai-activity">
      <summary>
        <Workflow size={12} />
        <span>View activity</span>
        <span className="ps-activity-count">{events.length}</span>
        <ChevronDown size={12} />
      </summary>
      <ol>
        {events.map((event) => (
          <li key={event.sequence}>
            <span>
              {event.status === 'rejected' ? (
                <CircleAlert size={11} aria-hidden="true" />
              ) : (
                <Check size={11} aria-hidden="true" />
              )}
              {describeAiEvent(event)}
            </span>
            <small>{event.status === 'rejected' ? 'Needs adjustment' : 'Done'}</small>
          </li>
        ))}
      </ol>
    </details>
  );
}
