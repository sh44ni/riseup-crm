import React from 'react';
import {
  Camera,
  ChevronsDown,
  Compass,
  DollarSign,
  Edit3,
  Eye,
  MessageSquare,
  MousePointerClick,
  PhoneCall,
  Send,
  Sparkles,
  UserCheck,
} from 'lucide-react';
import type { ActivityFeedItem } from '@/types/marketingTypes';

export const ACTIVITY_FILTER_TABS = [
  { id: 'all', label: 'All Events' },
  { id: 'panther', label: 'AI Panther' },
  { id: 'calls', label: 'Calls' },
  { id: 'forms', label: 'Forms' },
  { id: 'clicks', label: 'Clicks' },
  { id: 'pageviews', label: 'Pageviews' },
] as const;

export function filterActivityFeed(
  activityFeed: ActivityFeedItem[] | undefined,
  filterType: string,
): ActivityFeedItem[] {
  if (!activityFeed) return [];
  if (filterType === 'all') return activityFeed;
  if (filterType === 'panther') return activityFeed.filter((a) => a.event_type.startsWith('ai_'));
  if (filterType === 'calls') return activityFeed.filter((a) => a.event_type === 'call');
  if (filterType === 'forms') return activityFeed.filter((a) => a.event_type.startsWith('form'));
  if (filterType === 'clicks') return activityFeed.filter((a) => a.event_type.includes('click'));
  if (filterType === 'pageviews') return activityFeed.filter((a) => a.event_type === 'pageview');
  return activityFeed;
}

export function renderActivityBadge(item: ActivityFeedItem): React.ReactNode {
  const et = item.event_type.toLowerCase();

  if (et === 'ai_lead_captured') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-pink-100 dark:bg-pink-950/70 text-pink-800 dark:text-pink-300 border border-pink-300 dark:border-pink-700/60 shadow-2xs">
        <UserCheck size={9} className="stroke-[2.5]" />
        Panther Lead
      </span>
    );
  }
  if (et === 'ai_vision_upload') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-fuchsia-100 dark:bg-fuchsia-950/70 text-fuchsia-800 dark:text-fuchsia-300 border border-fuchsia-300 dark:border-fuchsia-700/60 shadow-2xs">
        <Camera size={9} className="stroke-[2.5]" />
        Panther Vision
      </span>
    );
  }
  if (et === 'ai_ballpark_quote') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-rose-100 dark:bg-rose-950/70 text-rose-800 dark:text-rose-300 border border-rose-300 dark:border-rose-700/60 shadow-2xs">
        <DollarSign size={9} className="stroke-[2.5]" />
        Panther Quote
      </span>
    );
  }
  if (et === 'ai_chat_open' || et === 'ai_chat_message') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-pink-50 dark:bg-pink-950/60 text-pink-700 dark:text-pink-300 border border-pink-200 dark:border-pink-800/60 shadow-2xs">
        {et === 'ai_chat_open' ? (
          <Sparkles size={9} className="stroke-[2.5]" />
        ) : (
          <MessageSquare size={9} className="stroke-[2.5]" />
        )}
        {et === 'ai_chat_open' ? 'Panther Open' : 'Panther Chat'}
      </span>
    );
  }
  if (et === 'call') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-emerald-50/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/90 dark:border-emerald-800/60 shadow-2xs">
        <PhoneCall size={9} className="stroke-[2.5]" />
        Phone Call
      </span>
    );
  }
  if (et === 'form_submit' || et === 'estimate_submit' || et === 'contact_submit') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-amber-50/90 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-200/90 dark:border-amber-800/60 shadow-2xs">
        <Send size={9} className="stroke-[2.5]" />
        Form Submitted
      </span>
    );
  }
  if (et === 'form_start') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-sky-50/90 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200/90 dark:border-sky-800/60 shadow-2xs">
        <Edit3 size={9} className="stroke-[2.5]" />
        Form Started
      </span>
    );
  }
  if (et === 'button_click') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-indigo-50/90 dark:bg-indigo-950/60 text-indigo-800 dark:text-indigo-300 border border-indigo-200/90 dark:border-indigo-800/60 shadow-2xs">
        <MousePointerClick size={9} className="stroke-[2.5]" />
        Button Click
      </span>
    );
  }
  if (et === 'nav_click') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-purple-50/90 dark:bg-purple-950/60 text-purple-800 dark:text-purple-300 border border-purple-200/90 dark:border-purple-800/60 shadow-2xs">
        <Compass size={9} className="stroke-[2.5]" />
        Nav Click
      </span>
    );
  }
  if (et === 'scroll') {
    return (
      <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-white/10 shadow-2xs">
        <ChevronsDown size={9} className="stroke-[2.5]" />
        {item.scroll_pct ? `Scroll ${item.scroll_pct}%` : 'Scroll'}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[9.5px] font-bold uppercase px-2 py-0.5 rounded-md bg-blue-50/90 dark:bg-blue-950/60 text-blue-800 dark:text-blue-300 border border-blue-200/90 dark:border-blue-800/60 shadow-2xs">
      <Eye size={9} className="stroke-[2.5]" />
      Pageview
    </span>
  );
}
