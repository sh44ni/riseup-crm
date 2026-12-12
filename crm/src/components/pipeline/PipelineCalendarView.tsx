import React, { useState, useMemo } from 'react';
import { ChevronLeft, ChevronRight, Calendar as CalendarIcon, Plus } from 'lucide-react';
import { ColumnData, EnrichedDeal, enrichDeals } from './pipelineTypes';
import { useAuth } from '@/context/AuthContext';
import { CrmSelect } from '@/components/common/CrmSelect';
import { useCalendarEvents, useRegisteredUsers } from '@/lib/calendarStore';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { ScheduleOperationModal } from '@/components/calendar/ScheduleOperationModal';
import {
  UnifiedCalendarItem,
  MONTH_NAMES,
  daysInMonth,
  firstDayOfWeek,
  buildUnifiedCalendarItems,
} from './calendar/calendarViewTypes';
import { PipelineCalendarMonthGrid } from './calendar/PipelineCalendarMonthGrid';
import { PipelineCalendarDayDrawer } from './calendar/PipelineCalendarDayDrawer';
import { PipelineCalendarAgenda } from './calendar/PipelineCalendarAgenda';

interface PipelineCalendarViewProps {
  columns: ColumnData[];
  pipelineSearch: string;
  onSelectDeal: (deal: EnrichedDeal) => void;
  getServiceBadgeClass: (color: string) => string;
}

