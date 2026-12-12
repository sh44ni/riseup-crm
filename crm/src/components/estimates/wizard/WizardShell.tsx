import React, { useState, useEffect, useCallback, useRef } from 'react';
import { createPortal } from 'react-dom';
import { TwoOptionsEstimate, EstimateClient } from '@/types/estimateContractTypes';
import { 
  DEFAULT_PLAN_A, 
  DEFAULT_PLAN_B, 
  DEFAULT_ADDON_1, 
  DEFAULT_ADDON_2, 
  DEFAULT_PRICING, 
  WIZARD_STEPS 
} from '@/shared/config/estimateConstants';
import { api } from '@/lib/api';
import {
  formatPersonName,
  formatStreetAddress,
  formatCityName,
} from '@/utils/formatters';
import { useQueryClient } from '@tanstack/react-query';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { PreviewPanel } from './PreviewPanel';
import { EstimateWizardLayout } from './EstimateWizardLayout';
import { Loader2 } from 'lucide-react';
import { useSidebarPin } from '@/lib/sidebarPrefStore';

// Step components
import { TemplateStep } from './steps/TemplateStep';
import { DetailsStep } from './steps/DetailsStep';
import { Photo2Step } from './steps/Photo2Step';
import { PlansStep } from './steps/PlansStep';
import { AddonsStep } from './steps/AddonsStep';
import { SpecialPricingStep } from './steps/SpecialPricingStep';
import { ReviewSendStep } from './steps/ReviewSendStep';

interface WizardPrefill {
  clientName?: string;
  leadId?: string;
  phone?: string;
  email?: string;
  address?: string;
  city?: string;
  clientId?: string;
}

interface WizardShellProps {
  estimateId: string | null;
  initialData?: TwoOptionsEstimate;
  onBack?: () => void;
  prefill?: WizardPrefill;
  onSuccess?: () => void;
  templateSelected?: boolean;
}

const DEFAULT_ESTIMATE: TwoOptionsEstimate = {
  templateId: 'two-options',
  status: 'draft',
  proposalDate: new Date().toISOString(),
  client: { leadId: '', name: '', property: '', phone: '', email: '' },
  plans: [DEFAULT_PLAN_A, DEFAULT_PLAN_B],
  addons: [DEFAULT_ADDON_1, DEFAULT_ADDON_2],
  pricing: DEFAULT_PRICING,
  photo2: { mode: 'reuse-photo1' }
};

