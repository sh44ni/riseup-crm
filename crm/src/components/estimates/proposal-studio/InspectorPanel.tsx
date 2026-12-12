import { useState } from 'react';
import {
  SlidersHorizontal,
  ListChecks,
  Images,
  Wallet,
  ShieldCheck,
  ClipboardCheck,
} from 'lucide-react';
import type { ProposalDocument } from './document.types';
import type {
  EditDocument,
  Evaluation,
  LayoutChoice,
  ManualCommand,
  Selection,
  StudioTransport,
  UploadRequest,
} from './studio.types';
import { ProjectInspector } from './ProjectInspector';
import { PageInspector } from './PageInspector';
import { ServiceInspector, ServiceList } from './ServiceInspector';
import { ImageInspector } from './ImageInspector';
import { MediaPanel } from './MediaPanel';
import { OfferInspector } from './OfferInspector';
import { PolicyInspector } from './PolicyInspector';
import { ReviewPanel } from './ReviewPanel';
import { ServiceGrouping } from './ServiceGrouping';
import { CatalogPicker } from './CatalogPicker';
import { CatalogSavePanel } from './CatalogSavePanel';
import { catalogService } from './catalogSnapshots';

const TABS = [
  ['details', 'Details', SlidersHorizontal],
  ['work', 'Services', ListChecks],
  ['media', 'Images', Images],
  ['offers', 'Offers', Wallet],
  ['terms', 'Terms', ShieldCheck],
  ['review', 'Review', ClipboardCheck],
] as const;
type Tab = (typeof TABS)[number][0];
interface Props {
  document: ProposalDocument;
  evaluation: Evaluation;
  dirty: boolean;
  disabled: boolean;
  selection: Selection;
  select: (selection: Selection) => void;
  edit: EditDocument;
  transport: StudioTransport;
  layouts: LayoutChoice[];
  canApproveCompany: boolean;
  upload: (request: UploadRequest) => Promise<void>;
  command: (value: ManualCommand) => Promise<void>;
}
export function InspectorPanel(props: Props) {
  const [tab, setTab] = useState<Tab>('details');
  const [lastSelection, setLastSelection] = useState(props.selection);
  if (lastSelection !== props.selection) {
    setLastSelection(props.selection);
    setTab(
      props.selection.kind === 'section'
        ? props.selection.id
        : props.selection.kind === 'service'
          ? 'work'
          : props.selection.kind === 'image'
            ? 'media'
            : 'details',
    );
  }
  return (
    <aside className="ps-inspector" aria-label="Proposal controls">
      <div className="ps-inspector-heading">
        <div>
          <span className="ps-kicker">MAKE IT YOURS</span>
          <h2>Proposal controls</h2>
        </div>
        <SlidersHorizontal size={17} />
      </div>
      <div className="ps-inspector-tabs" role="tablist" aria-label="Inspector section">
        {TABS.map(([id, label, Icon], index) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`ps-tab-${id}`}
            aria-controls={`ps-panel-${id}`}
            aria-selected={tab === id}
            tabIndex={tab === id ? 0 : -1}
            onClick={() => {
              setTab(id);
            }}
            onKeyDown={(event) => {
              if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
              event.preventDefault();
              const target =
                event.key === 'Home'
                  ? 0
                  : event.key === 'End'
                    ? TABS.length - 1
                    : (index + (event.key === 'ArrowRight' ? 1 : -1) + TABS.length) % TABS.length;
              const next = TABS[target][0];
              setTab(next);
              document.getElementById(`ps-tab-${next}`)?.focus();
            }}
          >
            <Icon size={17} />
            <span>{label}</span>
            {id === 'review' && props.document.pendingReview.length > 0 && <i />}
          </button>
        ))}
      </div>
      <fieldset
        className="ps-inspector-body"
        disabled={props.disabled}
        role="tabpanel"
        id={`ps-panel-${tab}`}
        aria-labelledby={`ps-tab-${tab}`}
      >
        <InspectorContent {...props} tab={tab} />
      </fieldset>
    </aside>
  );
}
function InspectorContent({
  tab,
  document,
  selection,
  select,
  edit,
  transport,
  ...props
}: Props & { tab: Tab }) {
  const page =
    selection.kind === 'page' ? document.pages.find((item) => item.id === selection.id) : undefined;
  const image =
    selection.kind === 'image'
      ? document.placements.find((item) => item.id === selection.id)
      : undefined;
  if (tab === 'work')
    return (
      <WorkControls
        transport={transport}
        canApproveCompany={props.canApproveCompany}
        document={document}
        selection={selection}
        edit={edit}
        select={select}
        command={props.command}
      />
    );
  if (tab === 'media')
    return (
      <MediaControls
        document={document}
        selection={selection}
        select={select}
        edit={edit}
        transport={transport}
        {...props}
        image={image}
      />
    );
  if (tab === 'offers')
    return <OfferInspector document={document} edit={edit} command={props.command} />;
  if (tab === 'terms')
    return (
      <PolicyInspector
        transport={transport}
        document={document}
        edit={edit}
        canApproveCompany={props.canApproveCompany}
        command={props.command}
      />
    );
  if (tab === 'review')
    return (
      <ReviewPanel
        document={document}
        evaluation={props.evaluation}
        dirty={props.dirty}
        edit={edit}
        onSelect={select}
      />
    );
  return (
    <>
      {page && (
        <PageInspector document={document} page={page} edit={edit} layouts={props.layouts} />
      )}
      <ProjectInspector document={document} edit={edit} />
    </>
  );
}

function WorkControls({
  document,
  selection,
  edit,
  select,
  command,
  transport,
  canApproveCompany,
}: Pick<
  Props,
  'document' | 'selection' | 'edit' | 'select' | 'command' | 'transport' | 'canApproveCompany'
>) {
  const service =
    selection.kind === 'service'
      ? document.services.find((item) => item.id === selection.id)
      : undefined;
  return (
    <>
      {service ? (
        <ServiceInspector service={service} edit={edit} policies={document.warranties} />
      ) : (
        <>
          <CatalogPicker kind="service" transport={transport} command={command} />
          <ServiceList
            document={document}
            onSelect={(id) => {
              select({ kind: 'service', id });
            }}
            edit={edit}
          />
        </>
      )}
      {service && (
        <button
          type="button"
          className="ps-back-link"
          onClick={() => {
            select({ kind: 'section', id: 'work' });
          }}
        >
          All services
        </button>
      )}
      {service && canApproveCompany && (
        <CatalogSavePanel key={service.id} entry={catalogService(service)} transport={transport} />
      )}
      {service ? (
        <button
          type="button"
          className="ps-remove ps-service-remove"
          disabled={service.locked}
          onClick={() => {
            void command({ action: 'remove_service', serviceId: service.id });
          }}
        >
          Remove this service
        </button>
      ) : (
        <ServiceGrouping document={document} command={command} />
      )}
    </>
  );
}

function MediaControls({
  image,
  document,
  edit,
  select,
  transport,
  ...props
}: Props & { image: ProposalDocument['placements'][number] | undefined }) {
  return image ? (
    <ImageInspector
      onBack={() => {
        select({ kind: 'section', id: 'media' });
      }}
      document={document}
      placement={image}
      edit={edit}
      transport={transport}
      command={props.command}
      upload={props.upload}
    />
  ) : (
    <MediaPanel
      transport={transport}
      document={document}
      disabled={props.disabled}
      upload={props.upload}
      onSelect={(id) => {
        select({ kind: 'image', id });
      }}
    />
  );
}
