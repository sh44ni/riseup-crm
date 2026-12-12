import { EditorSelect } from './EditorSelect';
import { useState } from 'react';
import { Plus } from 'lucide-react';
import type { PaymentMilestone, ProposalDocument } from './document.types';
import type { EditDocument } from './studio.types';
import { EditorField, MoneyField } from './EditorField';
import { parseMoney } from './editorValues';

export function PaymentAdder({
  document,
  edit,
}: {
  document: ProposalDocument;
  edit: EditDocument;
}) {
  const [title, setTitle] = useState('');
  const [trigger, setTrigger] = useState('');
  const [kind, setKind] = useState<PaymentMilestone['kind']>('fixed');
  const [amount, setAmount] = useState<number | null>(null);
  const [percent, setPercent] = useState('');
  const basisPoints = percentage(percent);
  const hasBalance = document.paymentSchedule.milestones.some((item) => item.kind === 'balance');
  const ready =
    Boolean(title.trim() && trigger.trim()) &&
    document.paymentSchedule.milestones.length < 40 &&
    (kind === 'fixed' ? amount !== null : kind === 'percent' ? basisPoints !== null : !hasBalance);
  const add = () => {
    if (!ready) return;
    const milestone: PaymentMilestone = {
      id: crypto.randomUUID(),
      title: title.trim(),
      trigger: trigger.trim(),
      kind,
      amountCents: kind === 'fixed' ? amount : null,
      basisPoints: kind === 'percent' ? basisPoints : null,
    };
    edit((draft) => {
      const items = draft.paymentSchedule.milestones;
      const balance = items.findIndex((item) => item.kind === 'balance');
      items.splice(balance < 0 ? items.length : balance, 0, milestone);
      draft.paymentSchedule.policy = null;
      draft.paymentSchedule.approved = false;
    });
    setTitle('');
    setTrigger('');
    setAmount(null);
    setPercent('');
  };
  return (
    <details className="ps-policy-editor">
      <summary>Add a payment milestone</summary>
      <EditorField label="Milestone name" value={title} onChange={setTitle} />
      <EditorField label="When payment is due" value={trigger} onChange={setTrigger} />
      <EditorSelect
        label="Payment calculation"
        value={kind}
        onChange={(event) => {
          setKind(event.target.value as PaymentMilestone['kind']);
        }}
      >
        <option value="fixed">Fixed amount</option>
        <option value="percent">Percentage of selected offer</option>
        <option value="balance" disabled={hasBalance}>
          Remaining balance, paid last
        </option>
      </EditorSelect>
      {kind === 'fixed' && (
        <MoneyField label="Payment amount" cents={amount} onChange={setAmount} />
      )}
      {kind === 'percent' && (
        <EditorField
          label="Payment percentage"
          value={percent}
          onChange={setPercent}
          hint="A percentage from 0 to 100, with up to two decimals."
        />
      )}
      <button type="button" className="ps-add" disabled={!ready} onClick={add}>
        <Plus size={14} /> Add milestone
      </button>
    </details>
  );
}

function percentage(value: string): number | null {
  if (!/^\d{1,3}(\.\d{1,2})?$/.test(value.trim())) return null;
  try {
    const number = parseMoney(value);
    return number !== null && number <= 10000 ? number : null;
  } catch {
    return null;
  }
}
