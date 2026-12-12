import { CircleAlert } from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type { Issue, Selection } from './studio.types';

export function ReviewIssue({
  issue,
  document,
  onSelect,
}: {
  issue: Issue;
  document: ProposalDocument;
  onSelect: (selection: Selection) => void;
}) {
  const service = document.services.find(
    (item) => issue.path === `services.${item.id}` || issue.path.startsWith(`services.${item.id}.`),
  );
  const target = issueTarget(issue.path, service?.id);
  const label =
    service?.title ??
    (
      {
        title: 'Proposal title',
        'customer.name': 'Customer name',
        'property.address': 'Property address',
        'company.name': 'Company name',
      } as Record<string, string>
    )[issue.path];
  return (
    <div className="ps-review-issue">
      <CircleAlert size={16} />
      <div>
        <strong>
          {label ? `${label}: ` : ''}
          {issue.message}
        </strong>
        <button
          type="button"
          className="ps-text-button"
          onClick={() => {
            onSelect(target);
          }}
        >
          {service ? 'Review this service' : 'Review details'}
        </button>
      </div>
    </div>
  );
}
function issueTarget(path: string, serviceId: string | undefined): Selection {
  if (serviceId) return { kind: 'service', id: serviceId };
  if (['company', 'warranties', 'paymentSchedule'].some((prefix) => path.startsWith(prefix)))
    return { kind: 'section', id: 'terms' };
  if (path.startsWith('offers') || path.startsWith('selection'))
    return { kind: 'section', id: 'offers' };
  if (path.startsWith('placements') || path.startsWith('assets'))
    return { kind: 'section', id: 'media' };
  return { kind: 'project' };
}
