import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
  LayoutGrid,
  List,
  CalendarDays,
  ChevronDown,
  Search,
  Plus,
  Check,
} from 'lucide-react';
import { matchesSearch } from '@/components/common/matchesSearch';
import { DropdownSearchInput } from '@/components/common/DropdownSearchInput';

export interface DashboardToolbarProps {
  statsLoading: boolean;
  totalDeals: number;
  viewMode: 'kanban' | 'list' | 'calendar';
  onViewModeChange: (mode: 'kanban' | 'list' | 'calendar') => void;
  selectedSource: string;
  onSelectSource: (source: string) => void;
  selectedRep: string;
  onSelectRep: (rep: string) => void;
  selectedService: string;
  onSelectService: (service: string) => void;
  pipelineSearch: string;
  onSearchChange: (q: string) => void;
  canCreateLead: boolean;
  onCreateLead: () => void;
  repOptions: string[];
  sourceOptions?: string[];
  serviceOptions?: string[];
}

const DEFAULT_SOURCES = ['All Sources', 'Website', 'Manual'];
const DEFAULT_SERVICES = [
  'All Services',
  'Residential Roofing',
  'Shingle Roof',
  'Tile Roofing',
  'Roof Repair',
  'Commercial Flat',
  'Maintenance',
  'Torch Down',
];

const VIEW_MODES: Array<{ id: 'kanban' | 'list' | 'calendar'; label: string; icon: React.ComponentType<{ size?: number }> }> = [
  { id: 'kanban', label: 'Kanban', icon: LayoutGrid },
  { id: 'list', label: 'List', icon: List },
  { id: 'calendar', label: 'Calendar', icon: CalendarDays },
];

