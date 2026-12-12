import { useEffect, useState } from 'react';
import { Calendar, Check, Loader2, Search, User } from 'lucide-react';
import { api } from '@/lib/api';
import { CrmDatePicker } from '@/components/common/CrmDatePicker';
import { formatPersonName, formatStreetAddress, formatCityName } from '@/utils/formatters';
import { referenceInput, referenceLabel } from './referenceFormStyles';
import type { ReferenceProposal } from './referenceTypes';

interface Lead {
  id: number | string;
  client_id?: number | string | null;
  full_name?: string;
  name?: string;
  email?: string;
  phone?: string;
  address?: string;
  city?: string;
  zip?: string;
  status?: string;
  pipeline_stage?: string;
  client_360_address?: string;
  client_360_city?: string;
  client_360_zip?: string;
}

export function ReferenceClientStep({
  data,
  onChange,
  onDateChange,
}: {
  data: ReferenceProposal;
  onChange: (client: ReferenceProposal['client']) => void;
  onDateChange: (date: string) => void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    if (!query.trim()) {
      setResults([]);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const response = await api.request<{ leads: Lead[] }>(
          `/admin/leads?search=${encodeURIComponent(query)}&limit=25`,
        );
        if (active) {
          setResults(
            response.leads.filter(
              (lead) => lead.status !== 'lost' && lead.pipeline_stage !== 'closed_lost',
            ),
          );
          setError('');
        }
      } catch (err) {
        if (active) setError(err instanceof Error ? err.message : 'Could not search clients');
      } finally {
        if (active) setLoading(false);
      }
    }, 300);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [query]);
  const select = (lead: Lead) => {
    onChange({
      ...data.client,
      name: formatPersonName(lead.full_name || lead.name || ''),
      leadId: String(lead.id),
      clientId: lead.client_id ? String(lead.client_id) : '',
      email: lead.email ?? '',
      phone: lead.phone ?? '',
      property: formatStreetAddress(lead.client_360_address || lead.address || ''),
      city: [
        formatCityName(lead.client_360_city || lead.city || ''),
        lead.client_360_zip || lead.zip || '',
      ]
        .filter(Boolean)
        .join(' '),
    });
    setQuery('');
  };
  const fields = [
    ['name', 'Name', 'text'],
    ['email', 'Email', 'email'],
    ['phone', 'Phone', 'tel'],
    ['property', 'Property address', 'text'],
    ['city', 'City, state & ZIP', 'text'],
  ] as const;
  return (
    <div className="space-y-6">
      <div className="space-y-2">
        <span className={`${referenceLabel} flex items-center gap-1.5`}>
          <Calendar size={14} />
          Proposal Date
        </span>
        <CrmDatePicker
          value={data.proposalDate}
          onChange={onDateChange}
          placeholder="Select proposal date..."
        />
      </div>
      <div className="space-y-4">
        <h3 className="text-sm font-bold border-b border-slate-200/70 dark:border-white/10 pb-2">
          Client Details
        </h3>
        <label className="block space-y-2">
          <span className={`${referenceLabel} flex gap-1.5 items-center`}>
            <Search size={14} />
            Find an existing client or lead
          </span>
          <input
            type="search"
            className={referenceInput}
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, phone or email"
          />
        </label>
        {query.trim() && (
          <div className="rounded-xl border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white dark:bg-slate-900">
            {loading ? (
              <p role="status" className="p-3 text-xs text-slate-500 flex gap-2">
                <Loader2 size={14} className="animate-spin" />
                Searching...
              </p>
            ) : error ? (
              <p role="alert" className="p-3 text-xs text-rose-600">
                {error}
              </p>
            ) : results.length ? (
              <ul aria-label="Client search results" className="max-h-56 overflow-auto">
                {results.map((lead) => (
                  <li key={lead.id}>
                    <button
                      type="button"
                      className="w-full text-left p-3 hover:bg-slate-50 dark:hover:bg-white/5 border-b border-slate-100 dark:border-white/5"
                      onClick={() => select(lead)}
                    >
                      <span className="font-bold text-sm block">{lead.full_name || lead.name}</span>
                      <span className="text-xs text-slate-500">
                        {[lead.phone, lead.client_360_address || lead.address]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="p-3 text-xs text-slate-500">
                No matching clients. You can enter the details below.
              </p>
            )}
          </div>
        )}
        {data.client.leadId && (
          <div className="rounded-xl bg-sky-50/70 dark:bg-sky-950/30 border border-sky-100 dark:border-sky-800/50 p-3 flex items-center gap-2 text-xs">
            <Check size={15} className="text-sky-600" />
            <span className="flex-1 font-semibold">
              Linked to {data.client.name || 'selected client'}
            </span>
            <button
              type="button"
              className="text-sky-700 dark:text-sky-300 font-bold"
              onClick={() => onChange({ ...data.client, leadId: '', clientId: '' })}
            >
              Unlink
            </button>
          </div>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {fields.map(([key, label, type]) => (
            <label key={key} className={`space-y-1.5 ${key === 'property' ? 'sm:col-span-2' : ''}`}>
              <span className={referenceLabel}>{label}</span>
              <input
                type={type}
                className={referenceInput}
                value={data.client[key]}
                onChange={(event) => onChange({ ...data.client, [key]: event.target.value })}
              />
            </label>
          ))}
        </div>
        <p className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
          <User size={13} />
          These details appear in the proposal.
        </p>
      </div>
    </div>
  );
}
