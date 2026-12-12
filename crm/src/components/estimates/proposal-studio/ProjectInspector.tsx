import type { ProposalDocument } from './document.types';
import type { EditDocument } from './studio.types';
import { EditorField } from './EditorField';

export function ProjectInspector({
  document,
  edit,
}: {
  document: ProposalDocument;
  edit: EditDocument;
}) {
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">THE BIG PICTURE</span>
        <h3>Project details</h3>
        <p>Details are saved with this proposal.</p>
      </div>
      <EditorField
        label="Proposal title"
        value={document.title}
        onChange={(title) => {
          edit((draft) => {
            draft.title = title;
          });
        }}
      />
      <EditorField
        label="Subtitle"
        value={document.subtitle}
        onChange={(subtitle) => {
          edit((draft) => {
            draft.subtitle = subtitle;
          });
        }}
      />
      <CustomerFields document={document} edit={edit} />
      <EditorField
        label="Project overview"
        value={document.summary}
        multiline
        maxLength={10000}
        onChange={(summary) => {
          edit((draft) => {
            draft.summary = summary;
            let found = false;
            draft.pages.forEach((page) => {
              if (page.showSummary) {
                page.summaryRange = null;
                page.showSummary = !found;
                found = true;
              }
            });
          });
        }}
      />
    </div>
  );
}

function CustomerFields({ document, edit }: { document: ProposalDocument; edit: EditDocument }) {
  return (
    <>
      {' '}
      <EditorField
        label="Customer name"
        disabled={document.customer.clientId !== null || document.customer.leadId !== null}
        value={document.customer.name}
        onChange={(name) => {
          edit((draft) => {
            draft.customer.name = name;
          });
        }}
        hint={
          document.customer.clientId !== null || document.customer.leadId !== null
            ? 'Linked CRM contact. Change the contact through the CRM.'
            : undefined
        }
      />
      <EditorField
        label="Property address"
        value={document.property.address}
        onChange={(address) => {
          edit((draft) => {
            draft.property.address = address;
          });
        }}
      />
      <ContactChannels document={document} edit={edit} />
      <div className="ps-field-pair">
        <EditorField
          label="City"
          value={document.property.city}
          onChange={(city) => {
            edit((draft) => {
              draft.property.city = city;
            });
          }}
        />
        <EditorField
          label="ZIP code"
          value={document.property.postalCode}
          onChange={(postalCode) => {
            edit((draft) => {
              draft.property.postalCode = postalCode;
            });
          }}
        />
      </div>
    </>
  );
}

function ContactChannels({ document, edit }: { document: ProposalDocument; edit: EditDocument }) {
  const linked = document.customer.clientId !== null || document.customer.leadId !== null;
  return (
    <>
      <EditorField
        label="Customer email"
        value={document.customer.email}
        disabled={linked}
        onChange={(email) => {
          edit((draft) => {
            draft.customer.email = email;
          });
        }}
      />
      <EditorField
        label="Customer phone"
        value={document.customer.phone}
        disabled={linked}
        onChange={(phone) => {
          edit((draft) => {
            draft.customer.phone = phone;
          });
        }}
      />
    </>
  );
}
