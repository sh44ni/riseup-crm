import { referenceInput, referenceLabel } from '../reference/referenceFormStyles';
import { mockMoney, mockTotal, type MockEstimate } from './mockAiEstimate';

export function MockAiReview({
  estimate,
  onChange,
}: {
  estimate: MockEstimate;
  onChange: (estimate: MockEstimate) => void;
}) {
  const updateItem = (index: number, field: 'description' | 'quantity' | 'rate', value: string) => {
    const parsed =
      field === 'description' ? value : Math.min(1_000_000, Math.max(0, Number(value) || 0));
    onChange({
      ...estimate,
      items: estimate.items.map((item, itemIndex) =>
        itemIndex === index ? { ...item, [field]: parsed } : item,
      ),
    });
  };
  return (
    <div className="space-y-5">
      <div>
        <label htmlFor="ai-title" className={referenceLabel}>
          Proposal title
        </label>
        <input
          id="ai-title"
          maxLength={100}
          value={estimate.title}
          onChange={(event) => onChange({ ...estimate, title: event.target.value })}
          className={`${referenceInput} mt-2`}
        />
      </div>
      <div className="grid sm:grid-cols-2 gap-4">
        <div>
          <label htmlFor="ai-review-client" className={referenceLabel}>
            Client name
          </label>
          <input
            id="ai-review-client"
            maxLength={80}
            value={estimate.client}
            onChange={(event) => onChange({ ...estimate, client: event.target.value })}
            className={`${referenceInput} mt-2`}
          />
        </div>
        <div>
          <label htmlFor="ai-review-address" className={referenceLabel}>
            Property address
          </label>
          <input
            id="ai-review-address"
            maxLength={120}
            value={estimate.address}
            onChange={(event) => onChange({ ...estimate, address: event.target.value })}
            className={`${referenceInput} mt-2`}
          />
        </div>
      </div>
      <div>
        <label htmlFor="ai-summary" className={referenceLabel}>
          Project brief
        </label>
        <textarea
          id="ai-summary"
          rows={4}
          maxLength={1500}
          value={estimate.summary}
          onChange={(event) => onChange({ ...estimate, summary: event.target.value })}
          className={`${referenceInput} mt-2`}
        />
      </div>
      <div>
        <label htmlFor="ai-scope" className={referenceLabel}>
          Scope of work
        </label>
        <textarea
          id="ai-scope"
          rows={4}
          maxLength={1000}
          value={estimate.scope}
          onChange={(event) => onChange({ ...estimate, scope: event.target.value })}
          className={`${referenceInput} mt-2`}
        />
      </div>
      <section className="space-y-3" aria-label="Sample pricing">
        <h3 className="text-sm font-bold">
          Sample pricing{' '}
          <span className="font-normal text-slate-500 dark:text-slate-400">· editable</span>
        </h3>
        <p className="text-xs text-slate-500 dark:text-slate-400">
          Fixture amounts demonstrate the flow. They are not calculated from your prompt,
          measurements, or photos.
        </p>
        {estimate.items.map((item, index) => (
          <div
            key={index}
            className="p-4 modal-inner-tile rounded-xl border border-slate-200 dark:border-white/10 space-y-3"
          >
            <div>
              <label htmlFor={`ai-item-${index}`} className={referenceLabel}>
                Item {index + 1}
              </label>
              <input
                id={`ai-item-${index}`}
                maxLength={100}
                value={item.description}
                onChange={(event) => updateItem(index, 'description', event.target.value)}
                className={`${referenceInput} mt-1.5`}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor={`ai-qty-${index}`} className={referenceLabel}>
                  Quantity
                </label>
                <input
                  id={`ai-qty-${index}`}
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={item.quantity}
                  onChange={(event) => updateItem(index, 'quantity', event.target.value)}
                  className={`${referenceInput} mt-1.5`}
                />
              </div>
              <div>
                <label htmlFor={`ai-rate-${index}`} className={referenceLabel}>
                  Unit price ($)
                </label>
                <input
                  id={`ai-rate-${index}`}
                  type="number"
                  min="0"
                  max="1000000"
                  step="0.01"
                  value={item.rate}
                  onChange={(event) => updateItem(index, 'rate', event.target.value)}
                  className={`${referenceInput} mt-1.5`}
                />
              </div>
            </div>
          </div>
        ))}
        <div className="flex items-center justify-between p-4 bg-sky-50 dark:bg-sky-950/40 border border-sky-200 dark:border-sky-800 rounded-xl">
          <span className="text-sm font-bold">Sample total</span>
          <output
            aria-label="Sample total"
            className="text-xl font-black text-sky-700 dark:text-sky-300"
          >
            {mockMoney(mockTotal(estimate))}
          </output>
        </div>
      </section>
    </div>
  );
}
