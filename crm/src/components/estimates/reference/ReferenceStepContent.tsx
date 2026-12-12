import { ContentFields } from './ContentFields';
import { ReferencePhotoStep } from './ReferencePhotoStep';
import { BrandingFields } from './BrandingFields';
import { ServiceSelection } from './ServiceSelection';
import { ReferenceClientStep } from './ReferenceClientStep';
import { ReferenceCopyEditor } from './ReferenceCopyEditor';
import { ReferenceDraftReview } from './ReferenceDraftReview';
import { referenceWizardSteps } from './referenceWizardSteps';
import type { JsonValue, ReferenceDefaults, ReferenceProposal } from './referenceTypes';

export function ReferenceStepContent({
  data,
  defaults,
  section,
  change,
  onSectionChange,
  persist,
  onPageChange,
}: {
  data: ReferenceProposal;
  defaults: ReferenceDefaults;
  section: number;
  change: (values: Partial<ReferenceProposal>) => void;
  onSectionChange: (step: number) => void;
  persist: () => Promise<void>;
  onPageChange: (page: number) => void;
}) {
  return (
    <div className="space-y-6">
      <div className="space-y-1.5 border-b border-slate-200/70 dark:border-white/10 pb-4">
        <p className="text-[10px] font-bold uppercase tracking-wider text-brand-600 dark:text-sky-400">
          {defaults.template.label}
        </p>
        <h2 className="text-lg font-bold text-slate-800 dark:text-slate-100">
          {referenceWizardSteps[section].label}
        </h2>
        <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
          {referenceWizardSteps[section].description}
        </p>
      </div>
      {section === 0 && (
        <ReferenceClientStep
          data={data}
          onChange={(client) => change({ client })}
          onDateChange={(proposalDate) => change({ proposalDate })}
        />
      )}
      {section === 1 && (
        <ReferencePhotoStep
          data={data}
          defaults={defaults}
          onPageChange={onPageChange}
          onChange={(photos, captions) => change({ photos, ...(captions ? { captions } : {}) })}
        />
      )}
      {section === 2 && (
        <>
          <ServiceSelection
            data={data}
            onChange={(selectedServiceIds) => change({ selectedServiceIds })}
          />
          <ContentFields
            value={data.services}
            path="services"
            onChange={(value) => change({ services: value as JsonValue[] })}
          />
          {data.stages.length > 0 && (
            <ContentFields
              value={data.stages}
              path="stages"
              onChange={(value) => change({ stages: value as JsonValue[] })}
            />
          )}
          <h3 className="font-semibold">Agreed total</h3>
          <ContentFields
            value={{ total: data.total }}
            onChange={(value) =>
              change({ total: (value as { total: string | number | null }).total })
            }
          />
        </>
      )}
      {section === 3 && (
        <>
          <details
            open
            className="rounded-2xl modal-inner-tile border border-slate-200/80 dark:border-white/10 p-4"
          >
            <summary className="text-sm font-bold cursor-pointer mb-4">Warranty coverage</summary>
            <ContentFields
              value={Object.fromEntries(
                Object.entries(data.content).filter(([key]) =>
                  /^(warranty|workmanship|materialYears|materialLabel|materialDescription|yearLabel)/.test(
                    key,
                  ),
                ),
              )}
              path="content"
              onChange={(value) =>
                change({ content: { ...data.content, ...(value as Record<string, string>) } })
              }
            />
          </details>
          <h3 className="text-sm font-bold text-slate-800 dark:text-slate-100">Payment schedule</h3>
          <ContentFields
            value={data.payments}
            path="payments"
            onChange={(value) => change({ payments: value as JsonValue[] })}
          />
        </>
      )}
      {section === 4 && (
        <ReferenceCopyEditor value={data.content} onChange={(content) => change({ content })} />
      )}
      {section === 5 && (
        <>
          <ContentFields
            value={data.company}
            path="company"
            onChange={(value) => change({ company: value as Record<string, string> })}
          />
          <BrandingFields
            value={data.branding ?? {}}
            onChange={(branding) => change({ branding })}
          />
        </>
      )}
      {section === 6 && (
        <ReferenceDraftReview
          data={data}
          slots={defaults.photoSlots}
          onSectionChange={onSectionChange}
          onSave={persist}
        />
      )}
    </div>
  );
}
