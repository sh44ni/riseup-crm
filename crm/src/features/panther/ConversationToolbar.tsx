import { Link } from 'react-router-dom';
import { RefreshCw } from 'lucide-react';
import { CrmSelect, type CrmSelectOption } from '@/components/common/CrmSelect';
import { OUTCOMES, panelClass, secondaryButtonClass, STATUSES } from './labels';
import type { ConversationFilters } from './api';

type FilterKey = 'outcome' | 'status' | 'days' | 'service' | 'assignee';
interface Props {
  filters: Pick<ConversationFilters, FilterKey>;
  services: string[];
  assignees: string[];
  leadId?: string;
  onChange: (key: FilterKey, value: string) => void;
  onRefresh: () => void;
  refreshing: boolean;
}
export function ConversationToolbar({
  filters,
  services,
  assignees,
  leadId,
  onChange,
  onRefresh,
  refreshing,
}: Props) {
  const controls: Array<{
    key: FilterKey;
    label: string;
    value: string;
    options: CrmSelectOption[];
  }> = [
    {
      key: 'outcome',
      label: 'Lead outcome',
      value: filters.outcome,
      options: [
        { value: '', label: 'All outcomes' },
        ...Object.entries(OUTCOMES).map(([value, meta]) => ({ value, label: meta.label })),
      ],
    },
    {
      key: 'status',
      label: 'Chat status',
      value: filters.status,
      options: [
        { value: '', label: 'All chat statuses' },
        ...Object.entries(STATUSES).map(([value, label]) => ({ value, label })),
      ],
    },
    {
      key: 'days',
      label: 'Date range',
      value: filters.days,
      options: [
        { value: '1', label: 'Past 24 hours' },
        { value: '7', label: 'Past 7 days' },
        { value: '30', label: 'Past 30 days' },
        { value: '90', label: 'Past 90 days' },
        { value: '0', label: 'All recorded history' },
      ],
    },
    {
      key: 'service',
      label: 'Service',
      value: filters.service || '',
      options: [
        { value: '', label: 'All services' },
        ...services.map((value) => ({ value, label: value })),
      ],
    },
    {
      key: 'assignee',
      label: 'Assigned representative',
      value: filters.assignee || '',
      options: [
        { value: '', label: 'All representatives' },
        ...assignees.map((value) => ({ value, label: value })),
      ],
    },
  ];
  return (
    <div className={`${panelClass} p-2.5 flex flex-wrap items-end gap-2`}>
      {controls.map((control) => (
        <CrmSelect
          key={control.key}
          className="w-full sm:w-40"
          label={control.label}
          value={control.value}
          onChange={(value) => onChange(control.key, value)}
          options={control.options}
          searchable={control.key === 'service' || control.key === 'assignee'}
        />
      ))}
      {leadId && (
        <Link to="/marketing/chats" className={secondaryButtonClass}>
          Lead #{leadId} · Clear
        </Link>
      )}
      <span className="ml-auto text-[11px] text-slate-500 dark:text-slate-400">
        Times in Pacific · updates every 15s
      </span>
      <button
        type="button"
        className={secondaryButtonClass}
        onClick={onRefresh}
        aria-label="Refresh conversations"
      >
        <RefreshCw size={13} className={refreshing ? 'animate-spin' : ''} />
      </button>
    </div>
  );
}
