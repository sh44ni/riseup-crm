import { useEffect, useState } from 'react';
import type {
  LayoutChoice,
  Selection,
  StudioTransport,
  UploadRequest,
  ManualCommand,
  ProposalStudioProps,
} from './studio.types';
import type { ProposalDocument } from './document.types';
import { useStudioDocument } from './useStudioDocument';
import { useStudioAssistant } from './useStudioAssistant';
import { downloadPdf, errorMessage } from './editorValues';
type DocumentState = ReturnType<typeof useStudioDocument>;

export function useStudioController(props: ProposalStudioProps) {
  const state = useStudioDocument(props.initial, props.transport);
  const ui = useStudioUi(state.draft, props.transport, state.snapshot.guidance?.activePageId);
  const assistant = useStudioAssistant({
    id: state.draft.id,
    transport: props.transport,
    selection: ui.selection,
    pageId: ui.visiblePageId,
    save: state.save,
    adopt: state.adopt,
    initialMessages: props.initial.conversation,
    resume: props.initial.resume,
  });
  const actions = useStudioActions(state, props.transport, ui.select);
  const navigate = async (id: string) => {
    if (state.busy || assistant.working || actions.busy) return;
    const saved = await state.save();
    if (!saved) return;
    try {
      if (props.transport.navigate) {
        await props.transport.navigate(saved.document, id, saved.guidance?.version ?? 0);
        state.adopt(await props.transport.load(saved.document.id), 'save');
      }
      ui.selectPage(id);
    } catch (cause) {
      state.setError(errorMessage(cause));
    }
  };
  const busy = state.busy || assistant.working || actions.busy;
  const ready = isEstimateReady(state);
  const target = selectionLabel(ui.selection, state.draft);
  const effectiveProps = {
    ...props,
    readOnly: state.snapshot.permissions ? !state.snapshot.permissions.canEdit : props.readOnly,
    canShare: state.snapshot.permissions?.canSend ?? props.canShare,
  };
  return { props: effectiveProps, state, ui, assistant, actions, busy, ready, target, navigate };
}

function selectionLabel(selection: Selection, document: ProposalDocument) {
  if (selection.kind === 'image') return 'Editing: selected image placement';
  if (selection.kind === 'service')
    return `Editing: ${document.services.find((service) => service.id === selection.id)?.title ?? 'Selected service'}`;
  return selection.kind === 'page' ? 'Editing: selected page' : 'Editing: whole proposal';
}

function useStudioUi(
  document: ProposalDocument,
  transport: StudioTransport,
  activePageId?: string | null,
) {
  const [selection, setSelection] = useState<Selection>(
    activePageId ? { kind: 'page', id: activePageId } : { kind: 'project' },
  );
  const [pageId, setPageId] = useState<string | null>(
    activePageId ?? document.pages.at(0)?.id ?? null,
  );
  useEffect(() => {
    if (activePageId) {
      setPageId(activePageId);
      setSelection({ kind: 'page', id: activePageId });
    }
  }, [activePageId]);
  const [layouts, setLayouts] = useState<LayoutChoice[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [leaveOpen, setLeaveOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);

  const visiblePageId = document.pages.some((page) => page.id === pageId)
    ? pageId
    : (document.pages[0]?.id ?? null);
  useEffect(() => {
    setPageId((current) => pageForSelection(document, selection, current));
  }, [document, selection]);
  useEffect(() => {
    let active = true;
    void transport
      .layouts()
      .then((values) => {
        if (active) setLayouts(values);
      })
      .catch(() => {
        /* Manual content editing remains available. */
      });
    return () => {
      active = false;
    };
  }, [transport]);
  const select = (value: Selection) => {
    setSelection(value);
  };
  const selectPage = (id: string) => {
    setPageId(id);
    setSelection({ kind: 'page', id });
  };
  return {
    selection,
    visiblePageId,
    layouts,
    select,
    selectPage,
    historyOpen,
    setHistoryOpen,
    leaveOpen,
    setLeaveOpen,
    shareOpen,
    setShareOpen,
  };
}

function useStudioActions(
  state: DocumentState,
  transport: StudioTransport,
  select: (value: Selection) => void,
) {
  const [busy, setBusy] = useState(false);
  const upload = async (request: UploadRequest) => {
    const saved = await state.save();
    if (!saved) throw new Error('Save the current changes before attaching an image.');
    setBusy(true);
    try {
      state.adopt(await transport.upload(saved.document, request));
    } finally {
      setBusy(false);
    }
  };
  const exportPdf = async () => {
    setBusy(true);
    try {
      downloadPdf(await transport.exportPdf(state.draft.id, state.draft.revision));
    } catch (cause) {
      state.setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  const command = async (value: ManualCommand) => {
    const saved = await state.save();
    if (!saved) return;
    setBusy(true);
    try {
      const result = await transport.command(saved.document, value);
      state.adopt(result);
      const copy =
        value.action === 'duplicate_image' ? result.document.placements.at(-1) : undefined;
      if (copy) select({ kind: 'image', id: copy.id });
      if (value.action === 'catalog_service') select({ kind: 'service', id: value.serviceId });
    } catch (cause) {
      state.setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return { busy, upload, exportPdf, command };
}

function pageForSelection(
  document: ProposalDocument,
  selection: Selection,
  current: string | null,
): string | null {
  const matches = document.pages.filter(
    (page) =>
      !page.hidden &&
      (selection.kind === 'image'
        ? page.placementIds.includes(selection.id)
        : selection.kind === 'service'
          ? page.serviceIds.includes(selection.id)
          : false),
  );
  return matches.some((page) => page.id === current) ? current : (matches.at(0)?.id ?? current);
}

function isEstimateReady(state: DocumentState) {
  return (
    state.snapshot.guidance?.stage !== 'preparation' &&
    state.snapshot.evaluation.errors.length === 0 &&
    state.draft.pendingReview.length === 0 &&
    (!state.snapshot.guidance?.version ||
      state.draft.pages
        .filter((p) => !p.hidden)
        .every((p) => state.snapshot.guidance?.pageReviews[p.id] === 'reviewed'))
  );
}
