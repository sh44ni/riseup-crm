import { useEffect, useState } from 'react';
import { ArrowLeft, ArrowRight, Search, UserRound, FileText } from 'lucide-react';
import { CreateLeadModal } from '../../pipeline/CreateLeadModal';
import { httpClient } from '../../../shared/api/client';
import type { StudioPrefill } from '../reference/referenceTypes';

interface CustomerLead {
  id: number;
  kind?: 'client' | 'lead';
  client_id?: number | null;
  full_name?: string;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  client_360_address?: string;
  client_360_city?: string;
  status?: string;
  pipeline_stage?: string;
}

export function EstimateCustomerPicker({
  initial,
  onSelect,
  onClose,
  canCreateCustomer = false,
}: {
  initial?: StudioPrefill;
  onSelect: (value: StudioPrefill) => void;
  onClose: () => void;
  canCreateCustomer?: boolean;
}) {
  const [query, setQuery] = useState('');
  const [createOpen, setCreateOpen] = useState(false);
  const [refresh, setRefresh] = useState(0);
  const [selected, setSelected] = useState<StudioPrefill | null>(
    initial?.clientId || initial?.leadId ? initial : null,
  );
  const { results, loading, error } = useCustomerSearch(query, refresh);
  return (
    <section className="ps-ai-intake max-w-3xl mx-auto py-6 space-y-6">
      <button type="button" className="inline-flex items-center gap-2 text-sm" onClick={onClose}>
        <ArrowLeft size={16} /> Estimates
      </button>
      <div className="ps-intake-card light-glass-panel rounded-2xl p-8 space-y-5">
        <CustomerPickerHeading />
        <CustomerSearch
          query={query}
          setQuery={setQuery}
          results={results}
          loading={loading}
          error={error}
          selected={selected}
          setSelected={setSelected}
        />
        {selected && <SelectedCustomer value={selected} />}
        <div className="flex flex-wrap items-center justify-between gap-3">
          {canCreateCustomer && (
            <button
              type="button"
              onClick={() => {
                setCreateOpen(true);
              }}
              className="text-sm text-brand-700 dark:text-brand-200 underline"
            >
              Create a customer in CRM
            </button>
          )}
          <button
            type="button"
            disabled={!selected}
            onClick={() => {
              if (selected) onSelect(selected);
            }}
            className="inline-flex items-center gap-2 rounded-xl px-5 py-3 bg-brand-700 text-white text-sm font-semibold disabled:opacity-40"
          >
            Prepare estimate <ArrowRight size={16} />
          </button>
        </div>
      </div>
      {createOpen && (
        <CreateLeadModal
          isOpen={createOpen}
          onClose={() => {
            setCreateOpen(false);
          }}
          onSubmitLead={(lead) => {
            setQuery(lead.name);
            setRefresh((value) => value + 1);
            setCreateOpen(false);
          }}
        />
      )}
    </section>
  );
}

function useCustomerSearch(query: string, refresh: number) {
  const [results, setResults] = useState<CustomerLead[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    setLoading(true);
    const timer = setTimeout(() => {
      void Promise.allSettled([
        httpClient.request<{ leads: CustomerLead[] }>(
          `/admin/leads?search=${encodeURIComponent(query)}&limit=25`,
        ),
        httpClient.request<{ clients: CustomerLead[] }>(
          `/admin/clients?search=${encodeURIComponent(query)}&limit=25`,
        ),
      ]).then(([leads, clients]) => {
        if (!active) return;
        if (leads.status === 'rejected' && clients.status === 'rejected') {
          setError('Customer search failed. Check your access and try again.');
          setResults([]);
        } else {
          const clientRows =
            clients.status === 'fulfilled'
              ? clients.value.clients.map((c) => ({ ...c, kind: 'client' as const }))
              : [];
          const clientIds = new Set(clientRows.map((c) => c.id));
          const leadRows =
            leads.status === 'fulfilled'
              ? leads.value.leads
                  .filter(
                    (l) =>
                      l.status !== 'lost' &&
                      l.pipeline_stage !== 'closed_lost' &&
                      !clientIds.has(l.client_id ?? -1),
                  )
                  .map((l) => ({ ...l, kind: 'lead' as const }))
              : [];
          setResults([...clientRows, ...leadRows]);
          setError('');
        }
        setLoading(false);
      });
    }, 250);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query, refresh]);
  return { results, loading, error };
}