export function WizardShell({ estimateId, initialData, onBack, prefill, onSuccess, templateSelected = false }: WizardShellProps) {
  const queryClient = useQueryClient();
  const { isPinned } = useSidebarPin();

  // Capture initial URL step once on mount before any re-renders or URL sync
  const [initialUrlStep] = useState<number | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const s = params.get('step');
    if (s !== null) {
      const parsed = parseInt(s, 10);
      if (!isNaN(parsed) && parsed >= 0 && parsed < WIZARD_STEPS.length) {
        return parsed;
      }
    }
    return null;
  });

  // If initial URL had step > 0, honor it; otherwise for existing estimate or lead draft, default to Step 1 (Details), never Step 0
  const [currentStep, setCurrentStep] = useState<number>(() => {
    if (initialUrlStep !== null && initialUrlStep > 0) return initialUrlStep;
    if (estimateId || prefill?.leadId || templateSelected) return 1;
    return initialUrlStep ?? 0;
  });
  const [data, setData] = useState<TwoOptionsEstimate>(initialData || DEFAULT_ESTIMATE);
  const [hasLoadedDraft, setHasLoadedDraft] = useState(!estimateId && !prefill?.leadId);
  const [isLoadingEstimate, setIsLoadingEstimate] = useState(Boolean(estimateId));
  const [isSaving, setIsSaving] = useState(false);
  const [lastSaved, setLastSaved] = useState<Date | null>(null);
  const [dbEstimateId, setDbEstimateId] = useState<string | null>(estimateId || null);
  const [initError, setInitError] = useState<string | null>(null);
  const creatingRef = useRef(false);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const savedSnapshot = useRef('');
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [isLeaving, setIsLeaving] = useState(false);
  const saveDraft = useCallback((id: string, snapshot: TwoOptionsEstimate) => {
    const encoded = JSON.stringify(snapshot);
    const work = saveQueue.current.catch(() => undefined).then(async () => {
      if (encoded === savedSnapshot.current) return;
      setIsSaving(true);
      setSaveError(null);
      try {
        await api.request(`/admin/estimates/${id}/two-options`, { method: 'PATCH', body: encoded });
        savedSnapshot.current = encoded;
        setLastSaved(new Date());
      } finally { setIsSaving(false); }
    });
    saveQueue.current = work;
    return work;
  }, []);
  
  const stepDef = WIZARD_STEPS[currentStep] || WIZARD_STEPS[0];
  const totalSteps = WIZARD_STEPS.length;

  // Sync step & id to URL so refresh or bookmark preserves exact state (only after draft is loaded)
  useEffect(() => {
    if (!hasLoadedDraft) return;
    const url = new URL(window.location.href);
    url.searchParams.set('mode', 'studio');
    if (dbEstimateId) {
      url.searchParams.set('id', dbEstimateId);
    }
    url.searchParams.set('step', String(currentStep));
    window.history.replaceState(null, '', url.toString());
  }, [currentStep, dbEstimateId, hasLoadedDraft]);

  // Apply initial data if provided via props
  useEffect(() => {
    if (initialData) {
      setData(initialData);
      if (typeof initialData.wizardStep === 'number' && initialData.wizardStep > 0 && initialData.wizardStep < totalSteps) {
        setCurrentStep(initialData.wizardStep);
      }
    }
  }, [initialData, totalSteps]);

  // Keep dbEstimateId in sync if data.id gets populated
  useEffect(() => {
    if (data.id && String(data.id) !== dbEstimateId) {
      setDbEstimateId(String(data.id));
    }
  }, [data.id, dbEstimateId]);

  // Apply prefill ONLY for new estimates (never overwrite an existing estimateId)
  useEffect(() => {
    if (estimateId) return;
    if (prefill && (prefill.clientName || prefill.leadId)) {
      setData(prev => ({
        ...prev,
        client: {
          ...prev.client,
          leadId: prefill.leadId || prev.client.leadId,
          clientId: prefill.clientId,
          name: prefill.clientName ? formatPersonName(prefill.clientName) : prev.client.name,
          property: prefill.address
            ? `${formatStreetAddress(prefill.address)}${prefill.city ? `, ${formatCityName(prefill.city)}` : ''}`
            : prev.client.property,
          phone: prefill.phone || prev.client.phone,
          email: prefill.email || prev.client.email,
        },
      }));
      // Skip template step if brand new client is pre-filled, go straight to details
      setCurrentStep(prev => (prev === 0 ? 1 : prev));
    }
  }, [prefill, estimateId]);

  // Auto-restore or initialize draft estimate for prefilled lead (when no explicit estimateId is provided)
  useEffect(() => {
    if (estimateId || !prefill?.leadId) return;
    setInitError(null);
    let isMounted = true;
    (async () => {
      try {
        const res: any = await api.request(`/admin/estimates/draft-by-lead/${prefill.leadId}`);
        if (!isMounted) return;
        if (res?.exists && res.estimate) {
          const est = res.estimate;
          let pd: any = {};
          if (est.proposal_data) {
            pd = typeof est.proposal_data === 'string' ? JSON.parse(est.proposal_data) : est.proposal_data;
          }

          const estClient = pd.client || {};
          const mergedClient: EstimateClient = {
            leadId: String(estClient.leadId || est.lead_id || prefill.leadId || ''),
            clientId: estClient.clientId ? String(estClient.clientId) : (est.client_id ? String(est.client_id) : prefill.clientId),
            name: formatPersonName(estClient.name || est.customer_name || prefill.clientName || ''),
            property: formatStreetAddress(estClient.property || est.customer_address || prefill.address || ''),
            phone: estClient.phone || est.customer_phone || prefill.phone || '',
            email: estClient.email || est.customer_email || prefill.email || '',
            addressSource: estClient.addressSource,
          };

          const merged: TwoOptionsEstimate = {
            ...DEFAULT_ESTIMATE,
            ...pd,
            id: String(est.id),
            estimateNumber: est.estimate_number || pd.estimateNumber,
            status: (est.status || pd.status || 'draft') as 'draft' | 'sent',
            client: mergedClient,
          };

          setData(merged);
          setDbEstimateId(String(est.id));

          // Restore step from URL or saved wizardStep (never step 0 for an existing draft)
          let stepToRestore = 1;
          if (initialUrlStep !== null && initialUrlStep > 0) {
            stepToRestore = initialUrlStep;
          } else if (typeof pd.wizardStep === 'number' && pd.wizardStep > 0 && pd.wizardStep < totalSteps) {
            stepToRestore = pd.wizardStep;
          } else if (typeof pd.wizard_step === 'number' && pd.wizard_step > 0 && pd.wizard_step < totalSteps) {
            stepToRestore = pd.wizard_step;
          } else if (pd.plans && pd.plans.length > 0 && (pd.plans[0]?.price > 0 || pd.plans[1]?.price > 0)) {
            stepToRestore = 3;
          } else {
            stepToRestore = 1; // Resume at details
          }
          setCurrentStep(stepToRestore);
          savedSnapshot.current = JSON.stringify({...merged, wizardStep:stepToRestore});
          setLastSaved(new Date());
        } else if (!dbEstimateId && prefill.leadId) {
          // Immediately initialize draft in DB so PreviewPanel and autosave activate without waiting
          const initialDataPayload: TwoOptionsEstimate = {
            ...data,
            client: {
              ...data.client,
              leadId: prefill.leadId,
              clientId: prefill.clientId,
              name: prefill.clientName || data.client.name,
              phone: prefill.phone || data.client.phone,
              email: prefill.email || data.client.email,
              property: prefill.address ? `${prefill.address}${prefill.city ? `, ${prefill.city}` : ''}` : data.client.property,
            },
            wizardStep: 1,
          };
          const initRes: any = await api.request('/admin/estimates/two-options', {
            method: 'POST',
            body: JSON.stringify(initialDataPayload),
          });
          const est = initRes?.estimate;
          if (est?.id && isMounted) {
            setDbEstimateId(String(est.id));
            setData(prev => ({ ...prev, ...initialDataPayload, id: String(est.id), estimateNumber: est.estimate_number }));
            setCurrentStep(1);
            await invalidateCrmGraph(queryClient, 'estimate', {
              estimateId: est.id,
              leadId: prefill.leadId,
              clientId: prefill.clientId,
            });
          } else if (isMounted) {
            setInitError('Failed to create draft — the server returned an unexpected response.');
          }
        }
      } catch (err: any) {
        console.warn('Failed checking/initializing draft estimate by lead:', err);
        if (isMounted) setInitError(err?.message || 'Could not connect to the estimate service. Please try again.');
      } finally {
        if (isMounted) setHasLoadedDraft(true);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [prefill?.leadId, estimateId, totalSteps]);

  // Auto-initialize draft when a client is manually selected from search on Details step
  useEffect(() => {
    const leadId = data.client.leadId;
    if (!leadId || dbEstimateId || estimateId || creatingRef.current) return;
    creatingRef.current = true;
    setInitError(null);
    let isMounted = true;
    (async () => {
      try {
        // First check if a draft already exists for this lead
        const check: any = await api.request(`/admin/estimates/draft-by-lead/${leadId}`);
        if (!isMounted) return;
        if (check?.exists && check.estimate) {
          const est = check.estimate;
          let pd: any = {};
          if (est.proposal_data) {
            pd = typeof est.proposal_data === 'string' ? JSON.parse(est.proposal_data) : est.proposal_data;
          }

          const estClient = pd.client || {};
          const mergedClient: EstimateClient = {
            leadId: String(estClient.leadId || est.lead_id || leadId),
            clientId: estClient.clientId ? String(estClient.clientId) : (est.client_id ? String(est.client_id) : undefined),
            name: estClient.name || est.customer_name || data.client.name,
            property: estClient.property || est.customer_address || data.client.property,
            phone: estClient.phone || est.customer_phone || data.client.phone,
            email: estClient.email || est.customer_email || data.client.email,
            addressSource: estClient.addressSource,
          };

          const merged: TwoOptionsEstimate = {
            ...DEFAULT_ESTIMATE,
            ...pd,
            id: String(est.id),
            estimateNumber: est.estimate_number || pd.estimateNumber,
            status: (est.status || pd.status || 'draft') as 'draft' | 'sent',
            client: mergedClient,
          };

          setData(merged);
          setDbEstimateId(String(est.id));

          let stepToRestore = 1;
          if (typeof pd.wizardStep === 'number' && pd.wizardStep > 0 && pd.wizardStep < totalSteps) {
            stepToRestore = pd.wizardStep;
          } else if (typeof pd.wizard_step === 'number' && pd.wizard_step > 0 && pd.wizard_step < totalSteps) {
            stepToRestore = pd.wizard_step;
          }
          setCurrentStep(stepToRestore);
          savedSnapshot.current = JSON.stringify({...merged, wizardStep:stepToRestore});
          setLastSaved(new Date());
        } else {
          const initRes: any = await api.request('/admin/estimates/two-options', {
            method: 'POST',
            body: JSON.stringify({
              ...data,
              wizardStep: currentStep,
            }),
          });
          const est = initRes?.estimate;
          if (est?.id && isMounted) {
            setDbEstimateId(String(est.id));
            setData(prev => ({ ...prev, id: String(est.id), estimateNumber: est.estimate_number }));
            await invalidateCrmGraph(queryClient, 'estimate', {
              estimateId: est.id,
              leadId,
              clientId: data.client.clientId,
            });
          } else if (isMounted) {
            setInitError('Failed to create draft — the server returned an unexpected response.');
          }
        }
      } catch (err: any) {
        console.warn('Failed auto-initializing draft on client select:', err);
        if (isMounted) setInitError(err?.message || 'Could not create estimate draft. Please try again.');
      } finally {
        creatingRef.current = false;
        if (isMounted) setHasLoadedDraft(true);
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [data.client.leadId, dbEstimateId, estimateId, currentStep, totalSteps]);

  // Load existing estimate if editing via estimateId
  useEffect(() => {
    if (!estimateId) return;
    let isMounted = true;
    setIsLoadingEstimate(true);
    setInitError(null);
    (async () => {
      try {
        const res: any = await api.request(`/admin/estimates/${estimateId}`);
        const est = res?.estimate;
        if (est && isMounted) {
          let pd: any = {};
          if (est.proposal_data) {
            pd = typeof est.proposal_data === 'string' ? JSON.parse(est.proposal_data) : est.proposal_data;
          }

          // Build merged client from proposal_data and db columns
          const estClient = pd.client || {};
          const mergedClient: EstimateClient = {
            leadId: String(estClient.leadId || est.lead_id || ''),
            clientId: estClient.clientId ? String(estClient.clientId) : (est.client_id ? String(est.client_id) : undefined),
            name: estClient.name || est.customer_name || '',
            property: estClient.property || est.customer_address || '',
            phone: estClient.phone || est.customer_phone || '',
            email: estClient.email || est.customer_email || '',
            addressSource: estClient.addressSource,
          };

          const merged: TwoOptionsEstimate = {
            ...DEFAULT_ESTIMATE,
            ...pd,
            id: String(est.id),
            estimateNumber: est.estimate_number || pd.estimateNumber,
            status: (est.status || pd.status || 'draft') as 'draft' | 'sent',
            client: mergedClient,
          };

          setData(merged);
          setDbEstimateId(String(est.id));

          // Determine step to resume:
          // 1. If explicit valid step > 0 was in URL on initial mount, use it
          // 2. If wizardStep was saved in proposal_data, resume there (must be >= 1 for existing drafts)
          // 3. Otherwise smart resume:
          //    - If plans configured with pricing, resume at Plans (Step 3)
          //    - Otherwise resume at Client Details (Step 1)
          let stepToRestore = 1;
          if (initialUrlStep !== null && initialUrlStep > 0) {
            stepToRestore = initialUrlStep;
          } else if (typeof pd.wizardStep === 'number' && pd.wizardStep > 0 && pd.wizardStep < totalSteps) {
            stepToRestore = pd.wizardStep;
          } else if (typeof pd.wizard_step === 'number' && pd.wizard_step > 0 && pd.wizard_step < totalSteps) {
            stepToRestore = pd.wizard_step;
          } else if (pd.plans && pd.plans.length > 0 && (pd.plans[0]?.price > 0 || pd.plans[1]?.price > 0)) {
            stepToRestore = 3; // Plans step
          } else {
            stepToRestore = 1; // Details step
          }

          setCurrentStep(stepToRestore);
          savedSnapshot.current = JSON.stringify({...merged, wizardStep:stepToRestore});
          setLastSaved(new Date());
        }
      } catch (err: any) {
        console.error('Failed to load estimate', err);
        if (isMounted) setInitError(err?.message || 'Could not load estimate draft.');
      } finally {
        if (isMounted) {
          setHasLoadedDraft(true);
          setIsLoadingEstimate(false);
        }
      }
    })();
    return () => {
      isMounted = false;
    };
  }, [estimateId, totalSteps]);

  // Data update handler
  const handleDataChange = useCallback((updates: Partial<TwoOptionsEstimate>) => {
    setData(prev => ({ ...prev, ...updates }));
  }, []);

  // Debounced Auto-save (only runs AFTER existing draft has loaded, and when dbEstimateId is set)
  useEffect(() => {
    if (!hasLoadedDraft || !dbEstimateId) return;

    const timer = setTimeout(async () => {
      autosaveTimer.current = null;
      setIsSaving(true);
      setSaveError(null);
      try {
        await saveDraft(dbEstimateId, {...data, wizardStep:currentStep});
      } catch (err) {
        setSaveError(err instanceof Error ? err.message : 'Could not save your changes.');
      } finally {
        setIsSaving(false);
      }
    }, 1200);
    autosaveTimer.current = timer;

    return () => clearTimeout(timer);
  }, [hasLoadedDraft, data, dbEstimateId, currentStep, saveDraft]);

  const handleExit = async () => {
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    setIsLeaving(true);
    setSaveError(null);
    try {
      if (dbEstimateId && hasLoadedDraft) await saveDraft(dbEstimateId, {...data, wizardStep:currentStep});
      onBack?.();
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : 'Could not save your changes.');
    } finally { setIsLeaving(false); }
  };

  const isEstimateSent = Boolean(
    data.status &&
      ['sent', 'accepted', 'declined'].includes(data.status.toLowerCase())
  );

  // Step-level validation:
  // - Step 1: must select a client / lead
  // - Step 6 (Review & Send): estimate must be sent to client before finishing (matching contract wizard)
  const canProceed = (() => {
    if (currentStep === 1) {
      return Boolean(data.client?.leadId || data.client?.name?.trim());
    }
    if (currentStep === totalSteps - 1) {
      return isEstimateSent;
    }
    return true;
  })();

  const handleNext = async () => {
    if (!canProceed) return;

    const nextStep = currentStep + 1;

    // If stepping forward and no DB draft exists yet, initialize it
    if (!dbEstimateId && data.client?.leadId) {
      setIsSaving(true);
      try {
        const res: any = await api.request('/admin/estimates/two-options', {
          method: 'POST',
          body: JSON.stringify({
            ...data,
            wizardStep: nextStep,
          }),
        });
        const est = res?.estimate;
        if (est?.id) {
          setDbEstimateId(String(est.id));
          setData(prev => ({ ...prev, id: String(est.id), estimateNumber: est.estimate_number, wizardStep: nextStep }));
          await invalidateCrmGraph(queryClient, 'estimate', {
            estimateId: est.id,
            leadId: data.client.leadId,
            clientId: data.client.clientId,
          });
        }
      } catch (err) {
        console.error('Failed to initialize draft estimate:', err);
      } finally {
        setIsSaving(false);
      }
    } else if (dbEstimateId && nextStep < totalSteps) {
      // Instantly record step transition
      setData(prev => ({ ...prev, wizardStep: nextStep }));
      void saveDraft(dbEstimateId, {...data, wizardStep:nextStep}).catch((err) => setSaveError(err instanceof Error ? err.message : 'Could not save this step.'));
    }

    if (currentStep < totalSteps - 1) {
      setCurrentStep(nextStep);
    } else {
      await invalidateCrmGraph(queryClient, 'estimate', {
        estimateId: dbEstimateId || undefined,
        leadId: data.client?.leadId || undefined,
        clientId: data.client?.clientId || undefined,
      });
      if (onSuccess) onSuccess();
      onBack?.();
    }
  };

  const handleBack = () => {
    // Prevent navigating back to TemplateStep (step 0) if editing an existing estimate
    const minStep = dbEstimateId || templateSelected ? 1 : 0;
    if (currentStep > minStep) {
      const prevStep = currentStep - 1;
      setCurrentStep(prevStep);
      setData(prev => ({ ...prev, wizardStep: prevStep }));
      if (dbEstimateId) {
        void saveDraft(dbEstimateId, {...data, wizardStep:prevStep}).catch((err) => setSaveError(err instanceof Error ? err.message : 'Could not save this step.'));
      }
    }
  };

  if (isLoadingEstimate) {
    return createPortal(
      <div
        style={{ position: 'fixed' }}
        className={`fixed top-0 right-0 bottom-0 ${isPinned ? 'left-64' : 'left-[72px]'} z-40 flex items-center justify-center light-glass-canvas dark:bg-slate-950/95 backdrop-blur-md select-none`}
      >
        <div className="flex flex-col items-center gap-3">
          <Loader2 size={32} className="animate-spin text-sky-600 dark:text-sky-400" />
          <p className="text-xs font-bold text-slate-700 dark:text-slate-200">Loading estimate draft...</p>
        </div>
      </div>,
      document.body
    );
  }

  return (
    <EstimateWizardLayout
      currentStep={currentStep}
      steps={WIZARD_STEPS.map((step) => step.label)}
      onStepChange={(step) => {
        setCurrentStep(step);
        setData((previous) => ({ ...previous, wizardStep: step }));
      }}
      maxStep={data.client?.leadId || data.client?.name?.trim() ? totalSteps - 1 : 1}
      minStep={dbEstimateId || templateSelected ? 1 : 0}
      onExit={onBack ? () => {void handleExit();} : undefined}
      onPrevious={handleBack}
      onNext={() => {
        void handleNext();
      }}
      previousDisabled={
        currentStep === 0 || ((Boolean(dbEstimateId) || templateSelected) && currentStep === 1)
      }
      nextDisabled={!canProceed}
      nextLabel={currentStep === totalSteps - 1 ? 'Finish' : 'Next Step'}
      nextTitle={
        currentStep === totalSteps - 1 && !canProceed
          ? 'Please send the proposal to the client before clicking Finish'
          : undefined
      }
      saving={isSaving || isLeaving}
      saved={Boolean(lastSaved) && savedSnapshot.current === JSON.stringify({...data,wizardStep:currentStep})}
      busy={isLeaving}
      error={saveError}
      footerHint={
        !canProceed
          ? currentStep === 1
            ? 'Select a client to proceed'
            : 'Send the proposal before finishing'
          : undefined
      }
      preview={
        <PreviewPanel
          estimateId={dbEstimateId}
          data={data}
          currentStep={currentStep}
          previewPage={stepDef.previewPage}
          lastSaved={lastSaved}
          initError={initError}
        />
      }
    >
      {currentStep === 0 && <TemplateStep data={data} onDataChange={handleDataChange} />}
      {currentStep === 1 && <DetailsStep data={data} onDataChange={handleDataChange} />}
      {currentStep === 2 && <Photo2Step data={data} onDataChange={handleDataChange} />}
      {currentStep === 3 && <PlansStep data={data} onDataChange={handleDataChange} />}
      {currentStep === 4 && <AddonsStep data={data} onDataChange={handleDataChange} />}
      {currentStep === 5 && <SpecialPricingStep data={data} onDataChange={handleDataChange} />}
      {currentStep === 6 && <ReviewSendStep data={data} onDataChange={handleDataChange} />}
    </EstimateWizardLayout>
  );
}
