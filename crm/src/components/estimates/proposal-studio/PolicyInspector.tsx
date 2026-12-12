import type { ProposalDocument } from './document.types';
import type { EditDocument, ManualCommand, StudioTransport } from './studio.types';
import { EditorField, MoneyField } from './EditorField';
import { scopeLines } from './editorValues';
import { CompanySnapshotEditor } from './CompanySnapshotEditor';
import { WarrantyAdder } from './WarrantyAdder';
import { PaymentAdder } from './PaymentAdder';
import { CatalogPicker } from './CatalogPicker';
import { CatalogSavePanel } from './CatalogSavePanel';
import { catalogWarranty, catalogPayment } from './catalogSnapshots';

export function PolicyInspector({
  document,
  edit,
  canApproveCompany,
  command,
  transport,
}: {
  document: ProposalDocument;
  edit: EditDocument;
  canApproveCompany: boolean;
  command: (value: ManualCommand) => Promise<void>;
  transport: StudioTransport;
}) {
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">TERMS & COVERAGE</span>
        <h3>Policies to review</h3>
        <p>Confirm exact wording before sharing with a customer.</p>
      </div>
      <CompanyReview document={document} edit={edit} canApprove={canApproveCompany} />
      <CatalogPicker kind="warranty" transport={transport} command={command} />
      <CatalogPicker kind="payment" transport={transport} command={command} />
      <WarrantyReviews
        document={document}
        edit={edit}
        command={command}
        transport={transport}
        canManage={canApproveCompany}
      />
      <WarrantyAdder edit={edit} />
      <PaymentReviews document={document} edit={edit} />
      <PaymentAdder document={document} edit={edit} />
      {canApproveCompany && (
        <CatalogSavePanel entry={catalogPayment(document.paymentSchedule)} transport={transport} />
      )}
      <EditorField
        label="Financing notes"
        multiline
        maxLength={40000}
        value={document.financingNotes.map((item) => item.text).join('\n')}
        hint="Only include terms actually offered for this project."
        onChange={(text) => {
          edit((draft) => {
            draft.financingNotes = scopeLines(text, draft.financingNotes);
          });
        }}
      />
    </div>
  );
}

function CompanyReview({
  document,
  edit,
  canApprove,
}: {
  document: ProposalDocument;
  edit: EditDocument;
  canApprove: boolean;
}) {
  const company = document.company;
  return (
    <section className="ps-policy">
      <h4>Company snapshot</h4>
      <p>{company.name || 'Company name needed'}</p>
      <p>{company.address}</p>
      <p>
        {company.phone} {company.email}
      </p>
      <p>{company.licenseNumbers.join(' · ')}</p>
      {company.credentials.map((item) => (
        <p key={item}>{item}</p>
      ))}
      {canApprove && <CompanySnapshotEditor company={company} edit={edit} />}
      {canApprove ? (
        <label className="ps-check">
          <input
            type="checkbox"
            checked={company.approved}
            onChange={(event) => {
              const approved = event.target.checked;
              edit((draft) => {
                draft.company.approved = approved;
              });
            }}
          />
          I verified these company details and credentials
        </label>
      ) : (
        <p>
          {company.approved
            ? 'Company details reviewed'
            : 'An authorized manager must review company details.'}
        </p>
      )}
    </section>
  );
}

function WarrantyReviews({
  document,
  edit,
  command,
  transport,
  canManage,
}: {
  document: ProposalDocument;
  edit: EditDocument;
  command: (value: ManualCommand) => Promise<void>;
  transport: StudioTransport;
  canManage: boolean;
}) {
  return (
    <>
      {' '}
      {document.warranties.map((policy) => (
        <section className="ps-policy" key={policy.id}>
          <button
            type="button"
            className="ps-remove"
            onClick={() => {
              void command({ action: 'remove_warranty', warrantyId: policy.id });
            }}
          >
            Remove this warranty policy
          </button>
          <h4>{policy.title}</h4>
          {canManage && <CatalogSavePanel entry={catalogWarranty(policy)} transport={transport} />}
          <p>
            {policy.durationMonths === null
              ? 'Duration needs review'
              : `${String(policy.durationMonths)} months`}
          </p>
          {policy.terms.map((term) => (
            <p key={term.id}>{term.text}</p>
          ))}
          <label className="ps-check">
            <input
              type="checkbox"
              checked={policy.approved}
              onChange={(event) => {
                const approved = event.target.checked;
                edit((draft) => {
                  const value = draft.warranties.find((item) => item.id === policy.id);
                  if (value) value.approved = approved;
                });
              }}
            />
            I reviewed this exact warranty
          </label>
        </section>
      ))}
    </>
  );
}

function PaymentReviews({ document, edit }: { document: ProposalDocument; edit: EditDocument }) {
  return (
    <>
      {' '}
      <section className="ps-policy">
        <h4>Payment schedule</h4>
        {document.paymentSchedule.milestones.map((milestone) => (
          <div key={milestone.id} className="ps-milestone">
            <button
              type="button"
              className="ps-remove"
              onClick={() => {
                edit((draft) => {
                  draft.paymentSchedule.milestones = draft.paymentSchedule.milestones.filter(
                    (item) => item.id !== milestone.id,
                  );
                  draft.paymentSchedule.approved = false;
                  draft.paymentSchedule.policy = null;
                });
              }}
            >
              Remove milestone
            </button>
            <strong>{milestone.title}</strong>
            <p>{milestone.trigger}</p>
            {milestone.kind === 'fixed' ? (
              <MoneyField
                label="Milestone amount"
                cents={milestone.amountCents}
                onChange={(amount) => {
                  edit((draft) => {
                    const item = draft.paymentSchedule.milestones.find(
                      (value) => value.id === milestone.id,
                    );
                    if (item) item.amountCents = amount;
                    draft.paymentSchedule.approved = false;
                    draft.paymentSchedule.policy = null;
                  });
                }}
              />
            ) : (
              <p>
                {milestone.kind === 'balance'
                  ? 'Remaining balance'
                  : `${String((milestone.basisPoints ?? 0) / 100)}% of selected offer`}
              </p>
            )}
          </div>
        ))}
        {document.paymentSchedule.milestones.length === 0 && (
          <p>No payment terms yet. Add your confirmed milestones below.</p>
        )}
        <label className="ps-check">
          <input
            type="checkbox"
            checked={document.paymentSchedule.approved}
            disabled={document.paymentSchedule.milestones.length === 0}
            onChange={(event) => {
              const approved = event.target.checked;
              edit((draft) => {
                draft.paymentSchedule.approved = approved;
              });
            }}
          />
          I reviewed the payment terms and amounts
        </label>
      </section>
    </>
  );
}
