import { AlertCircle, Link2, MessageSquare, Target } from 'lucide-react';
import { UniversalStatCard } from '@/components/common/UniversalStatCard';
import type { ChatOutcome } from './types';

export function ConversationStats({
  counts,
  loading,
  failed,
}: {
  counts: Partial<Record<ChatOutcome, number>>;
  loading: boolean;
  failed: boolean;
}) {
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  const stats = [
    { label: 'Screening pending', value: counts.screening_pending || 0, icon: MessageSquare, note: 'Saved before AI review', gradient: 'from-sky-600 to-sky-400' },
    { label: 'AI filtered spam', value: counts.spam_filtered || 0, icon: AlertCircle, note: 'Review in Spam Shield', gradient: 'from-rose-500 to-pink-400' },
    {
      label: 'Conversations',
      value: total,
      icon: MessageSquare,
      note: 'Visitor message or request',
      gradient: 'from-sky-600 to-sky-400',
    },
    {
      label: 'New leads',
      value: counts.new_lead || 0,
      icon: Target,
      note: 'Confirmed new CRM records',
      gradient: 'from-emerald-600 to-emerald-400',
    },
    {
      label: 'Existing leads linked',
      value: counts.existing_lead || 0,
      icon: Link2,
      note: 'No duplicate lead created',
      gradient: 'from-sky-600 to-sky-400',
    },
    {
      label: 'Capture failures',
      value: counts.capture_failed || 0,
      icon: AlertCircle,
      note: 'Lead save not confirmed',
      gradient: 'from-amber-500 to-orange-400',
    },
  ];
  return (
    <div className="grid grid-cols-2 xl:grid-cols-3 2xl:grid-cols-6 gap-2.5">
      {stats.map((stat) => (
        <UniversalStatCard
          key={stat.label}
          summaryOnly
          label={stat.label}
          value={failed ? '—' : stat.value}
          icon={stat.icon}
          iconGradient={stat.gradient}
          footnoteLeft={stat.note}
          isLoading={loading}
        />
      ))}
    </div>
  );
}
