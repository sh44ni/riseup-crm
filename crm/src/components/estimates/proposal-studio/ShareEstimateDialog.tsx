import { useState } from 'react';
import { Modal } from '../../../shared/ui/Modal';
import { errorMessage } from './editorValues';
import { estimateSharing, type EstimateDelivery } from './estimateSharing';
import { useEstimateEmail } from './useEstimateEmail';

interface Props {
  documentId: string;
  revision: number;
  email: string;
  onClose: () => void;
  onShared: () => void;
}
export function ShareEstimateDialog(props: Props) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const shareLink = async () => {
    setBusy(true);
    setError('');
    try {
      const value = await estimateSharing.publish(props.documentId, props.revision, 'link');
      setLink(value.url);
      props.onShared();
    } catch (cause) {
      setError(errorMessage(cause));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Modal
      isOpen
      onClose={props.onClose}
      title="Share estimate"
      subtitle={`Saved revision ${String(props.revision)}. The shared document stays fixed.`}
      maxWidth="md"
      className="ps-studio-modal"
    >
      <div className="ps-sharing">
        <section aria-label="Customer link">
          <h3>Customer review link</h3>
          <p>Create a link to the original PDF, options and acceptance form.</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              void shareLink();
            }}
          >
            {busy ? 'Creating link…' : 'Create customer link'}
          </button>
          {link && (
            <>
              <label>
                Customer link
                <input
                  readOnly
                  value={link}
                  onFocus={(event) => {
                    event.target.select();
                  }}
                />
              </label>
              <a href={link} target="_blank" rel="noreferrer">
                Open customer review
              </a>
            </>
          )}
          {error && <p role="alert">{error}</p>}
        </section>
        <EstimateEmailForm {...props} />
      </div>
    </Modal>
  );
}

function EstimateEmailForm(props: Props) {
  const model = useEstimateEmail(props.documentId, props.revision, props.email, props.onShared);
  const { attempt, fields, setFields, receipt, busy, error, send, reset } = model;
  const actions = emailActionState(receipt, busy, Boolean(attempt));
  return (
    <section aria-label="Email estimate">
      <h3>Email the estimate</h3>
      <p>The reviewed PDF and customer link are included.</p>
      {attempt && (
        <p>
          Retained message for revision {attempt.revision}. Retry uses the same delivery request.
        </p>
      )}
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <fieldset disabled={busy || Boolean(attempt)}>
          <label>
            Recipient email
            <input
              type="email"
              value={fields.recipient}
              required
              maxLength={254}
              onChange={(event) => {
                setFields({ ...fields, recipient: event.target.value });
              }}
            />
          </label>
          <label>
            Subject
            <input
              value={fields.subject}
              maxLength={300}
              placeholder="Use proposal title"
              onChange={(event) => {
                setFields({ ...fields, subject: event.target.value });
              }}
            />
          </label>
          <label>
            Message
            <textarea
              value={fields.message}
              maxLength={5000}
              rows={4}
              onChange={(event) => {
                setFields({ ...fields, message: event.target.value });
              }}
            />
          </label>
        </fieldset>
        <button type="submit" disabled={actions.blocked}>
          {actions.label}
        </button>
      </form>
      {receipt && <p role="status">{deliveryLabel(receipt)}</p>}
      {error && <p role="alert">{error} Retrying keeps the same delivery request.</p>}
      {actions.canReset && (
        <button type="button" onClick={reset}>
          Prepare a new email
        </button>
      )}
    </section>
  );
}

function emailActionState(receipt: EstimateDelivery | null, busy: boolean, retained: boolean) {
  return {
    blocked: busy || receipt?.status === 'sent',
    label: busy ? 'Requesting delivery…' : retained ? 'Retry same email' : 'Send estimate email',
    canReset: receipt?.status === 'sent' || receipt?.status === 'failed',
  };
}

function deliveryLabel(receipt: EstimateDelivery) {
  if (receipt.status === 'sent') return 'Email sent. The provider confirmed delivery submission.';
  if (receipt.status === 'pending') return 'Delivery request is still processing.';
  if (receipt.status === 'unknown')
    return 'No confirmed provider result. Retry the same email to check or complete this request.';
  return receipt.errorCode === 'provider_not_configured'
    ? 'Email is not configured on this server. The estimate is saved; you can use a customer link.'
    : 'The provider did not accept this email. Review the recipient or retry the same request.';
}