export function PipelineCalendarView({
  columns,
  pipelineSearch,
  onSelectDeal,
  getServiceBadgeClass,
}: PipelineCalendarViewProps) {
  const { can } = useAuth();
  const canViewFinances = can('finances.view');
  const { events: calendarEvents, addEvent, updateEvent, deleteEvent, toggleEventStatus } = useCalendarEvents();
  const { users: teamMembers } = useRegisteredUsers();

  const realNow = useMemo(() => new Date(), []);
  const realTodayDay = realNow.getDate();
  const realTodayMonth = realNow.getMonth();
  const realTodayYear = realNow.getFullYear();

  const [viewYear, setViewYear] = useState(realTodayYear);
  const [viewMonth, setViewMonth] = useState(realTodayMonth);
  const [activeDay, setActiveDay] = useState<number>(realTodayDay);
  const [calendarMode, setCalendarMode] = useState<'month' | 'agenda'>('month');
  const [selectedStageFilter, setSelectedStageFilter] = useState<string>('all');
  const [showScheduleModal, setShowScheduleModal] = useState(false);
  const [editingOperation, setEditingOperation] = useState<TeamOperationEvent | null>(null);

  const allDeals = useMemo(() => enrichDeals(columns), [columns]);
  const unscheduledDealsCount = useMemo(() => allDeals.filter((d) => !d.isScheduled).length, [allDeals]);
  const unifiedItems = useMemo(
    () => buildUnifiedCalendarItems(allDeals, calendarEvents, getServiceBadgeClass),
    [allDeals, calendarEvents, getServiceBadgeClass]
  );

  const filteredItems = useMemo(() => {
    let list = unifiedItems;
    if (selectedStageFilter === 'operations') {
      list = list.filter((item) => item.kind === 'operation');
    } else if (selectedStageFilter !== 'all') {
      list = list.filter((item) => item.stageId === selectedStageFilter);
    }
    if (pipelineSearch.trim()) {
      const q = pipelineSearch.toLowerCase();
      list = list.filter(
        (item) =>
          item.title.toLowerCase().includes(q) ||
          item.subtitle.toLowerCase().includes(q) ||
          item.location.toLowerCase().includes(q) ||
          item.badgeLabel.toLowerCase().includes(q) ||
          Boolean(item.assignedToName?.toLowerCase().includes(q))
      );
    }
    return list;
  }, [unifiedItems, selectedStageFilter, pipelineSearch]);

  const itemsByDay = useMemo(() => {
    const map: Record<number, UnifiedCalendarItem[]> = {};
    for (let d = 1; d <= 31; d++) map[d] = [];
    filteredItems.forEach((item) => {
      if (item.month === viewMonth && item.year === viewYear && map[item.dayNumber]) {
        map[item.dayNumber].push(item);
      }
    });
    return map;
  }, [filteredItems, viewMonth, viewYear]);

  const monthItemsCount = useMemo(
    () => filteredItems.filter((i) => i.month === viewMonth && i.year === viewYear).length,
    [filteredItems, viewMonth, viewYear]
  );

  const calendarCells = useMemo(() => {
    const cells: Array<{ dayNumber: number; isCurrentMonth: boolean; month: number; year: number }> = [];
    const totalDays = daysInMonth(viewYear, viewMonth);
    const startDow = firstDayOfWeek(viewYear, viewMonth);
    if (startDow > 0) {
      const prevMonth = viewMonth === 0 ? 11 : viewMonth - 1;
      const prevYear = viewMonth === 0 ? viewYear - 1 : viewYear;
      const prevTotal = daysInMonth(prevYear, prevMonth);
      for (let i = startDow - 1; i >= 0; i--) {
        cells.push({ dayNumber: prevTotal - i, isCurrentMonth: false, month: prevMonth, year: prevYear });
      }
    }
    for (let d = 1; d <= totalDays; d++) {
      cells.push({ dayNumber: d, isCurrentMonth: true, month: viewMonth, year: viewYear });
    }
    const nextMonth = viewMonth === 11 ? 0 : viewMonth + 1;
    const nextYear = viewMonth === 11 ? viewYear + 1 : viewYear;
    let trailing = 1;
    while (cells.length % 7 !== 0) {
      cells.push({ dayNumber: trailing++, isCurrentMonth: false, month: nextMonth, year: nextYear });
    }
    return cells;
  }, [viewMonth, viewYear]);

  const isViewingCurrentMonth = viewMonth === realTodayMonth && viewYear === realTodayYear;
  const activeDayItems = itemsByDay[activeDay] || [];

  const goToPrevMonth = () => {
    if (viewMonth === 0) { setViewMonth(11); setViewYear((y) => y - 1); } else { setViewMonth((m) => m - 1); }
    setActiveDay(1);
  };
  const goToNextMonth = () => {
    if (viewMonth === 11) { setViewMonth(0); setViewYear((y) => y + 1); } else { setViewMonth((m) => m + 1); }
    setActiveDay(1);
  };
  const goToToday = () => { setViewMonth(realTodayMonth); setViewYear(realTodayYear); setActiveDay(realTodayDay); };
  const handleOpenNewOperation = () => { setEditingOperation(null); setShowScheduleModal(true); };
  const handleEditOperation = (evt: TeamOperationEvent) => { setEditingOperation(evt); setShowScheduleModal(true); };

  return (
    <div className="space-y-3 animate-in fade-in duration-200">
      {/* Calendar Header Bar */}
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 p-2.5 rounded-2xl light-glass-panel border border-white/80 dark:border-white/10 shadow-2xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white/70 dark:bg-slate-900/80 rounded-xl border border-white/80 dark:border-white/10 p-0.5 shadow-2xs">
            <button
              onClick={goToPrevMonth}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title="Previous month"
            >
              <ChevronLeft size={14} />
            </button>
            <div className="px-2.5 py-0.5 text-xs font-black text-slate-900 dark:text-slate-100 flex items-center gap-1 min-w-[115px] justify-center">
              <CalendarIcon size={12} className="text-sky-600" />
              <span>{MONTH_NAMES[viewMonth]} {viewYear}</span>
            </div>
            <button
              onClick={goToNextMonth}
              className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors cursor-pointer"
              title="Next month"
            >
              <ChevronRight size={14} />
            </button>
          </div>

          <button
            onClick={goToToday}
            className="px-2.5 py-1 rounded-xl liquid-glass-btn text-[11px] font-bold text-sky-600 dark:text-sky-400 hover:text-sky-700 shadow-2xs transition-all cursor-pointer"
          >
            Today ({MONTH_NAMES[realTodayMonth].slice(0, 3)} {realTodayDay})
          </button>

          <span className="text-[11px] text-slate-500 dark:text-slate-400 font-medium hidden md:inline">
            <strong className="text-slate-800 dark:text-slate-200 font-bold">{monthItemsCount}</strong> scheduled in {MONTH_NAMES[viewMonth]}
            {unscheduledDealsCount > 0 && (
              <span className="ml-1.5 text-slate-400 dark:text-slate-500">
                • {unscheduledDealsCount} unscheduled on board
              </span>
            )}
          </span>
        </div>

        {/* Right Mode Switch, Stage Filter & Add Operation */}
        <div className="flex items-center gap-2 w-full sm:w-auto justify-between sm:justify-end flex-wrap">
          <button
            type="button"
            onClick={handleOpenNewOperation}
            className="px-2.5 py-1 rounded-xl bg-gradient-to-r from-sky-600 to-sky-500 text-white font-bold text-[10.5px] flex items-center gap-1 shadow-2xs transition-all cursor-pointer btn-alive-sheen"
          >
            <Plus size={12} className="stroke-[2.5]" />
            <span>+ Task / Visit</span>
          </button>

          <div className="w-44 sm:w-48">
            <CrmSelect
              value={selectedStageFilter}
              onChange={setSelectedStageFilter}
              size="xs"
              options={[
                { value: 'all', label: `All Scheduled (${unifiedItems.length})` },
                { value: 'operations', label: `Team Operations (${calendarEvents.length})` },
                ...columns.map((col) => ({
                  value: col.id,
                  label: `${col.title}`,
                })),
              ]}
              triggerClassName="py-1 text-[11px]"
            />
          </div>

          <div className="flex items-center bg-white/60 dark:bg-slate-900/60 p-0.5 rounded-xl border border-white/80 dark:border-white/10 shadow-2xs">
            <button
              onClick={() => setCalendarMode('month')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                calendarMode === 'month'
                  ? 'bg-gradient-to-r from-sky-600 to-sky-400 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Month
            </button>
            <button
              onClick={() => setCalendarMode('agenda')}
              className={`px-2.5 py-1 rounded-lg text-[10.5px] font-bold transition-all cursor-pointer ${
                calendarMode === 'agenda'
                  ? 'bg-gradient-to-r from-sky-600 to-sky-400 text-white shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              Agenda
            </button>
          </div>
        </div>
      </div>

      {/* Month Grid View */}
      {calendarMode === 'month' && (
        <div className="rounded-2xl light-glass-panel border border-white/85 dark:border-white/10 shadow-xs overflow-hidden p-2.5 space-y-2">
          <PipelineCalendarMonthGrid
            cells={calendarCells}
            itemsByDay={itemsByDay}
            activeDay={activeDay}
            realTodayDay={realTodayDay}
            isViewingCurrentMonth={isViewingCurrentMonth}
            onSelectDay={setActiveDay}
            onSelectDeal={onSelectDeal}
            onEditOperation={handleEditOperation}
          />

          <PipelineCalendarDayDrawer
            viewMonth={viewMonth}
            viewYear={viewYear}
            activeDay={activeDay}
            isToday={isViewingCurrentMonth && activeDay === realTodayDay}
            items={activeDayItems}
            canViewFinances={canViewFinances}
            onSelectDeal={onSelectDeal}
            onScheduleNewOperation={handleOpenNewOperation}
            onToggleOperationStatus={toggleEventStatus}
            onEditOperation={handleEditOperation}
            onDeleteOperation={deleteEvent}
          />
        </div>
      )}

      {/* Agenda Mode View */}
      {calendarMode === 'agenda' && (
        <PipelineCalendarAgenda
          viewMonth={viewMonth}
          viewYear={viewYear}
          items={filteredItems.filter((i) => i.month === viewMonth && i.year === viewYear)}
          canViewFinances={canViewFinances}
          onSelectDeal={onSelectDeal}
          onEditOperation={handleEditOperation}
          onToggleOperationStatus={toggleEventStatus}
          onScheduleNewOperation={handleOpenNewOperation}
        />
      )}

      <ScheduleOperationModal
        isOpen={showScheduleModal}
        onClose={() => {
          setShowScheduleModal(false);
          setEditingOperation(null);
        }}
        selectedDay={activeDay}
        currentYear={viewYear}
        currentMonth={viewMonth + 1}
        teamMembers={teamMembers}
        initialEvent={editingOperation}
        onAddEvent={(newEvt) => {
          void addEvent(newEvt);
          setActiveDay(newEvt.dayNumber);
        }}
        onUpdateEvent={(id, updates) => {
          void updateEvent(id, updates);
        }}
      />
    </div>
  );
}
