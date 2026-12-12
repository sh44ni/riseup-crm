import { EditorSelect } from './EditorSelect';
import { ArrowDown, ArrowUp, LockKeyhole } from 'lucide-react';
import type { ProposalDocument, ProposalPage } from './document.types';
import type { EditDocument, LayoutChoice } from './studio.types';
import { EditorField } from './EditorField';

export function PageInspector({
  document,
  page,
  edit,
  layouts,
}: {
  document: ProposalDocument;
  page: ProposalPage;
  edit: EditDocument;
  layouts: LayoutChoice[];
}) {
  const index = document.pages.findIndex((item) => item.id === page.id);
  const update = (change: (value: ProposalPage) => void) => {
    edit((draft) => {
      const value = draft.pages.find((item) => item.id === page.id);
      if (value) change(value);
    });
  };
  const move = (offset: number) => {
    edit((draft) => {
      const next = index + offset;
      if (next < 0 || next >= draft.pages.length) return;
      const [item] = draft.pages.splice(index, 1);
      draft.pages.splice(next, 0, item);
    });
  };
  const choices = layouts.filter((layout) => compatibleLayout(layout, page, document));
  return (
    <div className="ps-inspector-fields">
      <div className="ps-inspector-intro">
        <span className="ps-kicker">PAGE {index + 1}</span>
        <h3>Layout & order</h3>
        <p>Content keeps its identity when you move a page.</p>
      </div>
      <EditorField
        label="Page heading"
        value={page.title}
        onChange={(title) => {
          update((value) => {
            value.title = title;
          });
        }}
      />
      <LayoutSelect page={page} choices={choices} update={update} />
      {page.overrideReason && (
        <button
          type="button"
          className="ps-text-button"
          onClick={() => {
            update((value) => {
              value.overrideReason = '';
            });
          }}
        >
          Allow automatic layout changes
        </button>
      )}
      <PageOrdering index={index} length={document.pages.length} move={move} />
      <label className="ps-check">
        <input
          type="checkbox"
          checked={page.locked}
          onChange={(event) => {
            const locked = event.target.checked;
            update((value) => {
              value.locked = locked;
            });
          }}
        />
        <LockKeyhole size={14} /> Protect this page from assistant edits
      </label>
      <p className="ps-help">
        Content that exceeds a page continues onto another page when saved. Locked content needs a
        manual adjustment if it no longer fits.
      </p>
    </div>
  );
}

function compatibleLayout(
  layout: LayoutChoice,
  page: ProposalPage,
  document: ProposalDocument,
): boolean {
  if (layout.category !== page.category) return false;
  const commercial = page.category === 'warranty' || page.category === 'payments';
  const counts = [
    [page.serviceIds.length, layout.minServices, layout.maxServices],
    [page.placementIds.length, layout.minPhotos, layout.maxPhotos],
    [page.offerIds.length || document.offers.length, layout.minOffers, layout.maxOffers],
    [
      page.warrantyIds.length || (page.category === 'warranty' ? document.warranties.length : 0),
      layout.minWarranties,
      layout.maxWarranties,
    ],
    [
      page.paymentIds.length || (commercial ? document.paymentSchedule.milestones.length : 0),
      layout.minPayments,
      layout.maxPayments,
    ],
    [
      page.findingIds.length || (page.category === 'inspection' ? document.findings.length : 0),
      0,
      layout.maxFindings,
    ],
  ];
  return counts.every(([count, min, max]) => count >= min && count <= max);
}

function LayoutSelect({
  page,
  choices,
  update,
}: {
  page: ProposalPage;
  choices: LayoutChoice[];
  update: (change: (value: ProposalPage) => void) => void;
}) {
  return (
    <>
      {' '}
      <EditorSelect
        label="Page layout"
        value={page.layout.id}
        onChange={(event) => {
          const choice = choices.find((item) => item.id === event.target.value);
          if (choice)
            update((value) => {
              value.layout = { id: choice.id, version: choice.version };
              value.overrideReason = 'Manual layout selection';
            });
        }}
      >
        {!choices.some((choice) => choice.id === page.layout.id) && (
          <option value={page.layout.id}>Current layout</option>
        )}
        {choices.map((choice) => (
          <option key={choice.id} value={choice.id}>
            {choice.label}
          </option>
        ))}
      </EditorSelect>
    </>
  );
}

function PageOrdering({
  index,
  length,
  move,
}: {
  index: number;
  length: number;
  move: (offset: number) => void;
}) {
  return (
    <>
      {' '}
      <div className="ps-action-row">
        <button
          type="button"
          disabled={index === 0}
          onClick={() => {
            move(-1);
          }}
        >
          <ArrowUp size={15} /> Move up
        </button>
        <button
          type="button"
          disabled={index === length - 1}
          onClick={() => {
            move(1);
          }}
        >
          <ArrowDown size={15} /> Move down
        </button>
      </div>
    </>
  );
}
