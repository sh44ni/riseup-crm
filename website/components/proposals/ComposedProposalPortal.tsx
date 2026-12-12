"use client";

import { useEffect, useState } from "react";
import { ProposalDocumentFrame } from "./ProposalDocumentFrame";
import "./proposal-portal.css";

interface Selection {
  offerId: string;
  addonServiceIds: string[];
}
interface Quote {
  selection: Selection;
  offerTitle: string;
  totalCents: number;
  payments: {
    id: string;
    title: string;
    trigger: string;
    amountCents: number;
  }[];
  services: { id: string; title: string }[];
}
export interface ComposedProposal {
  documentType: "composed-proposal";
  estimateNumber: string;
  revision: number;
  status: string;
  customerName: string;
  customerAddress: string;
  companyName: string;
  companyPhone: string;
  title: string;
  offers: {
    id: string;
    title: string;
    totalCents: number | null;
    available: boolean;
    includedServices: string[];
    addons: { id: string; title: string }[];
  }[];
  selected: Quote;
  pageCount: number;
  documentUrl: string;
  pdfUrl: string;
  signatureName: string | null;
  acceptedAt: string | null;
  canAccept: boolean;
}
const money = (cents: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(cents / 100);

export function ComposedProposalPortal({
  initial,
  token,
}: {
  initial: ComposedProposal;
  token: string;
}) {
  const [proposal, setProposal] = useState(initial);
  const [selection, setSelection] = useState(initial.selected.selection);
  const [quote, setQuote] = useState<Quote | null>(initial.selected);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [signature, setSignature] = useState("");
  const [agreed, setAgreed] = useState(false);
  const current = JSON.stringify(selection);
  const quoted = quote && JSON.stringify(quote.selection) === current;
  useEffect(() => {
    if (!proposal.canAccept) return;
    const controller = new AbortController();
    fetch(`/api/proposal/${encodeURIComponent(token)}/selection`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: current,
      signal: controller.signal,
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(
            data.detail || "The selected terms need company review.",
          );
        if (!controller.signal.aborted) setQuote(data);
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setQuote(null);
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to calculate this selection.",
          );
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [current, token, proposal.canAccept]);
  function changeSelection(value: Selection) {
    setSelection(value);
    setLoading(true);
    setError("");
    setAgreed(false);
  }
  async function accept(event: React.FormEvent) {
    event.preventDefault();
    if (!quoted || !agreed || !signature.trim() || sending) return;
    setSending(true);
    setError("");
    try {
      const response = await fetch(
        `/api/proposal/${encodeURIComponent(token)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            signatureName: signature.trim(),
            agreed,
            selection,
          }),
        },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.detail || "Unable to accept. Please try again.");
      const refreshed = await fetch(
        `/api/proposal/${encodeURIComponent(token)}`,
        { cache: "no-store" },
      );
      if (!refreshed.ok)
        throw new Error("Acceptance was saved. Reload to view the receipt.");
      setProposal((await refreshed.json()).proposal);
    } catch (cause: unknown) {
      setError(cause instanceof Error ? cause.message : "Unable to accept.");
    } finally {
      setSending(false);
    }
  }
  const offer = proposal.offers.find((item) => item.id === selection.offerId);
  return (
    <main className="rp-portal">
      <header className="rp-heading">
        <p>
          {proposal.companyName} · {proposal.estimateNumber} · Revision{" "}
          {proposal.revision}
        </p>
        <h1>{proposal.title}</h1>
        <p>
          Prepared for {proposal.customerName} · {proposal.customerAddress}
        </p>
        <a href={proposal.pdfUrl}>Download original proposal PDF</a>
      </header>
      <div className="rp-columns">
        <section
          className="rp-document"
          aria-label="Original proposal document"
        >
          <ProposalDocumentFrame url={proposal.documentUrl} />
          <p>
            {proposal.pageCount} pages. The original document remains available
            after acceptance.
          </p>
        </section>
        <section className="rp-review" aria-label="Review your selection">
          {(proposal.status === "superseded" || proposal.status === "unavailable") && (
            <p role="status">
              This estimate is no longer available for acceptance. Contact {proposal.companyName}{" "}
              for the current agreement.
            </p>
          )}
          {proposal.status === "accepted" ? (
            <Accepted proposal={proposal} />
          ) : (
            <>
              <h2>Choose your scope</h2>
              <fieldset disabled={!proposal.canAccept || sending}>
                <legend>Proposal options</legend>
                {proposal.offers.map((item) => (
                  <label className="rp-option" key={item.id}>
                    <input
                      type="radio"
                      name="offer"
                      value={item.id}
                      checked={selection.offerId === item.id}
                      onChange={() =>
                        changeSelection({
                          offerId: item.id,
                          addonServiceIds: [],
                        })
                      }
                    />
                    <span>
                      <strong>{item.title}</strong>
                      <small>{item.includedServices.join(" · ")}</small>
                      <span>
                        {item.totalCents === null
                          ? "Price needs review"
                          : money(item.totalCents)}
                      </span>
                    </span>
                  </label>
                ))}
                {!!offer?.addons.length && <h3>Optional additions</h3>}
                {offer?.addons.map((item) => (
                  <label className="rp-option" key={item.id}>
                    <input
                      type="checkbox"
                      checked={selection.addonServiceIds.includes(item.id)}
                      onChange={(event) =>
                        changeSelection({
                          ...selection,
                          addonServiceIds: event.target.checked
                            ? [...selection.addonServiceIds, item.id]
                            : selection.addonServiceIds.filter(
                                (id) => id !== item.id,
                              ),
                        })
                      }
                    />
                    <span>{item.title}</span>
                  </label>
                ))}
              </fieldset>
              {loading && <p role="status">Calculating your selection…</p>}
              {quoted && quote && <QuoteSummary quote={quote} />}
              <form
                onSubmit={(event) => {
                  void accept(event);
                }}
              >
                <fieldset
                  disabled={
                    !proposal.canAccept || sending || !quoted || loading
                  }
                >
                  <legend>Review and accept</legend>
                  <label className="rp-agreement">
                    <input
                      type="checkbox"
                      checked={agreed}
                      onChange={(event) => setAgreed(event.target.checked)}
                      required
                    />
                    I have reviewed the original proposal, my selected scope,
                    warranties, terms and payment schedule, and agree to this
                    selection.
                  </label>
                  <label>
                    Full legal name
                    <input
                      className="rp-signature"
                      value={signature}
                      onChange={(event) => setSignature(event.target.value)}
                      autoComplete="name"
                      required
                      maxLength={300}
                    />
                  </label>
                  <button type="submit" disabled={!agreed || !signature.trim()}>
                    {sending
                      ? "Saving acceptance…"
                      : "Accept selected proposal"}
                  </button>
                </fieldset>
              </form>
            </>
          )}
          {error && (
            <p className="rp-error" role="alert">
              {error}
            </p>
          )}
          {proposal.companyPhone && (
            <p>
              Questions?{" "}
              <a href={`tel:${proposal.companyPhone.replace(/[^+\d]/g, "")}`}>
                {proposal.companyPhone}
              </a>
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function QuoteSummary({ quote }: { quote: Quote }) {
  return (
    <div className="rp-summary">
      <h2>{quote.offerTitle}</h2>
      <p className="rp-total">{money(quote.totalCents)}</p>
      <ul>
        {quote.services.map((service) => (
          <li key={service.id}>{service.title}</li>
        ))}
      </ul>
      <h3>Payment schedule</h3>
      <dl>
        {quote.payments.map((item) => (
          <div key={item.id}>
            <dt>
              {item.title}
              <small>{item.trigger}</small>
            </dt>
            <dd>{money(item.amountCents)}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
function Accepted({ proposal }: { proposal: ComposedProposal }) {
  return (
    <div role="status">
      <h2>Proposal accepted</h2>
      <p>Signed by {proposal.signatureName}.</p>
      {proposal.acceptedAt && (
        <p>{new Date(proposal.acceptedAt).toLocaleString()}</p>
      )}
      <QuoteSummary quote={proposal.selected} />
    </div>
  );
}
