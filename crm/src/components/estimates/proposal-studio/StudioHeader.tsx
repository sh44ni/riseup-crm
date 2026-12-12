import {
  ArrowLeft,
  Check,
  Download,
  History,
  LoaderCircle,
  Redo2,
  Save,
  Undo2,
  Share2,
} from 'lucide-react';
import { formatMoney } from './editorValues';

interface Props {
  title: string;
  revision: number;
  dirty: boolean;
  busy: boolean;
  ready: boolean;
  total: number | null;
  canUndo: boolean;
  canRedo: boolean;
  onUndo: () => void;
  onRedo: () => void;
  onSave: () => void;
  onHistory: () => void;
  onExport: () => void;
  onClose: () => void;
  canShare?: boolean;
  businessStatus?: string;
  onShare?: () => void;
}
export function StudioHeader(props: Props) {
  return (
    <header className="ps-header">
      <div className="ps-header-left">
        <button
          type="button"
          className="ps-back"
          aria-label="Back to estimates"
          onClick={props.onClose}
          disabled={props.busy}
        >
          <ArrowLeft size={18} />
        </button>
        <img className="ps-logo" src="/proposal-brand/logo.svg" alt="RiseUp Roofing" />
        <span className="ps-header-divider" />
        <div className="ps-document-title">
          <h1>{props.title || 'Untitled proposal'}</h1>
          <p>
            <span className="ps-draft-badge">
              {props.businessStatus === 'accepted' || props.businessStatus === 'approved'
                ? 'Accepted'
                : props.businessStatus === 'sent'
                  ? 'Shared'
                  : 'Draft'}
            </span>
            <span>Revision {props.revision}</span>
            <span className="ps-save-status" role="status">
              {props.busy ? (
                <>
                  <LoaderCircle size={12} className="ps-spin" /> Working…
                </>
              ) : props.dirty ? (
                'Unsaved changes'
              ) : (
                <>
                  <Check size={12} /> Saved
                </>
              )}
            </span>
          </p>
        </div>
      </div>
      <HeaderActions props={props} />
      <div className="ps-mobile-total">
        {props.dirty ? 'Total updates on save' : formatMoney(props.total)}
      </div>
    </header>
  );
}

function HeaderActions({ props }: { props: Props }) {
  return (
    <>
      {' '}
      <div className="ps-header-actions">
        <div className="ps-undo-group">
          <button
            type="button"
            aria-label="Undo edit"
            disabled={!props.canUndo || props.busy}
            onClick={props.onUndo}
          >
            <Undo2 size={17} />
          </button>
          <button
            type="button"
            aria-label="Redo edit"
            disabled={!props.canRedo || props.busy}
            onClick={props.onRedo}
          >
            <Redo2 size={17} />
          </button>
        </div>
        <button
          type="button"
          className="ps-history-button"
          aria-label="History"
          onClick={props.onHistory}
          disabled={props.busy}
        >
          <History size={16} />
          <span>History</span>
        </button>
        <button
          type="button"
          className="ps-save-button"
          aria-label="Save"
          onClick={props.onSave}
          disabled={!props.dirty || props.busy}
        >
          <Save size={15} />
          <span>Save</span>
        </button>
        <button
          type="button"
          className="ps-export"
          aria-label="Export PDF"
          disabled={!props.ready || props.busy || props.dirty}
          onClick={props.onExport}
          title={
            props.ready && !props.dirty
              ? 'Download reviewed proposal'
              : 'Save and complete the review checks to export'
          }
        >
          <Download size={15} />
          <span>Export PDF</span>
        </button>
        {props.canShare && (
          <button
            type="button"
            className="ps-share-button"
            aria-label="Share estimate"
            disabled={!props.ready || props.busy || props.dirty}
            onClick={props.onShare}
          >
            <Share2 size={16} />
            <span>Share</span>
          </button>
        )}
      </div>
    </>
  );
}
