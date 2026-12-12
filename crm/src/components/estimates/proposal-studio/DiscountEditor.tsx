import { EditorSelect } from './EditorSelect';
import { useState } from 'react';
import type { Discount } from './document.types';
import { EditorField, MoneyField } from './EditorField';
import { formatMoney, parseMoney } from './editorValues';

export function DiscountEditor({
  discount,
  onChange,
}: {
  discount: Discount | null;
  onChange: (value: Discount | null) => void;
}) {
  const [kind, setKind] = useState<'fixed' | 'percent'>('fixed');
  const [amount, setAmount] = useState<number | null>(null);
  const [percent, setPercent] = useState('');
  const [reason, setReason] = useState('');
  let basisPoints: number | null = null;
  try {
    const parsed = /^\d{1,3}(\.\d{1,2})?$/.test(percent) ? parseMoney(percent) : null;
    if (parsed !== null && parsed <= 10000) basisPoints = parsed;
  } catch {
    /* Invalid input remains local. */
  }
  const ready = kind === 'fixed' ? amount !== null : basisPoints !== null;
  return (
    <details className="ps-policy-editor">
      <summary>{discount ? 'Edit discount' : 'Add a discount'}</summary>
      {discount && (
        <>
          <p>
            Current:{' '}
            {discount.kind === 'fixed'
              ? formatMoney(discount.amountCents)
              : `${String((discount.basisPoints ?? 0) / 100)}%`}
            {discount.reason ? ` · ${discount.reason}` : ''}
          </p>
          <button
            type="button"
            className="ps-remove"
            onClick={() => {
              onChange(null);
            }}
          >
            Remove discount
          </button>
        </>
      )}
      <EditorSelect
        label="Discount method"
        value={kind}
        onChange={(event) => {
          setKind(event.target.value === 'fixed' ? 'fixed' : 'percent');
        }}
      >
        <option value="fixed">Dollar amount</option>
        <option value="percent">Percentage</option>
      </EditorSelect>
      {kind === 'fixed' ? (
        <MoneyField label="Discount amount" cents={amount} onChange={setAmount} />
      ) : (
        <EditorField
          label="Discount percentage"
          value={percent}
          onChange={setPercent}
          hint="0 to 100, with up to two decimal places."
        />
      )}
      <EditorField label="Discount reason" value={reason} onChange={setReason} />
      <button
        type="button"
        className="ps-text-button"
        disabled={!ready}
        onClick={() => {
          onChange({
            kind,
            amountCents: kind === 'fixed' ? amount : null,
            basisPoints: kind === 'percent' ? basisPoints : null,
            reason,
          });
        }}
      >
        Apply discount
      </button>
    </details>
  );
}
