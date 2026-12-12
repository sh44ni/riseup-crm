import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, Camera, DollarSign, MessageSquare, Sparkles, Target } from 'lucide-react';
import type { AiChatAnalytics } from '@/types/marketingTypes';

interface MarketingPantherCardProps {
  aiChat?: AiChatAnalytics;
  loading?: boolean;
}

export const MarketingPantherCard: React.FC<MarketingPantherCardProps> = ({ aiChat, loading }) => {
  const stats = aiChat ?? {
    sessionsOpened: 0,
    messagesSent: 0,
    visionPhotosAnalyzed: 0,
    ballparksQuoted: 0,
    leadsCaptured: 0,
    chatConversionRate: 0,
  };

  const tiles = [
    {
      label: 'Chat Sessions',
      value: stats.sessionsOpened.toLocaleString(),
      icon: Sparkles,
      accent: 'text-pink-700 dark:text-pink-300',
    },
    {
      label: 'Messages Handled',
      value: stats.messagesSent.toLocaleString(),
      icon: MessageSquare,
      accent: 'text-sky-700 dark:text-sky-300',
    },
    {
      label: 'Vision Scans',
      value: stats.visionPhotosAnalyzed.toLocaleString(),
      icon: Camera,
      accent: 'text-fuchsia-700 dark:text-fuchsia-300',
    },
    {
      label: 'Ballparks Quoted',
      value: stats.ballparksQuoted.toLocaleString(),
      icon: DollarSign,
      accent: 'text-amber-700 dark:text-amber-300',
    },
    {
      label: 'Panther Leads',
      value: stats.leadsCaptured.toLocaleString(),
      icon: Target,
      accent: 'text-emerald-700 dark:text-emerald-300',
    },
    {
      label: 'Chat -> Lead',
      value: `${stats.chatConversionRate}%`,
      icon: ArrowUpRight,
      accent: 'text-rose-700 dark:text-rose-300',
    },
  ];

  return (
    <section
      aria-label="RiseUp Panther v1.0 AI Telemetry"
      className="light-glass-panel dark:bg-slate-900/60 rounded-2xl border border-white/85 dark:border-white/10 shadow-sm backdrop-blur-2xl p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/50 dark:border-white/10">
        <div className="flex items-center gap-2.5">
          <div className="w-7 h-7 rounded-lg bg-gradient-to-tr from-pink-600 to-rose-500 flex items-center justify-center text-white shadow-xs">
            <Sparkles size={14} className="stroke-[2.5]" />
          </div>
          <div>
            <h3 className="text-sm font-black text-slate-900 dark:text-white tracking-tight">
              RiseUp Panther v1.0 — AI Chat &amp; Vision Telemetry
            </h3>
            <p className="text-[10.5px] text-slate-500 dark:text-slate-400">
              Sonnet 5.5 conversations, roof photo scans, ballpark quotes &amp; captured CRM leads
            </p>
          </div>
        </div>
        <Link
          to="/marketing/chats"
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-pink-50 hover:bg-pink-100 dark:bg-pink-950/60 dark:hover:bg-pink-900/60 border border-pink-200 dark:border-pink-800/60 text-[10.5px] font-bold text-pink-800 dark:text-pink-300 transition-colors"
        >
          <span>View conversations</span>
          <ArrowUpRight size={11} />
        </Link>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5 pt-3">
        {tiles.map((tile) => {
          const Icon = tile.icon;
          return (
            <div
              key={tile.label}
              className="rounded-xl border border-slate-200/70 dark:border-white/10 bg-white/70 dark:bg-slate-800/50 px-3 py-2.5"
            >
              <div className="flex items-center justify-between text-[10.5px] font-bold text-slate-500 dark:text-slate-400">
                <span>{tile.label}</span>
                <Icon size={13} className={tile.accent} />
              </div>
              <div className="mt-1 text-lg font-black tabular-nums text-slate-900 dark:text-white">
                {loading && !aiChat ? '—' : tile.value}
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
};
