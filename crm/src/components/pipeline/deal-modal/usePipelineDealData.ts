import { useState, useCallback, useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { api } from '@/lib/api';
import { invalidateCrmGraph } from '@/lib/cacheSync';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { cleanseAuthor, serializeProfileNote } from '@/lib/noteUtils';
import { ClientContactData } from '@/components/clients/ClientEditContactModal';
import {
  normalizeStoriesValue,
  normalizeHoaValue,
  storiesToBackendPayload,
  hoaToBackendBoolean,
} from '@/utils/propertySpecsUtils';
import { roofSpecsToBackendPayload } from '@/lib/clientAdapter';
import type { RoofSpecs } from '@/types/client360Types';
import type { BackendLead } from '@/types/backendTypes';
import { ModalDeal } from './types';
import { DealActivity } from './DealTimelineTab';

export function usePipelineDealData(
  deal: ModalDeal | null,
  isOpen: boolean,
  onUpdateDeal?: (updated: never) => void
) {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { toast } = useToast();

  const [leadDetail, setLeadDetail] = useState<BackendLead | null>(null);
  const [activities, setActivities] = useState<DealActivity[]>([]);
  const [isLoadingDetails, setIsLoadingDetails] = useState(false);
  const [notes, setNotes] = useState('');
  const [isClaiming, setIsClaiming] = useState(false);
  const [localContact, setLocalContact] = useState<{
    name?: string;
    phone?: string;
    email?: string;
    address?: string;
    city?: string;
    zip?: string;
    stories?: string;
    hoaCommunity?: string;
    roofType?: string;
    roofSqf?: number;
    roofAge?: string;
  }>({});

  const cleanAuthor = cleanseAuthor(user?.name, user?.role);
  const authorName = cleanAuthor.name;
  const authorRole = cleanAuthor.role || 'Owner';

  const fetchLeadData = useCallback(async (dealId: string | number) => {
    if (!dealId) return;
    setIsLoadingDetails(true);
    const activitiesPromise = Promise.resolve()
      .then(() => api.getLeadActivities(dealId))
      .catch(() => null);

    try {
      // 1. Fetch lead details
      const leadRes = await api.getLead(dealId);
      const lead: BackendLead | undefined = leadRes?.lead;
      if (lead) {
        // Resolve client ID from lead or deal
        const resolvedClientId =
          lead.client_id || deal?.clientId || deal?.client_id;

        let clientNotes: string | null = null;
        let mergedLead: BackendLead = { ...lead };

        if (resolvedClientId) {
          try {
            const clientRes = await api.getClient(resolvedClientId);
            const c = clientRes?.client;
            if (c) {
              if (c.notes) clientNotes = c.notes;
              mergedLead = {
                ...mergedLead,
                property_type: c.property_type ?? mergedLead.property_type,
                stories: c.stories ?? mergedLead.stories,
                hoa: c.hoa !== undefined && c.hoa !== null ? Boolean(c.hoa) : mergedLead.hoa,
                roof_type: c.roof_type || mergedLead.roof_type,
                roof_sqf: c.roof_sqf ?? mergedLead.roof_sqf,
                roof_age: c.roof_age ?? mergedLead.roof_age,
              };
            }
          } catch {
            // Client fetch error, fallback to lead fields
          }
        }

        setLeadDetail(mergedLead);

        // Prioritize client record notes (source of truth), then lead notes, then deal notes
        const finalNotes = clientNotes || lead.notes || deal?.notes || '';
        setNotes(finalNotes);
      } else {
        // If not found as lead, try as client record directly
        try {
          const clientRes = await api.getClient(dealId);
          const c = clientRes?.client;
          if (c) {
            setNotes(c.notes || deal?.notes || '');
            setLeadDetail({
              id: Number(c.id),
              client_id: Number(c.id),
              full_name: c.full_name,
              phone: c.phone,
              email: c.email,
              address: c.address,
              city: c.city,
              zip: c.zip,
              status: c.status || 'new',
              created_at: c.created_at,
              property_type: c.property_type,
              stories: c.stories,
              hoa: c.hoa,
              roof_type: c.roof_type,
              roof_sqf: c.roof_sqf,
              roof_age: c.roof_age,
            });
          } else if (deal?.notes) {
            setNotes(deal.notes);
          }
        } catch {
          if (deal?.notes) setNotes(deal.notes);
        }
      }
    } catch {
      // If getLead failed, attempt fetching client record
      const resolvedClientId =
        deal?.clientId || deal?.client_id || dealId;
      if (resolvedClientId) {
        try {
          const clientRes = await api.getClient(resolvedClientId);
          if (clientRes?.client?.notes) {
            setNotes(clientRes.client.notes);
          } else if (deal?.notes) {
            setNotes(deal.notes);
          }
        } catch {
          if (deal?.notes) setNotes(deal.notes);
        }
      } else if (deal?.notes) {
        setNotes(deal.notes);
      }
    }

    try {
      const actRes = await activitiesPromise;
      if (actRes?.activities && Array.isArray(actRes.activities)) {
        setActivities(actRes.activities);
      }
    } finally {
      setIsLoadingDetails(false);
    }
  }, [deal]);

  useEffect(() => {
    if (isOpen && deal?.id) {
      fetchLeadData(deal.id);
    } else {
      setLeadDetail(null);
      setActivities([]);
      setLocalContact({});
    }
  }, [isOpen, deal?.id, fetchLeadData]);

  const resolvedClientId =
    leadDetail?.client_id || deal?.clientId || deal?.client_id;

  const handleClaim = async () => {
    if (isClaiming || !deal?.id) return;
    setIsClaiming(true);
    try {
      await api.claimLead(deal.id);
      await fetchLeadData(deal.id);
      invalidateCrmGraph(queryClient, 'lead', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      if (onUpdateDeal) {
        onUpdateDeal({
          ...deal,
          assignedToUserId: user?.id,
          assignedToName: user?.name,
          estimator: {
            name: user?.name || 'Assigned',
            avatar: user?.avatar_url || '',
            role: 'Estimator',
          },
        } as never);
      }
      toast.success('Lead claimed successfully');
    } catch {
      toast.error('Failed to claim lead');
    } finally {
      setIsClaiming(false);
    }
  };

  const handleSaveContact = async (data: ClientContactData) => {
    if (!deal?.id) return;
    try {
      const storiesPayload =
        data.stories !== undefined ? storiesToBackendPayload(data.stories) : null;
      const hoaBool =
        data.hoaCommunity !== undefined ? hoaToBackendBoolean(data.hoaCommunity) : undefined;
      const normStories =
        data.stories !== undefined ? normalizeStoriesValue(data.stories) : undefined;
      const normHoa =
        data.hoaCommunity !== undefined ? normalizeHoaValue(data.hoaCommunity) : undefined;

      const leadUpdateBody: Record<string, unknown> = {
        full_name: data.name,
        email: data.email,
        phone: data.phone,
        address: data.address,
        city: data.city,
        zip: data.zip,
      };
      if (storiesPayload) {
        leadUpdateBody.stories = storiesPayload.stories;
        leadUpdateBody.property_type = storiesPayload.property_type;
      }
      if (hoaBool !== undefined) {
        leadUpdateBody.hoa = hoaBool;
      }
      if (data.roofMaterial !== undefined) {
        leadUpdateBody.roof_type = data.roofMaterial;
      }
      if (data.roofAreaSqFt !== undefined) {
        leadUpdateBody.roof_sqf = data.roofAreaSqFt;
      }
      if (data.roofAgeYears !== undefined) {
        leadUpdateBody.roof_age = data.roofAgeYears;
      }

      // 1. Update lead via leads API
      await api.updateLead(deal.id, leadUpdateBody as Parameters<typeof api.updateLead>[1]);

      // 2. Directly sync to Client 360 record if client ID is known
      const targetClientId =
        leadDetail?.client_id || deal?.clientId || deal?.client_id;
      if (targetClientId) {
        try {
          const clientUpdateBody: Record<string, unknown> = {
            full_name: data.name,
            email: data.email,
            phone: data.phone,
            address: data.address,
            city: data.city,
            zip: data.zip,
          };
          if (storiesPayload) {
            clientUpdateBody.stories = storiesPayload.stories;
            clientUpdateBody.property_type = storiesPayload.property_type;
          }
          if (hoaBool !== undefined) {
            clientUpdateBody.hoa = hoaBool;
          }
          if (data.roofMaterial !== undefined) {
            clientUpdateBody.roof_type = data.roofMaterial;
          }
          if (data.roofAreaSqFt !== undefined) {
            clientUpdateBody.roof_sqf = data.roofAreaSqFt;
          }
          if (data.roofAgeYears !== undefined) {
            clientUpdateBody.roof_age = data.roofAgeYears;
          }
          await api.updateClient(
            targetClientId,
            clientUpdateBody as Parameters<typeof api.updateClient>[1]
          );
        } catch {
          // Backend lead sync already synchronizes to clients table
        }
      }

      const effectiveCid = (targetClientId || resolvedClientId) ?? undefined;
      invalidateCrmGraph(queryClient, 'lead', { clientId: effectiveCid, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'client', { clientId: effectiveCid, leadId: deal?.id });

      setLocalContact((prev) => ({
        ...prev,
        name: data.name,
        phone: data.phone,
        email: data.email,
        address: data.address,
        city: data.city,
        zip: data.zip,
        ...(normStories !== undefined ? { stories: normStories } : {}),
        ...(normHoa !== undefined ? { hoaCommunity: normHoa } : {}),
        ...(data.roofMaterial !== undefined ? { roofType: data.roofMaterial } : {}),
        ...(data.roofAreaSqFt !== undefined ? { roofSqf: data.roofAreaSqFt } : {}),
        ...(data.roofAgeYears !== undefined ? { roofAge: `${data.roofAgeYears} Years` } : {}),
      }));

      setLeadDetail((prev) =>
        prev
          ? {
              ...prev,
              full_name: data.name,
              phone: data.phone,
              email: data.email,
              address: data.address,
              city: data.city,
              zip: data.zip,
              ...(storiesPayload
                ? {
                    stories: storiesPayload.stories,
                    property_type: storiesPayload.property_type,
                  }
                : {}),
              ...(hoaBool !== undefined ? { hoa: hoaBool } : {}),
              ...(data.roofMaterial !== undefined ? { roof_type: data.roofMaterial } : {}),
              ...(data.roofAreaSqFt !== undefined ? { roof_sqf: data.roofAreaSqFt } : {}),
              ...(data.roofAgeYears !== undefined ? { roof_age: data.roofAgeYears } : {}),
            }
          : prev
      );

      const locationStr = data.address
        ? `${data.address}${data.city ? `, ${data.city}` : ''}`
        : data.city
        ? `${data.city}, CA`
        : 'No address provided';

      if (onUpdateDeal) {
        onUpdateDeal({
          ...deal,
          name: data.name,
          phone: data.phone,
          email: data.email,
          address: data.address,
          city: data.city,
          zip: data.zip,
          location: locationStr,
          ...(normStories !== undefined
            ? { stories: normStories, propertyType: storiesPayload?.property_type }
            : {}),
          ...(normHoa !== undefined ? { hoaCommunity: normHoa, hoa: hoaBool } : {}),
          ...(data.roofAreaSqFt !== undefined
            ? { roofSqf: data.roofAreaSqFt, roof_sqf: data.roofAreaSqFt }
            : {}),
        } as never);
      }
      toast.success('Profile updated and synced with Client 360');
    } catch (err: unknown) {
      toast.error('Failed to update profile info');
      throw err;
    }
  };

  const handleSaveSpecs = async (specs: Partial<RoofSpecs>) => {
    if (!deal?.id) return;
    try {
      const payload = roofSpecsToBackendPayload(specs);
      await api.updateLead(deal.id, payload as Parameters<typeof api.updateLead>[1]);

      const targetClientId =
        leadDetail?.client_id || deal?.clientId || deal?.client_id;
      if (targetClientId) {
        try {
          await api.updateClient(
            targetClientId,
            payload as Parameters<typeof api.updateClient>[1]
          );
        } catch {
          // Backend lead sync already synchronizes to clients table
        }
      }

      const normStories =
        specs.stories !== undefined ? normalizeStoriesValue(specs.stories) : undefined;
      const normHoa =
        specs.hoaCommunity !== undefined ? normalizeHoaValue(specs.hoaCommunity) : undefined;
      const parsedSqf =
        typeof payload.roof_sqf === 'number' ? payload.roof_sqf : undefined;

      setLocalContact((prev) => ({
        ...prev,
        ...(specs.address !== undefined ? { address: specs.address } : {}),
        ...(typeof payload.city === 'string' ? { city: payload.city } : {}),
        ...(typeof payload.zip === 'string' ? { zip: payload.zip } : {}),
        ...(normStories !== undefined ? { stories: normStories } : {}),
        ...(normHoa !== undefined ? { hoaCommunity: normHoa } : {}),
        ...(specs.roofMaterial !== undefined ? { roofType: specs.roofMaterial } : {}),
        ...(specs.roofAgeYears !== undefined ? { roofAge: `${specs.roofAgeYears} Years` } : {}),
      }));

      setLeadDetail((prev) =>
        prev
          ? {
              ...prev,
              ...(typeof payload.address === 'string' ? { address: payload.address } : {}),
              ...(typeof payload.city === 'string' ? { city: payload.city } : {}),
              ...(typeof payload.zip === 'string' ? { zip: payload.zip } : {}),
              ...(typeof payload.roof_type === 'string' ? { roof_type: payload.roof_type } : {}),
              ...(parsedSqf !== undefined ? { roof_sqf: parsedSqf } : {}),
              ...(typeof payload.roof_age === 'number' ? { roof_age: payload.roof_age } : {}),
              ...(typeof payload.stories === 'number' ? { stories: payload.stories } : {}),
              ...(typeof payload.property_type === 'string'
                ? { property_type: payload.property_type }
                : {}),
              ...(typeof payload.hoa === 'boolean' ? { hoa: payload.hoa } : {}),
            }
          : prev
      );

      if (onUpdateDeal) {
        onUpdateDeal({
          ...deal,
          ...(specs.address !== undefined ? { address: specs.address } : {}),
          ...(typeof payload.city === 'string' ? { city: payload.city } : {}),
          ...(typeof payload.zip === 'string' ? { zip: payload.zip } : {}),
          ...(parsedSqf !== undefined ? { roofSqf: parsedSqf, roof_sqf: parsedSqf } : {}),
          ...(normStories !== undefined
            ? { stories: normStories, propertyType: String(payload.property_type ?? normStories) }
            : {}),
          ...(normHoa !== undefined
            ? { hoaCommunity: normHoa, hoa: Boolean(payload.hoa) }
            : {}),
        } as never);
      }

      const effectiveCid = (targetClientId || resolvedClientId) ?? undefined;
      invalidateCrmGraph(queryClient, 'lead', { clientId: effectiveCid, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'client', { clientId: effectiveCid, leadId: deal?.id });

      toast.success('Property specifications saved and synced with Client 360');
    } catch (err: unknown) {
      toast.error('Failed to update property specifications');
      throw err;
    }
  };

  const handleUpdateDealValue = async (amount: number) => {
    if (!deal?.id) return;
    try {
      const res = await api.updateLead(deal.id, { estimated_value: amount });
      const newEstVal =
        res?.lead?.estimated_value != null ? Number(res.lead.estimated_value) : amount;
      setLeadDetail((prev) =>
        prev
          ? {
              ...prev,
              estimated_value: newEstVal,
              raw_estimated_value: newEstVal,
              contract_value: newEstVal,
            }
          : prev
      );
      if (onUpdateDeal) {
        onUpdateDeal({
          ...deal,
          value: newEstVal,
          estimatedValue: newEstVal,
          contractValue: newEstVal,
        } as never);
      }
      invalidateCrmGraph(queryClient, 'lead', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'client', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'job', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      toast.success(`Deal value updated: $${newEstVal.toLocaleString()}`);
    } catch {
      toast.error('Failed to update deal value.');
    }
  };

  const handleUpdateSqft = async (sqf: number) => {
    if (!deal?.id) return;
    try {
      const res = await api.updateLead(deal.id, { roof_sqf: sqf });
      const newEstVal =
        res?.lead?.estimated_value != null
          ? Number(res.lead.estimated_value)
          : leadDetail?.estimated_value != null
            ? Number(leadDetail.estimated_value)
            : deal.estimatedValue ?? Math.round(sqf * 6.5);
      const newSquares =
        res?.lead?.roof_squares != null
          ? Number(res.lead.roof_squares)
          : Math.round((sqf / 100) * 10) / 10;
      setLeadDetail((prev) =>
        prev
          ? {
              ...prev,
              roof_sqf: sqf,
              roof_squares: newSquares,
              estimated_value: newEstVal,
              raw_estimated_value: newEstVal,
            }
          : prev
      );
      if (onUpdateDeal) {
        onUpdateDeal({
          ...deal,
          roofSqf: sqf,
          value: newEstVal,
          estimatedValue: newEstVal,
        } as never);
      }
      invalidateCrmGraph(queryClient, 'lead', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      toast.success(`Roof size updated: ${sqf.toLocaleString()} sq ft`);
    } catch {
      toast.error('Failed to update roof sq ft.');
    }
  };

  const handleScheduleAppointment = async (dateTime: string) => {
    if (!dateTime || !deal?.id) return;
    try {
      const isoDatetime = new Date(dateTime).toISOString();
      await api.updateLead(deal.id, { site_visit_scheduled_at: isoDatetime });
      const currentStage = leadDetail?.pipeline_stage || deal.stageId || '';
      const preScheduleStages = ['stage_1_lead_gen', 'stage_2_initial_contact', 'new_leads', 'contacted', 'initial_call', 'cold_lead'];
      if (preScheduleStages.some((s) => currentStage.includes(s) || currentStage === s)) {
        await api.updateLead(deal.id, { pipeline_stage: 'stage_3_site_visit_estimate' });
      }
      await fetchLeadData(deal.id);
      invalidateCrmGraph(queryClient, 'lead', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'calendar');
      if (onUpdateDeal) onUpdateDeal({ ...deal, siteVisitScheduledAt: isoDatetime } as never);
      toast.success('Appointment scheduled');
    } catch {
      toast.error('Failed to schedule appointment');
    }
  };

  const handleCancelAppointment = async () => {
    if (!deal?.id) return;
    if (!window.confirm('Cancel this appointment? The lead will remain in its current stage.')) return;
    try {
      await api.updateLead(deal.id, { site_visit_scheduled_at: null });
      await fetchLeadData(deal.id);
      invalidateCrmGraph(queryClient, 'lead', { clientId: resolvedClientId ?? undefined, leadId: deal?.id });
      invalidateCrmGraph(queryClient, 'calendar');
      if (onUpdateDeal) onUpdateDeal({ ...deal, siteVisitScheduledAt: null } as never);
      toast.success('Appointment cancelled');
    } catch {
      toast.error('Failed to cancel appointment');
    }
  };

  const handleLogTouchpoint = async (
    method: 'call' | 'sms' | 'email' | 'meeting' | 'note',
    logNotes: string
  ) => {
    if (!deal?.id || !logNotes.trim()) return;
    const typeLabel = method.toUpperCase();
    const title = `${typeLabel} Touchpoint Logged`;
    const serialized = serializeProfileNote(`${typeLabel}: ${logNotes.trim()}`, authorName, authorRole);

    try {
      await api.addLeadActivity(deal.id, {
        title,
        description: logNotes.trim(),
        activityType: method === 'note' ? 'note' : 'communication',
      });

      const updatedNotes = notes ? `${notes}\n\n${serialized}` : serialized;
      setNotes(updatedNotes);
      await api.updateLead(deal.id, { notes: updatedNotes });

      const targetCid =
        leadDetail?.client_id || deal?.clientId || deal?.client_id;
      if (targetCid) {
        try {
          await api.updateClient(targetCid, { notes: updatedNotes });
        } catch {}
      }

      invalidateCrmGraph(queryClient, 'lead', { clientId: (targetCid || resolvedClientId) ?? undefined, leadId: deal?.id });
      await fetchLeadData(deal.id);
      toast.success('Touchpoint logged');
    } catch {
      toast.error('Failed to log touchpoint');
    }
  };

  const handleAddNote = async (serializedNote: string, plainContent?: string) => {
    const updated = notes ? `${notes}\n\n${serializedNote}` : serializedNote;
    const leadId = deal?.id;
    const clientId =
      leadDetail?.client_id || deal?.clientId || deal?.client_id;

    if (!leadId && !clientId) {
      toast.error('No record ID found to save note');
      throw new Error('No record ID found to save note');
    }

    try {
      let saved = false;

      // 1. Save directly to client record if client_id is available
      if (clientId) {
        try {
          await api.updateClient(clientId, { notes: updated });
          saved = true;
        } catch (clientErr) {
          console.warn('Failed to update client directly, saving via lead:', clientErr);
        }
      }

      // 2. Save to lead record if leadId is available
      if (leadId) {
        const leadRes = await api.updateLead(leadId, { notes: updated });
        saved = true;

        // If lead had a client_id returned or discovered, update client record too
        const returnedCid = leadRes?.lead?.client_id || clientId;
        if (returnedCid && !clientId) {
          try {
            await api.updateClient(returnedCid, { notes: updated });
          } catch {}
        }

        try {
          await api.addLeadActivity(leadId, {
            title: 'Field Note Added',
            description: plainContent || serializedNote,
            activityType: 'note',
          });
        } catch {}
      }

      if (!saved) {
        throw new Error('Failed to save field note to client or lead record');
      }

      // Update state and notify parent views
      setNotes(updated);
      if (onUpdateDeal && deal) {
        onUpdateDeal({ ...deal, notes: updated } as never);
      }

      // Invalidate relevant react-query caches
      invalidateCrmGraph(queryClient, 'lead', { clientId: (clientId || resolvedClientId) ?? undefined, leadId: deal?.id });

      await fetchLeadData(leadId || clientId!);
      toast.success('Field note saved to client record');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save field note to client record';
      toast.error(msg);
      throw err; // Re-throw so ProfileNotesFeed can roll back optimistic changes
    }
  };

  const handleEditNote = async (
    _noteId: string,
    updatedAllNotes: string,
    _editedContent?: string
  ) => {
    const leadId = deal?.id;
    const clientId =
      leadDetail?.client_id || deal?.clientId || deal?.client_id;

    if (!leadId && !clientId) {
      toast.error('No record ID found to update note');
      throw new Error('No record ID found to update note');
    }

    try {
      let saved = false;

      // 1. Update client record
      if (clientId) {
        try {
          await api.updateClient(clientId, { notes: updatedAllNotes });
          saved = true;
        } catch (clientErr) {
          console.warn('Failed to update client directly, saving via lead:', clientErr);
        }
      }

      // 2. Update lead record
      if (leadId) {
        const leadRes = await api.updateLead(leadId, { notes: updatedAllNotes });
        saved = true;

        const returnedCid = leadRes?.lead?.client_id || clientId;
        if (returnedCid && !clientId) {
          try {
            await api.updateClient(returnedCid, { notes: updatedAllNotes });
          } catch {}
        }
      }

      if (!saved) {
        throw new Error('Failed to update field note on client or lead record');
      }

      // Update state and notify parent views
      setNotes(updatedAllNotes);
      if (onUpdateDeal && deal) {
        onUpdateDeal({ ...deal, notes: updatedAllNotes } as never);
      }

      // Invalidate relevant react-query caches
      invalidateCrmGraph(queryClient, 'lead', { clientId: (clientId || resolvedClientId) ?? undefined, leadId: deal?.id });

      await fetchLeadData(leadId || clientId!);
      toast.success('Field note updated on client record');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to update field note';
      toast.error(msg);
      throw err; // Re-throw so ProfileNotesFeed can roll back
    }
  };

  return {
    leadDetail,
    resolvedClientId,
    activities,
    isLoadingDetails,
    notes,
    isClaiming,
    localContact,
    fetchLeadData,
    handleClaim,
    handleSaveContact,
    handleSaveSpecs,
    handleUpdateDealValue,
    handleUpdateSqft,
    handleScheduleAppointment,
    handleCancelAppointment,
    handleLogTouchpoint,
    handleAddNote,
    handleEditNote,
  };
}
