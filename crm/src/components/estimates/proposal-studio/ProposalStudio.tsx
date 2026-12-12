import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Modal } from '../../../shared/ui/Modal';
import type { ProposalStudioProps, StudioSnapshot } from './studio.types';
import { useStudioController } from './useStudioController';
export type { ProposalStudioProps } from './studio.types';
import { AssistantPanel } from './AssistantPanel';
import { PagePreview } from './PagePreview';
import { StudioHeader } from './StudioHeader';
import { HistoryModal } from './HistoryModal';
import { SnapshotRecovery } from './SnapshotRecovery';
import { ShareEstimateDialog } from './ShareEstimateDialog';
import { formatMoney } from './editorValues';
import './studio.css';
import './guided.css';
import './ai-workspace.css';
import { GuidedTools } from './GuidedTools';
import { EstimatePreparation } from './EstimatePreparation';

type Controller = ReturnType<typeof useStudioController>;
export function ProposalStudio(props: ProposalStudioProps) {
  const c = useStudioController(props);
  const { state, ui, busy, ready, actions } = c;
  if (state.snapshot.guidance?.stage === 'preparation')
    return <EstimatePreparation c={c} onClose={props.onClose} />;
  return (
    <div className="proposal-studio ps-guided ps-ai-workspace">
      <StudioHeader
        title={state.draft.title}
        revision={state.draft.revision}
        dirty={state.dirty}
        busy={busy}
        ready={ready}
        total={state.snapshot.accepted?.totalCents ?? state.snapshot.evaluation.totalCents}
        canUndo={state.canUndo && !c.props.readOnly}
        canRedo={state.canRedo && !c.props.readOnly}
        canShare={Boolean(c.props.canShare)}
        businessStatus={state.snapshot.businessStatus ?? props.initial.businessStatus}
        onShare={() => {
          ui.setShareOpen(true);
        }}
        onUndo={state.undo}
        onRedo={state.redo}
        onSave={() => {
          void state.save();
        }}
        onHistory={() => {
          ui.setHistoryOpen(true);
        }}
        onExport={() => {
          void actions.exportPdf();
        }}
        onClose={() => {
          if (state.dirty) ui.setLeaveOpen(true);
          else props.onClose();
        }}
      />
      {state.error && (
        <div className="ps-global-error" role="alert">
          <strong>Changes are still here.</strong> {state.error}
          <SnapshotRecovery id={state.draft.id} transport={props.transport} adopt={state.adopt} />
        </div>
      )}
      {state.snapshot.accepted && <AcceptedEstimate accepted={state.snapshot.accepted} />}
      {c.props.readOnly && !state.snapshot.accepted && (
        <div className="ps-global-error" role="status">
          Viewing this proposal. Editing requires permission for this record.
        </div>
      )}
      <StudioWorkspace c={c} />
      <StudioStatus c={c} />
      <StudioDialogs c={c} />
    </div>
  );
}

function AcceptedEstimate({ accepted }: { accepted: NonNullable<StudioSnapshot['accepted']> }) {
  return (
    <details className="ps-global-error ps-accepted-summary">
      <summary>
        Accepted: {accepted.offerTitle} · {formatMoney(accepted.totalCents)} · Signed by{' '}
        {accepted.signatureName}
      </summary>
      <p>
        The preview and PDF retain the original issued estimate. The customer agreed to this
        selection:
      </p>
      <ul>
        {accepted.services.map((service) => (
          <li key={service.id}>{service.title}</li>
        ))}
      </ul>
      <ul>
        {accepted.payments.map((payment) => (
          <li key={payment.id}>
            {payment.title}: {formatMoney(payment.amountCents)} · {payment.trigger}
          </li>
        ))}
      </ul>
      <p>
        Revision {accepted.revision} · {new Date(accepted.acceptedAt).toLocaleString()}
      </p>
    </details>
  );
}

function StudioWorkspace({ c }: { c: Controller }) {
  const { state, ui, props, assistant, actions, navigate } = c;
  const page = state.draft.pages.find((p) => p.id === ui.visiblePageId);
  const guidance = state.snapshot.guidance;
  const pageTitle = guidedPageLabel(page);
  const suggestedPage = state.draft.pages.find((p) => p.id === guidance?.proposedPageId);
  return (
    <div className="ps-workspace">
      <AssistantPanel
        {...assistant}
        target={`Working on: ${pageTitle}`}
        pageTitle={pageTitle}
        customerName={state.draft.customer.name}
        reviewStatus={guidance?.pageReviews[page?.id ?? '']}
        suggestedTitle={suggestedPage ? guidedPageLabel(suggestedPage) : undefined}
        suggestionReason={guidance?.proposalReason}
        tools={<GuidedTools c={c} />}
        disabled={state.busy || actions.busy || Boolean(props.readOnly)}
      />
      <main className="ps-document-workspace">
        <GuidedPageNavigation c={c} />
        <PagePreview
          document={state.draft}
          pageId={ui.visiblePageId}
          transport={props.transport}
          onPage={(id) => {
            void navigate(id);
          }}
          onSelect={ui.select}
        />
      </main>
    </div>
  );
}

