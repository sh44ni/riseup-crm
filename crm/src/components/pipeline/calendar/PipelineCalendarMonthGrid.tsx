import React from 'react';
import { Check } from 'lucide-react';
import { EnrichedDeal } from '../pipelineTypes';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { UnifiedCalendarItem } from './calendarViewTypes';

interface CalendarGridCell {
  dayNumber: number;
  isCurrentMonth: boolean;
  month: number;
  year: number;
}

interface PipelineCalendarMonthGridProps {
  cells: CalendarGridCell[];
  itemsByDay: Record<number, UnifiedCalendarItem[]>;
  activeDay: number;
  realTodayDay: number;
  isViewingCurrentMonth: boolean;
  onSelectDay: (day: number) => void;
  onSelectDeal: (deal: EnrichedDeal) => void;
  onEditOperation: (evt: TeamOperationEvent) => void;
}

export function PipelineCalendarMonthGrid({
  cells,
  itemsByDay,
  activeDay,
  realTodayDay,
  isViewingCurrentMonth,
  onSelectDay,
  onSelectDeal,
  onEditOperation,
}: PipelineCalendarMonthGridProps) {
  return (
    <>
      <div className="grid grid-cols-7 gap-1.5 text-center text-[10px] font-black text-slate-500 dark:text-slate-400 uppercase tracking-wider py-1 border-b border-slate-200/70 dark:border-white/10">
        <div>Sun</div><div>Mon</div><div>Tue</div><div>Wed</div><div>Thu</div><div>Fri</div><div>Sat</div>
      </div>

      <div className="grid grid-cols-7 gap-1.5">
        {cells.map((cell, idx) => {
          const dayItems = cell.isCurrentMonth ? itemsByDay[cell.dayNumber] || [] : [];
          const isToday =
            cell.isCurrentMonth && isViewingCurrentMonth && cell.dayNumber === realTodayDay;
          const isSelected = cell.isCurrentMonth && cell.dayNumber === activeDay;

          return (
            <div
              key={idx}
              onClick={() => {
                if (cell.isCurrentMonth) onSelectDay(cell.dayNumber);
              }}
              className={`min-h-[104px] p-1.5 rounded-xl border transition-all flex flex-col justify-between cursor-pointer ${
                !cell.isCurrentMonth
                  ? 'bg-white/20 dark:bg-slate-900/20 border-slate-200/40 dark:border-white/5 opacity-40 select-none'
                  : isToday
                  ? 'ring-2 ring-sky-600 bg-sky-50/80 dark:bg-sky-950/40 shadow-sm border-sky-300 dark:border-sky-500/50'
                  : isSelected
                  ? 'bg-white/95 dark:bg-slate-800/90 border-sky-600 dark:border-sky-400 shadow-xs'
                  : 'liquid-glass-tile border-white/70 dark:border-white/10 hover:border-sky-300 dark:hover:border-sky-400 hover:shadow-2xs'
              }`}
            >
              <div className="flex items-center justify-between leading-none">
                <span
                  className={`text-[11px] font-black ${
                    isToday
                      ? 'text-sky-600 dark:text-sky-400'
                      : isSelected
                      ? 'text-sky-700 dark:text-sky-300'
                      : cell.isCurrentMonth
                      ? 'text-slate-700 dark:text-slate-300'
                      : 'text-slate-400 dark:text-slate-600'
                  }`}
                >
                  {cell.dayNumber}
                </span>

                {isToday && (
                  <span className="text-[7.5px] font-black px-1 py-0.5 rounded bg-sky-600 text-white tracking-wider">
                    TODAY
                  </span>
                )}

                {cell.isCurrentMonth && dayItems.length > 0 && !isToday && (
                  <span className="text-[8px] font-bold px-1.5 py-0.2 rounded-full bg-sky-100/90 dark:bg-slate-800 text-sky-700 dark:text-sky-300">
                    {dayItems.length}
                  </span>
                )}
              </div>

              <div className="space-y-1 my-1 overflow-hidden">
                {dayItems.slice(0, 2).map((item) => (
                  <div
                    key={item.id}
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDay(cell.dayNumber);
                      if (item.deal) {
                        onSelectDeal(item.deal);
                      } else if (item.operation) {
                        onEditOperation(item.operation);
                      }
                    }}
                    style={{
                      borderLeftColor: item.accentColor,
                      borderLeftWidth: '2.5px',
                    }}
                    className={`p-1 rounded bg-white/95 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 border border-slate-200/60 dark:border-white/10 shadow-2xs hover:scale-[1.02] transition-all flex items-center justify-between gap-1 group/chip ${
                      item.completed ? 'opacity-65 line-through' : ''
                    }`}
                    title={`${item.timeSlot}: ${item.title} (${item.badgeLabel})`}
                  >
                    <div className="truncate text-[9.5px] font-bold text-slate-800 dark:text-slate-200 group-hover/chip:text-sky-600 dark:group-hover/chip:text-sky-400 flex items-center gap-1">
                      {item.completed && <Check size={8} className="text-emerald-500 shrink-0" />}
                      <span className="truncate">{item.title}</span>
                    </div>
                    <span className="text-[7.5px] font-semibold text-slate-400 dark:text-slate-500 shrink-0">
                      {item.timeSlot.replace(' ', '')}
                    </span>
                  </div>
                ))}

                {dayItems.length > 2 && (
                  <div
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectDay(cell.dayNumber);
                    }}
                    className="text-[8.5px] font-bold text-sky-600 dark:text-sky-400 hover:underline px-0.5 cursor-pointer truncate"
                  >
                    +{dayItems.length - 2} more scheduled...
                  </div>
                )}
              </div>

              <div className="flex items-center gap-0.5 h-1">
                {dayItems.slice(0, 4).map((d, i) => (
                  <div
                    key={i}
                    style={{ backgroundColor: d.accentColor }}
                    className="w-1.5 h-1.5 rounded-full shrink-0"
                  />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}