export function DashboardToolbar({
  statsLoading,
  totalDeals,
  viewMode,
  onViewModeChange,
  selectedSource,
  onSelectSource,
  selectedRep,
  onSelectRep,
  selectedService,
  onSelectService,
  pipelineSearch,
  onSearchChange,
  canCreateLead,
  onCreateLead,
  repOptions,
  sourceOptions = DEFAULT_SOURCES,
  serviceOptions = DEFAULT_SERVICES,
}: DashboardToolbarProps) {
  const [activeDropdown, setActiveDropdownRaw] = useState<'source' | 'rep' | 'service' | null>(null);
  const [filterQuery, setFilterQuery] = useState('');
  const filterDropdownRef = useRef<HTMLDivElement>(null);

  // Opening, switching or closing a menu always starts with a fresh search.
  const setActiveDropdown = useCallback((id: 'source' | 'rep' | 'service' | null) => {
    setFilterQuery('');
    setActiveDropdownRaw(id);
  }, []);

  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (filterDropdownRef.current && !filterDropdownRef.current.contains(e.target as Node)) {
        setActiveDropdown(null);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setActiveDropdown(null);
    };
    document.addEventListener('mousedown', handleOutsideClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [setActiveDropdown]);

  const filters = [
    {
      id: 'source' as const,
      ariaLabel: 'Filter by lead source',
      selected: selectedSource,
      defaultVal: 'All Sources',
      displayLabel: selectedSource,
      options: sourceOptions,
      onSelect: onSelectSource,
      widthClass: 'w-44',
      searchable: false,
    },
    {
      id: 'rep' as const,
      ariaLabel: 'Filter by sales representative',
      selected: selectedRep,
      defaultVal: 'All Reps',
      displayLabel: selectedRep.split(' ')[0],
      options: repOptions,
      onSelect: onSelectRep,
      widthClass: 'w-56',
      searchable: true,
    },
    {
      id: 'service' as const,
      ariaLabel: 'Filter by roofing service',
      selected: selectedService,
      defaultVal: 'All Services',
      displayLabel: selectedService,
      options: serviceOptions,
      onSelect: onSelectService,
      widthClass: 'w-44',
      searchable: false,
    },
  ];

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap shrink-0 mb-2">
      <div className="flex items-center gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
            Sales Pipeline
          </h2>
          <span className="inline-flex items-center gap-1.5 text-[10px] font-bold px-2.5 py-0.5 rounded-full bg-sky-100/90 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-300/80 dark:border-sky-800/60 shadow-2xs backdrop-blur-xs">
            <span className="relative flex h-1.5 w-1.5">
              <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-sky-400 opacity-75" />
              <span className="relative inline-flex rounded-full h-1.5 w-1.5 bg-sky-500" />
            </span>
            {statsLoading ? (
              <span className="inline-block w-8 h-3 bg-sky-200/60 animate-pulse rounded" />
            ) : (
              `${totalDeals} Deals`
            )}
          </span>
        </div>

        <div className="flex items-center p-0.5 rounded-xl bg-white/75 dark:bg-slate-900/70 border border-slate-200/90 dark:border-white/10 backdrop-blur-md shadow-xs">
          {VIEW_MODES.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => onViewModeChange(id)}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-lg text-xs font-bold transition-all duration-200 cursor-pointer ${
                viewMode === id
                  ? 'bg-gradient-to-r from-sky-600 to-sky-500 text-white shadow-sm shadow-sky-500/25 scale-[1.02]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100/80 dark:hover:bg-slate-800/60'
              }`}
            >
              <Icon size={12} />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      <div ref={filterDropdownRef} className="flex items-center gap-2">
        {filters.map((f) => {
          const isOpen = activeDropdown === f.id;
          const isFiltered = f.selected !== f.defaultVal;
          return (
            <div key={f.id} className="relative">
              <button
                type="button"
                aria-label={f.ariaLabel}
                aria-expanded={isOpen}
                onClick={() => setActiveDropdown(isOpen ? null : f.id)}
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition-all cursor-pointer shadow-2xs ${
                  isFiltered
                    ? 'bg-sky-50/90 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 border border-sky-300/80 dark:border-sky-800/60 font-bold shadow-xs'
                    : 'liquid-glass-btn text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <span className="truncate max-w-[84px]">{f.displayLabel}</span>
                <ChevronDown
                  size={11}
                  className={`opacity-60 transition-transform duration-150 ${
                    isOpen ? 'rotate-180 text-sky-600' : ''
                  }`}
                />
              </button>

              {isOpen && (() => {
                const visibleOptions =
                  f.searchable && filterQuery.trim()
                    ? f.options.filter((opt) => opt === f.defaultVal || matchesSearch(opt, filterQuery))
                    : f.options;
                const pick = (opt: string) => {
                  f.onSelect(opt);
                  setActiveDropdown(null);
                };
                return (
                <div className={`absolute top-full left-0 mt-1 ${f.widthClass} rounded-xl glass-popover-menu p-1 z-50 animate-in fade-in zoom-in-95 duration-150`}>
                  {f.searchable && (
                    <DropdownSearchInput
                      value={filterQuery}
                      onChange={setFilterQuery}
                      placeholder="Search reps..."
                      onEnter={() => {
                        const firstMatch = visibleOptions.find((o) => o !== f.defaultVal);
                        if (firstMatch) pick(firstMatch);
                      }}
                    />
                  )}
                  <div className="max-h-64 overflow-y-auto space-y-0.5">
                  {visibleOptions.map((opt) => {
                    const isSelected = f.selected === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => pick(opt)}
                        className={`w-full px-2 py-1.5 rounded-lg text-left text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-600 dark:text-sky-300 font-bold'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100/80 dark:hover:bg-slate-800/80 font-medium'
                        }`}
                      >
                        <span className="truncate">{opt}</span>
                        {isSelected && <Check size={11} className="text-sky-600 dark:text-sky-400 shrink-0" />}
                      </button>
                    );
                  })}
                  {f.searchable && filterQuery.trim() && !visibleOptions.some((o) => o !== f.defaultVal) && (
                    <div className="px-2 py-2 text-center text-[11px] text-slate-400 dark:text-slate-500">
                      No matching reps
                    </div>
                  )}
                  </div>
                </div>
                );
              })()}
            </div>
          );
        })}

        <div className="relative w-36">
          <Search size={12} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 dark:text-slate-500" />
          <input
            type="text"
            placeholder="Search pipeline..."
            value={pipelineSearch}
            onChange={(e) => onSearchChange(e.target.value)}
            className="w-full pl-7 pr-2.5 py-1 rounded-lg liquid-glass-input text-[11px] text-slate-800 dark:text-slate-100 placeholder-slate-400 dark:placeholder-slate-500 transition-all"
          />
        </div>

        {canCreateLead && (
          <button
            type="button"
            onClick={onCreateLead}
            className="btn-sheen-sweep flex items-center gap-1 px-3.5 py-1 rounded-xl bg-gradient-to-r from-sky-600 via-sky-500 to-cyan-500 text-white text-[11px] font-bold shadow-[0_3px_12px_rgba(2,132,199,0.32)] hover:shadow-[0_6px_20px_rgba(2,132,199,0.45)] border border-sky-300/50 hover:-translate-y-0.5 active:translate-y-0 active:scale-[0.98] transition-all duration-200 cursor-pointer"
          >
            <Plus size={13} className="stroke-[2.5]" />
            <span>New Lead</span>
          </button>
        )}
      </div>
    </div>
  );
}
