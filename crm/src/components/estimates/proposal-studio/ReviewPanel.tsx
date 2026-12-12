import { CheckCircle2 } from 'lucide-react';
import { ReviewIssue } from './ReviewIssue';
import { ReviewTotals } from './ReviewTotals';
import type { ProposalDocument } from './document.types';
import type { EditDocument, Evaluation, Selection } from './studio.types';

export function ReviewPanel({
  document,
  evaluation,
  dirty,
  edit,
  onSelect,
}: {
  document: ProposalDocument;
  evaluation: Evaluation;
  dirty: boolean;
  edit: EditDocument;
  onSelect: (selection: Selection) => void;
}) {
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">BEFORE YOU SHARE</span>
        <h3>Review & readiness</h3>
        <p>
          {dirty
            ? 'Save changes to refresh the final checks.'
            : 'Checks reflect the saved revision.'}
        </p>
      </div>
      <ReviewTotals document={document} evaluation={evaluation} dirty={dirty} />
      {evaluation.errors.length === 0 && document.pendingReview.length === 0 && !dirty && (
        <div className="ps-ready">
          <CheckCircle2 size={21} />
          <strong>Ready for PDF export</strong>
          <p>Scope, prices, and required confirmations are complete.</p>
        </div>
      )}
      {evaluation.errors.map((issue, index) => (
        <ReviewIssue
          key={`${issue.code}-${String(index)}`}
          issue={issue}
          document={document}
          onSelect={onSelect}
        />
      ))}
      {document.pendingReview.map((item) => (
        <div className="ps-review-change" key={item.id}>
          <strong>{item.message}</strong>
          <div>
            {item.target === 'service' && item.targetId && (
              <button
                type="button"
                onClick={() => {
                  if (item.targetId) onSelect({ kind: 'service', id: item.targetId });
                }}
              >
                View service
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                edit((draft) => {
                  draft.pendingReview = draft.pendingReview.filter((value) => value.id !== item.id);
                });
              }}
            >
              I reviewed this change
            </button>
          </div>
        </div>
      ))}
      <FindingReviews document={document} edit={edit} />
    </div>
  );
}

function FindingReviews({ document, edit }: { document: ProposalDocument; edit: EditDocument }) {
  return (
    <>
      {' '}
      {document.findings.map((finding) => (
        <label className="ps-check" key={finding.id}>
          <input
            type="checkbox"
            checked={finding.confirmed}
            onChange={(event) => {
              const confirmed = event.target.checked;
              edit((draft) => {
                const value = draft.findings.find((item) => item.id === finding.id);
                if (value) value.confirmed = confirmed;
              });
            }}
          />
          {finding.text}
        </label>
      ))}
    </>
  );
}
