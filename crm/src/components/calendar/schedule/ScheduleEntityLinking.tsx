import React, { useState, useRef, useEffect } from 'react';
import { Briefcase, Check, Search } from 'lucide-react';
import { PipelineLeadItem, RealJobItem } from './types';

interface ScheduleEntityLinkingProps {
  entityType: 'none' | 'lead' | 'job';
  selectedEntityId: string;
  entitySearch: string;
  filteredEntities: (PipelineLeadItem | RealJobItem)[];
  onEntityTypeChange: (type: 'none' | 'lead' | 'job') => void;
  onEntitySearchChange: (search: string) => void;
  onSelectEntityId: (id: string) => void;
}

export function ScheduleEntityLinking({
  entityType,
  selectedEntityId,
  entitySearch,
  filteredEntities,
  onEntityTypeChange,
  onEntitySearchChange,
  onSelectEntityId,
}: ScheduleEntityLinkingProps) {
  const [dropdownOpen, setDropdownOpen] = useState(true);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (entityType !== 'none') {
      setDropdownOpen(true);
    }
  }, [entityType]);

  useEffect(() => {
    if (!dropdownOpen || entityType === 'none') return;
    const handleOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setDropdownOpen(false);
      }
    };
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        e.stopImmediatePropagation();
        setDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('keydown', handleEsc, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('keydown', handleEsc, true);
    };
  }, [dropdownOpen, entityType]);

  return (
    <div className="modal-inner-tile p-3.5 rounded-2xl space-y-2.5">
      <div className="flex items-center justify-between">
        <label className="text-xs font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
          <Briefcase size={13} className="text-brand-600 dark:text-sky-400" />
          <span>Link to CRM Pipeline (Optional)</span>
        </label>

        <div className="flex items-center gap-1 bg-white dark:bg-white/10 p-0.5 rounded-xl border border-slate-200 dark:border-white/10">
          <button
            type="button"
            onClick={() => onEntityTypeChange('none')}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
              entityType === 'none'
                ? 'bg-slate-900 dark:bg-white dark:text-slate-900 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            None
          </button>
          <button
            type="button"
            onClick={() => onEntityTypeChange('lead')}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
              entityType === 'lead'
                ? 'bg-brand-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Lead
          </button>
          <button
            type="button"
            onClick={() => onEntityTypeChange('job')}
            className={`px-2 py-0.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all ${
              entityType === 'job'
                ? 'bg-amber-600 text-white'
                : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Job
          </button>
        </div>
      </div>

      {entityType !== 'none' && (
        <div ref={containerRef} className="relative pt-1">
          <div className="relative">
            <input
              type="text"
              value={entitySearch}
              onFocus={() => setDropdownOpen(true)}
              onChange={(e) => {
                onEntitySearchChange(e.target.value);
                setDropdownOpen(true);
              }}
              placeholder={`Search ${
                entityType === 'lead'
                  ? 'leads by client name or city'
                  : 'jobs by customer or job #'
              }`}
              className="recessed-glass-input w-full pl-8 pr-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-800 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 shadow-2xs focus:outline-none focus:border-sky-500"
            />
            <Search size={13} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
          </div>

          {dropdownOpen && filteredEntities.length > 0 && (
            <div className="absolute left-0 right-0 top-full mt-1.5 z-50 glass-popover-menu rounded-2xl p-1.5 max-h-44 overflow-y-auto space-y-1 animate-in fade-in zoom-in-95 duration-150">
              {filteredEntities.slice(0, 8).map((entity) => {
                const idStr = String(entity.id);
                const isSelected = selectedEntityId === idStr;
                const leadItem = entity as PipelineLeadItem;
                const jobItem = entity as RealJobItem;
                const displayName = leadItem.full_name || jobItem.customer_name || 'Client';
                const displaySub = leadItem.city
                  ? `${leadItem.city} • ${leadItem.service_type || 'Roofing'}`
                  : jobItem.job_number || '';

                return (
                  <button
                    key={idStr}
                    type="button"
                    onClick={() => {
                      onSelectEntityId(idStr);
                      setDropdownOpen(false);
                    }}
                    className={`w-full text-left p-2 rounded-xl text-xs font-bold border transition-all flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-sky-50 dark:bg-sky-950/50 text-brand-600 dark:text-sky-300 border-sky-300 dark:border-sky-700'
                        : 'bg-transparent text-slate-700 dark:text-slate-200 border-transparent hover:bg-slate-100/80 dark:hover:bg-white/10'
                    }`}
                  >
                    <span className="truncate flex items-center gap-1.5">
                      {isSelected && <Check size={12} className="text-brand-600 dark:text-sky-400 shrink-0" />}
                      <span className="truncate">{displayName}</span>
                    </span>
                    <span className="text-[10.5px] font-normal text-slate-500 dark:text-slate-400 shrink-0 ml-2">
                      {displaySub}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

