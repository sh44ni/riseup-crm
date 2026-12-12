import type { ProposalDocument } from './document.types';
import type { Evaluation } from './studio.types';
import { formatMoney } from './editorValues';

export function ReviewTotals({
  document,
  evaluation,
  dirty,
}: {
  document: ProposalDocument;
  evaluation: Evaluation;
  dirty: boolean;
}) {
  return (
    <section className="ps-review-totals">
      <span>{dirty ? 'Saved revision total' : 'Selected offer total'}</span>
      <strong>{formatMoney(evaluation.totalCents)}</strong>
      {!dirty && (
        <dl>
          {Object.entries(evaluation.paymentAmountsCents).map(([id, amount]) => (
            <div key={id}>
              <dt>
                {document.paymentSchedule.milestones.find((item) => item.id === id)?.title ??
                  'Payment'}
              </dt>
              <dd>{formatMoney(amount)}</dd>
            </div>
          ))}
        </dl>
      )}
      {dirty && <p>Save changes to refresh the total and payment amounts.</p>}
    </section>
  );
}