function guidedPageLabel(page?: { title: string; category: string }) {
  const labels: Record<string, string> = {
    cover: 'Cover',
    scope: 'Work scope',
    pricing: 'Investment',
    gallery: 'Project photos',
    map: 'Property map',
    inspection: 'Site conditions',
    warranty: 'Coverage',
    payments: 'Payment plan',
    appendix: 'Project details',
  };
  return page?.title || labels[page?.category ?? 'cover'];
}

function StudioStatus({ c }: { c: Controller }) {
  const { state, ready } = c;
  return (
    <footer className="ps-statusbar">
      <span>
        <ShieldCheck size={13} /> Your proposal stays a draft until you share it
      </span>
      <span>
        {state.draft.services.length} services <i /> {state.draft.pages.length} pages <i />{' '}
        <strong>
          {state.dirty
            ? 'Total updates on save'
            : formatMoney(
                state.snapshot.accepted?.totalCents ?? state.snapshot.evaluation.totalCents,
              )}
        </strong>
      </span>
      <span>
        <CheckCircle2 size={13} />
        {state.dirty ? 'Save to check readiness' : ready ? 'Ready for export' : 'Review needed'}
      </span>
    </footer>
  );
}

function StudioDialogs({ c }: { c: Controller }) {
  const { state, ui, props } = c;
  return (
    <>
      {ui.shareOpen && props.canShare && (
        <ShareEstimateDialog
          documentId={state.draft.id}
          revision={state.draft.revision}
          email={state.draft.customer.email}
          onClose={() => {
            ui.setShareOpen(false);
          }}
          onShared={() => {
            void props.transport
              .load(state.draft.id)
              .then(state.adopt)
              .catch((cause: unknown) => {
                state.setError(String(cause));
              });
          }}
        />
      )}
      <HistoryModal
        readOnly={props.readOnly}
        open={ui.historyOpen}
        onClose={() => {
          ui.setHistoryOpen(false);
        }}
        id={state.draft.id}
        revision={state.draft.revision}
        transport={props.transport}
        save={state.save}
        adopt={state.adopt}
      />
      <Modal
        className="ps-studio-modal"
        isOpen={ui.leaveOpen}
        onClose={() => {
          ui.setLeaveOpen(false);
        }}
        title="Keep your changes?"
        subtitle="There are unsaved changes in this proposal."
        maxWidth="sm"
      >
        <div className="ps-leave-actions">
          <button
            type="button"
            onClick={() => {
              ui.setLeaveOpen(false);
            }}
          >
            Keep editing
          </button>
          <button type="button" onClick={props.onClose}>
            Leave without saving
          </button>
          <button
            type="button"
            onClick={() => {
              void state.save().then((value) => {
                if (value) props.onClose();
              });
            }}
          >
            Save and leave
          </button>
        </div>
      </Modal>
    </>
  );
}

function GuidedPageNavigation({ c }: { c: Controller }) {
  const { state, ui, busy, navigate } = c;
  const guidance = state.snapshot.guidance;
  return (
    <nav className="ps-page-navigation" aria-label="Estimate pages">
      {state.draft.pages
        .filter((p) => !p.hidden)
        .map((p, index) => (
          <button
            type="button"
            key={p.id}
            disabled={busy}
            aria-current={p.id === ui.visiblePageId ? 'page' : undefined}
            onClick={() => {
              void navigate(p.id);
            }}
            title={guidance?.pageReviews[p.id] === 'changed' ? 'Changed since review' : undefined}
          >
            <span>{index + 1}</span> {guidedPageLabel(p)}
            {guidance?.pageReviews[p.id] === 'reviewed' && (
              <CheckCircle2 size={13} aria-label="Reviewed" />
            )}
            {guidance?.pageReviews[p.id] === 'changed' && (
              <span aria-label="Changed since review">•</span>
            )}
          </button>
        ))}
    </nav>
  );
}
