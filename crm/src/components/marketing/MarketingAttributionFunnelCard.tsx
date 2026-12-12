import React, { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { AlertCircle, GitBranch, RefreshCw } from 'lucide-react';
import { fetchAttributionFunnel } from '@/api/marketingApi';
import type { AttributionCampaignRow, AttributionChannelRow, AttributionFunnelResponse, AttributionTouchMode } from '@/types/marketingTypes';

const CHANNEL_META: Record<string, { label: string; bar: string; badge: string }> = {
  google_business_profile: { label: 'Google Business Profile', bar: 'bg-emerald-600', badge: 'bg-emerald-50/90 dark:bg-emerald-950/60 border-emerald-200/90 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300' },
  google_ads: { label: 'Google Ads (CPC)', bar: 'bg-sky-600', badge: 'bg-sky-50/90 dark:bg-sky-950/60 border-sky-200/90 dark:border-sky-800/60 text-sky-800 dark:text-sky-300' },
  google_organic: { label: 'Google Organic Search', bar: 'bg-blue-600', badge: 'bg-blue-50/90 dark:bg-blue-950/60 border-blue-200/90 dark:border-blue-800/60 text-blue-800 dark:text-blue-300' },
  directories_trust: { label: 'Trust Directories & Maps', bar: 'bg-amber-600', badge: 'bg-amber-50/90 dark:bg-amber-950/60 border-amber-200/90 dark:border-amber-800/60 text-amber-800 dark:text-amber-300' },
  paid_social: { label: 'Paid Social', bar: 'bg-indigo-600', badge: 'bg-indigo-50/90 dark:bg-indigo-950/60 border-indigo-200/90 dark:border-indigo-800/60 text-indigo-800 dark:text-indigo-300' },
  organic_social: { label: 'Organic Social', bar: 'bg-rose-600', badge: 'bg-rose-50/90 dark:bg-rose-950/60 border-rose-200/90 dark:border-rose-800/60 text-rose-800 dark:text-rose-300' },
  offline_qr_email: { label: 'QR / Print / Email Sig', bar: 'bg-purple-600', badge: 'bg-purple-50/90 dark:bg-purple-950/60 border-purple-200/90 dark:border-purple-800/60 text-purple-800 dark:text-purple-300' },
  direct_referral: { label: 'Direct / Other Referral', bar: 'bg-slate-500', badge: 'bg-slate-100/90 dark:bg-slate-800/80 border-slate-200/90 dark:border-white/10 text-slate-800 dark:text-slate-200' },
};

const DEFAULT_META = {
  label: '',
  bar: 'bg-slate-500',
  badge: 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-white/10 text-slate-700 dark:text-slate-300',
};

const formatUsd = (amount: number): string =>
  amount.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 });

function ChannelFunnelRow({
  row,
  topCamps,
  maxLeads,
}: {
  row: AttributionChannelRow;
  topCamps: AttributionCampaignRow[];
  maxLeads: number;
}) {
  const meta = CHANNEL_META[row.channel] ?? { ...DEFAULT_META, label: row.channel };
  const barWidth = Math.min(100, Math.round((row.leads / maxLeads) * 100));

  return (
    <tr className="hover:bg-white/60 hover:dark:bg-slate-800/40 transition-colors">
      <td className="py-2.5 pr-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-md border ${meta.badge}`}>
              {meta.label}
            </span>
            <div className="hidden md:block w-16 h-1.5 bg-slate-200/50 dark:bg-slate-700/50 rounded-full overflow-hidden">
              <div className={`h-full rounded-full ${meta.bar}`} style={{ width: `${String(barWidth)}%` }} />
            </div>
          </div>
          {topCamps.length > 0 && (
            <div className="flex flex-wrap gap-1">
              {topCamps.map((c) => (
                <span
                  key={`${row.channel}-${c.campaign}`}
                  className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-white/70 dark:bg-slate-800/70 border border-slate-200/60 dark:border-white/10 text-slate-600 dark:text-slate-300"
                >
                  {c.campaign} ({c.leads})
                </span>
              ))}
            </div>
          )}
        </div>
      </td>
      <td className="py-2.5 text-right px-2 font-mono text-slate-700 dark:text-slate-300">{row.sessions.toLocaleString()}</td>
      <td className="py-2.5 text-right px-2 font-mono font-bold text-slate-900 dark:text-white">{row.leads.toLocaleString()}</td>
      <td className="py-2.5 text-right px-2 font-mono text-sky-700 dark:text-sky-300">{row.conversionRatePct.toFixed(1)}%</td>
      <td className="py-2.5 text-right px-2 font-mono font-semibold text-slate-800 dark:text-slate-200">{row.wonJobs.toLocaleString()}</td>
      <td className="py-2.5 text-right px-2 font-mono text-slate-600 dark:text-slate-400">{row.winRatePct.toFixed(1)}%</td>
      <td className="py-2.5 text-right pl-2 font-mono font-bold text-emerald-700 dark:text-emerald-300">{formatUsd(row.revenue)}</td>
    </tr>
  );
}