function CustomerPickerHeading() {
  return (
    <div className="ps-intake-heading flex items-center gap-4">
      <FileText size={22} className="ps-intake-document-icon" />
      <div>
        <h1 className="text-xl font-bold">Who are we preparing this estimate for?</h1>
        <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
          Choose a customer, then add the job brief, instructions and materials.
        </p>
      </div>
    </div>
  );
}

interface SearchProps {
  query: string;
  setQuery: (query: string) => void;
  results: CustomerLead[];
  loading: boolean;
  error: string;
  selected: StudioPrefill | null;
  setSelected: (value: StudioPrefill) => void;
}
function CustomerSearch({
  query,
  setQuery,
  results,
  loading,
  error,
  selected,
  setSelected,
}: SearchProps) {
  return (
    <>
      {' '}
      <label className="block space-y-2">
        <span className="text-sm font-semibold">Find a customer or lead</span>
        <span className="flex gap-2 items-center recessed-glass-input rounded-xl px-3">
          <Search size={17} aria-hidden="true" />
          <input
            type="search"
            className="w-full bg-transparent py-3 outline-none"
            placeholder="Name, phone or email"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
            }}
          />
        </span>
      </label>
      {loading ? (
        <p role="status" className="text-sm">
          Finding customers…
        </p>
      ) : error ? (
        <p role="alert" className="text-sm text-rose-600 dark:text-rose-300">
          {error}
        </p>
      ) : (
        <CustomerResults results={results} selected={selected} setSelected={setSelected} />
      )}
    </>
  );
}
function CustomerResults({
  results,
  selected,
  setSelected,
}: Pick<SearchProps, 'results' | 'selected' | 'setSelected'>) {
  return (
    <ul
      aria-label="Customer search results"
      className="max-h-72 overflow-auto divide-y divide-slate-200/60 dark:divide-white/10"
    >
      {results.map((lead) => (
        <li key={`${lead.kind || 'lead'}-${String(lead.id)}`}>
          <button
            type="button"
            className="w-full p-3 rounded-lg text-left hover:bg-brand-50 dark:hover:bg-white/5 focus-visible:outline-2 focus-visible:outline-brand-600"
            aria-pressed={
              lead.kind === 'client'
                ? selected?.clientId === String(lead.id)
                : selected?.leadId === String(lead.id)
            }
            onClick={() => {
              setSelected(customerPrefill(lead));
            }}
          >
            <span className="font-semibold block">{lead.full_name || lead.name || 'Customer'}</span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {[lead.client_360_address || lead.address, lead.email, lead.phone]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </button>
        </li>
      ))}
      {!results.length && <li className="py-3 text-sm text-slate-500">No matching customers.</li>}
    </ul>
  );
}
function customerPrefill(lead: CustomerLead): StudioPrefill {
  return {
    leadId: lead.kind === 'client' ? undefined : String(lead.id),
    clientId:
      lead.kind === 'client'
        ? String(lead.id)
        : lead.client_id
          ? String(lead.client_id)
          : undefined,
    clientName: lead.full_name || lead.name || '',
    email: lead.email || '',
    phone: lead.phone || '',
    address: lead.client_360_address || lead.address || '',
    city: lead.client_360_city || lead.city || '',
  };
}

function SelectedCustomer({ value }: { value: StudioPrefill }) {
  return (
    <div className="ps-intake-selected rounded-xl border border-brand-200 dark:border-brand-800 p-4 space-y-1">
      <span className="ps-ai-eyebrow">
        <UserRound size={12} /> YOUR CUSTOMER
      </span>
      <p className="font-semibold">{value.clientName || 'Selected CRM customer'}</p>
      <p className="text-sm text-slate-500 dark:text-slate-400">
        {[value.address, value.city, value.email].filter(Boolean).join(' · ')}
      </p>
    </div>
  );
}
