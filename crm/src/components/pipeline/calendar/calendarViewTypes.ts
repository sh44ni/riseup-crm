import { EnrichedDeal } from '../pipelineTypes';
import { TeamOperationEvent } from '@/types/calendarTypes';
import { CATEGORY_ACCENT_COLORS } from '@/lib/calendarStore';
import { CATEGORY_CONFIG } from '@/shared/config/calendarConfig';

export interface UnifiedCalendarItem {
  id: string;
  kind: 'deal' | 'operation';
  title: string;
  subtitle: string;
  location: string;
  dayNumber: number; // 1–31
  month: number;     // 0-indexed (0 = Jan … 11 = Dec)
  year: number;      // 4-digit year
  timeSlot: string;
  accentColor: string;
  badgeLabel: string;
  badgeClass: string;
  value?: number;
  completed?: boolean;
  stageId?: string;
  stageTitle?: string;
  stagePillClass?: string;
  assignedToName?: string;
  deal?: EnrichedDeal;
  operation?: TeamOperationEvent;
}

export const MONTH_NAMES = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
];

/** Days in a given month (month is 0-indexed). */
export function daysInMonth(year: number, month: number): number {
  return new Date(year, month + 1, 0).getDate();
}

/** Day-of-week (0=Sun) of the 1st of a month. */
export function firstDayOfWeek(year: number, month: number): number {
  return new Date(year, month, 1).getDay();
}

export function buildUnifiedCalendarItems(
  allDeals: EnrichedDeal[],
  calendarEvents: TeamOperationEvent[],
  getServiceBadgeClass: (color: string) => string
): UnifiedCalendarItem[] {
  const items: UnifiedCalendarItem[] = [];
  const dealById = new Map<string, EnrichedDeal>();
  const plottedDealDateKeys = new Set<string>();

  allDeals.forEach((deal) => {
    dealById.set(String(deal.id), deal);
    if (
      deal.isScheduled &&
      deal.scheduledDay !== null &&
      deal.scheduledMonth !== null &&
      deal.scheduledYear !== null
    ) {
      const dateKey = `${deal.id}:${deal.scheduledYear}-${deal.scheduledMonth + 1}-${deal.scheduledDay}`;
      plottedDealDateKeys.add(dateKey);

      items.push({
        id: `deal-${deal.id}`,
        kind: 'deal',
        title: deal.name,
        subtitle: deal.stageTitle,
        location: deal.location || deal.city || 'North County SD',
        dayNumber: deal.scheduledDay,
        month: deal.scheduledMonth,
        year: deal.scheduledYear,
        timeSlot: deal.timeSlot,
        accentColor: deal.stageAccent,
        badgeLabel: deal.service,
        badgeClass: getServiceBadgeClass(deal.serviceColor),
        value: deal.value,
        completed: deal.isContractSigned,
        stageId: deal.stageId,
        stageTitle: deal.stageTitle,
        stagePillClass: deal.stagePillClass,
        assignedToName: deal.assignedToName || undefined,
        deal,
      });
    }
  });

  calendarEvents.forEach((evt) => {
    let evtYear = evt.year;
    let evtMonth1Idx = evt.month;
    let evtDay = evt.dayNumber;

    if (evt.date && evt.date.length >= 10) {
      const parts = evt.date.slice(0, 10).split('-');
      if (parts.length === 3) {
        evtYear = Number(parts[0]) || evtYear;
        evtMonth1Idx = Number(parts[1]) || evtMonth1Idx;
        evtDay = Number(parts[2]) || evtDay;
      }
    }

    if (!evtYear || !evtMonth1Idx || !evtDay) return;

    const linkedLeadId =
      evt.id.startsWith('lead-visit-')
        ? evt.id.replace('lead-visit-', '')
        : evt.entityType === 'lead' && evt.entityId
        ? String(evt.entityId)
        : null;

    if (linkedLeadId && evt.id.startsWith('lead-visit-')) {
      const dateKey = `${linkedLeadId}:${evtYear}-${evtMonth1Idx}-${evtDay}`;
      if (plottedDealDateKeys.has(dateKey)) {
        return; // Already plotted via scheduled pipeline deal
      }
    }

    const linkedDeal = linkedLeadId ? dealById.get(linkedLeadId) : undefined;
    const cfg = CATEGORY_CONFIG[evt.category] || CATEGORY_CONFIG['team_task'];
    const accentColor =
      linkedDeal?.stageAccent ||
      CATEGORY_ACCENT_COLORS[evt.category] ||
      cfg?.dotColor ||
      '#0284c7';

    items.push({
      id: evt.id,
      kind: linkedDeal && evt.id.startsWith('lead-visit-') ? 'deal' : 'operation',
      title: evt.title,
      subtitle: evt.description || evt.entityName || evt.assignedToName || '',
      location: evt.city || evt.address || linkedDeal?.location || 'Carlsbad',
      dayNumber: evtDay,
      month: evtMonth1Idx - 1, // Convert 1-indexed month to 0-indexed
      year: evtYear,
      timeSlot: evt.startTime || '09:00 AM',
      accentColor,
      badgeLabel: cfg?.pillLabel || 'Operation',
      badgeClass:
        cfg?.badgeClass ||
        'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border-sky-200 dark:border-sky-800/60',
      value: linkedDeal?.value,
      completed: Boolean(evt.completed || evt.status === 'completed'),
      stageId: linkedDeal?.stageId || 'operations',
      stageTitle: linkedDeal?.stageTitle || cfg?.pillLabel || 'Team Operation',
      stagePillClass:
        linkedDeal?.stagePillClass ||
        'bg-sky-100 dark:bg-sky-950/70 text-sky-700 dark:text-sky-300 border border-sky-300/60',
      assignedToName: evt.assignedToName,
      deal: linkedDeal,
      operation: evt,
    });
  });

  return items;
}