function FunnelHeader({
  days,
  touch,
  onChangeTouch,
  totals,
}: {
  days: number;
  touch: AttributionTouchMode;
  onChangeTouch: (mode: AttributionTouchMode) => void;
  totals?: AttributionFunnelResponse['totals'];
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
      <div className="flex items-center gap-2">
        <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center text-white shadow-xs">
          <GitBranch size={14} className="stroke-[2.5]" />
        </div>
        <div>
          <h3 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">Channel Attribution Funnel</h3>
          <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
            {String(days)}d window • {touch === 'last' ? 'Last-Touch' : 'First-Touch'} sessions to won revenue
          </p>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {totals && (
          <div className="hidden sm:flex items-center gap-2 text-[10.5px] font-bold text-slate-600 dark:text-slate-300 bg-white/70 dark:bg-slate-800/70 border border-slate-200/70 dark:border-white/10 px-2.5 py-1 rounded-lg">
            <span>{totals.sessions.toLocaleString()} sess</span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span>{totals.leads.toLocaleString()} leads</span>
            <span className="text-slate-300 dark:text-slate-600">•</span>
            <span className="text-emerald-700 dark:text-emerald-300">{formatUsd(totals.revenue)}</span>
          </div>
        )}
        <div role="group" aria-label="Attribution touch model" className="inline-flex items-center bg-white/70 dark:bg-slate-800/80 border border-slate-200/70 dark:border-white/10 rounded-lg p-0.5 text-[11px] font-bold">
          {(['last', 'first'] as const).map((mode) => (
            <button
              key={mode}
              type="button"
              aria-pressed={touch === mode}
              onClick={() => { onChangeTouch(mode); }}
              className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
                touch === mode ? 'bg-sky-600 text-white shadow-2xs' : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {mode === 'last' ? 'Last Touch' : 'First Touch'}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

function FunnelTable({ data, isFetching }: { data: AttributionFunnelResponse; isFetching: boolean }) {
  const campaignsByChannel = data.topCampaigns.reduce<Record<string, AttributionCampaignRow[]>>((acc, item) => {
    (acc[item.channel] ??= []).push(item);
    return acc;
  }, {});
  const maxLeads = Math.max(1, ...data.channels.map((c) => c.leads));

  return (
    <div className={`overflow-x-auto transition-opacity ${isFetching ? 'opacity-70' : 'opacity-100'}`}>
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200/60 dark:border-white/10 text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
            <th className="pb-2.5 pr-3">Channel &amp; Top Campaigns</th>
            <th className="pb-2.5 text-right px-2">Sessions</th>
            <th className="pb-2.5 text-right px-2">Leads</th>
            <th className="pb-2.5 text-right px-2">Conv %</th>
            <th className="pb-2.5 text-right px-2">Won Jobs</th>
            <th className="pb-2.5 text-right px-2">Win %</th>
            <th className="pb-2.5 text-right pl-2">Won Revenue</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-200/40 dark:divide-white/5 text-xs">
          {data.channels.length === 0 ? (
            <tr>
              <td colSpan={7} className="py-8 text-center text-slate-400 dark:text-slate-500 font-medium">
                No attribution records found in this window
              </td>
            </tr>
          ) : (
            data.channels.map((row) => (
              <ChannelFunnelRow
                key={row.channel}
                row={row}
                topCamps={(campaignsByChannel[row.channel] ?? []).slice(0, 3)}
                maxLeads={maxLeads}
              />
            ))
          )}
        </tbody>
      </table>
    </div>
  );
}

export const MarketingAttributionFunnelCard: React.FC<{ days?: number }> = ({ days = 30 }) => {
  const [touch, setTouch] = useState<AttributionTouchMode>('last');
  const { data, isLoading, isFetching, isError, error, refetch } = useQuery({
    queryKey: ['marketing-attribution-funnel', days, touch],
    queryFn: () => fetchAttributionFunnel({ days, touch }),
  });

  return (
    <div className="light-glass-panel dark:bg-slate-900/60 rounded-2xl border border-white/85 dark:border-white/10 shadow-sm backdrop-blur-2xl p-4 md:p-5 select-none">
      <FunnelHeader days={days} touch={touch} onChangeTouch={setTouch} totals={data?.totals} />

      {isError && (
        <div role="alert" className="p-3 rounded-xl bg-rose-50/90 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-900/60 text-rose-800 dark:text-rose-200 text-xs flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle size={14} className="text-rose-600 shrink-0" />
            <span>{error instanceof Error ? error.message : 'Unable to load attribution funnel'}</span>
          </div>
          <button type="button" onClick={() => { void refetch(); }} className="inline-flex items-center gap-1 font-bold underline cursor-pointer shrink-0">
            <RefreshCw size={11} />
            Retry
          </button>
        </div>
      )}

      {isLoading && (
        <div className="space-y-2 py-4" aria-label="Loading attribution funnel">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className="h-9 rounded-lg bg-slate-200/60 dark:bg-slate-800/60 animate-pulse" />
          ))}
        </div>
      )}

      {data && <FunnelTable data={data} isFetching={isFetching} />}
    </div>
  );
};
