import React from 'react';
import { getLeadSourceBadgeInfo } from '@/utils/leadHelpers';

export interface LeadSourceBadgeProps {
  dealOrLead: {
    leadSource?: string | null;
    lead_source?: string | null;
    leadSourceDetail?: string | null;
    lead_source_detail?: string | null;
    source?: string | null;
    createdByName?: string | null;
    formType?: string | null;
    form_type?: string | null;
    attributedChannel?: string | null;
    utmCampaign?: string | null;
  };
  className?: string;
  size?: 'xs' | 'sm';
}

export function LeadSourceBadge({
  dealOrLead,
  className = '',
  size = 'xs',
}: LeadSourceBadgeProps) {
  const info = getLeadSourceBadgeInfo(dealOrLead);
  const sizeClasses = size === 'xs' ? 'text-[9px] px-1.5 py-0.5' : 'text-[10px] px-2 py-0.5';
  const badgeClasses = `rounded-md shrink-0 truncate max-w-[144px] inline-flex items-center gap-1 ${sizeClasses}`;
  const campaign = dealOrLead.utmCampaign?.trim();

  return (
    <>
      <span className={`${badgeClasses} ${info.badgeClass} ${className}`} title={info.tooltip}>
        {info.label}
      </span>
      {dealOrLead.attributedChannel === 'google_ads' && (
        <span
          className={`${badgeClasses} border border-blue-200 bg-blue-100 font-bold text-blue-800 dark:border-blue-700/60 dark:bg-blue-950/70 dark:text-blue-300`}
          title={campaign ? `Google Ads · ${campaign}` : 'Paid Google Ads traffic'}
        >
          Google Ads
        </span>
      )}
    </>
  );
}


