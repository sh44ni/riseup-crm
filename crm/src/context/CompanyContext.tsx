import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { CompanyProfile } from '@/types/settingsTypes';
import { INITIAL_COMPANY_PROFILE } from '@/shared/config/company';
import { api } from '@/lib/api';

interface CompanyContextType {
  company: CompanyProfile;
  updateCompany: (updated: Partial<CompanyProfile> | CompanyProfile) => void;
  resetCompany: () => void;
  // Computed helpers for quick consumption across all CRM modules
  companyName: string;
  legalName: string;
  dba: string;
  licenseNumber: string;
  licenseType: string;
  hqAddress: string;
  yardAddress: string;
  publicPhone: string;
  dispatchHotline: string;
  primaryEmail: string;
  dispatchEmail: string;
  websiteUrl: string;
  city: string;
  taxRateDefault: number;
  taxRateOceanside: number;
}

const CompanyContext = createContext<CompanyContextType | undefined>(undefined);

const STORAGE_KEY = 'rise_up_company_profile';

export function CompanyProvider({ children }: { children: React.ReactNode }) {
  const [company, setCompanyState] = useState<CompanyProfile>(INITIAL_COMPANY_PROFILE);

  // Load from API on mount
  useEffect(() => {
    async function fetchCompany() {
      try {
        const { getSettings } = await import('@/api/systemApi');
        const settings = await getSettings();
        if (settings.company_profile) {
          setCompanyState({ ...INITIAL_COMPANY_PROFILE, ...settings.company_profile });
        }
      } catch (err) {
        console.warn('Failed to load company profile from API', err);
      }
    }
    fetchCompany();
  }, []);

  // Keep state synchronized across tabs, windows, and modules
  useEffect(() => {
    const handleCustomEvent = (e: Event) => {
      const custom = e as CustomEvent<CompanyProfile>;
      if (custom.detail) {
        setCompanyState(custom.detail);
      }
    };

    window.addEventListener('company_profile_updated', handleCustomEvent);
    return () => {
      window.removeEventListener('company_profile_updated', handleCustomEvent);
    };
  }, []);

  const updateCompany = useCallback((updated: Partial<CompanyProfile> | CompanyProfile) => {
    setCompanyState((prev) => {
      const next = { ...prev, ...updated };
      try {
        import('@/api/systemApi').then(({ updateSettings }) => {
          updateSettings('company_profile', next).catch(err => {
             console.error('Failed to save company profile to API', err);
          });
        });
        window.dispatchEvent(new CustomEvent('company_profile_updated', { detail: next }));
      } catch (err) {
        console.error('Failed to dispatch update', err);
      }
      return next;
    });
  }, []);

  const resetCompany = useCallback(() => {
    setCompanyState(INITIAL_COMPANY_PROFILE);
    try {
      import('@/api/systemApi').then(({ updateSettings }) => {
        updateSettings('company_profile', INITIAL_COMPANY_PROFILE).catch(err => {
           console.error('Failed to save company profile to API', err);
        });
      });
      window.dispatchEvent(new CustomEvent('company_profile_updated', { detail: INITIAL_COMPANY_PROFILE }));
    } catch (err) {
      console.error('Failed to reset company profile', err);
    }
  }, []);

  // Derive city from HQ address if available
  const city = React.useMemo(() => {
    if (!company.hqAddress) return 'Oceanside';
    const parts = company.hqAddress.split(',').map((s) => s.trim());
    if (parts.length >= 3) {
      return parts[parts.length - 2].replace(/\bCA\b.*$/i, '').trim() || parts[parts.length - 2];
    }
    return parts[0] || 'Oceanside';
  }, [company.hqAddress]);

  const value = React.useMemo(
    () => ({
      company,
      updateCompany,
      resetCompany,
      companyName: company.dba || company.legalName || 'Rise Up Roofing',
      legalName: company.legalName || 'Rise Up Roofing & Solar LLC',
      dba: company.dba || 'Rise Up Roofing',
      licenseNumber: company.licenseNumber || 'CSLB #1115874',
      licenseType: company.licenseType || 'Class C-39 Roofing Contractor',
      hqAddress: company.hqAddress || '',
      yardAddress: company.yardAddress || '',
      publicPhone: company.publicPhone || '(760) 842-7890',
      dispatchHotline: company.dispatchHotline || '(760) 842-7899',
      primaryEmail: company.primaryEmail || 'info@riseuproofing.com',
      dispatchEmail: company.dispatchEmail || 'dispatch@riseuproofing.com',
      websiteUrl: company.websiteUrl || 'https://riseuproofing.com',
      city,
      taxRateDefault: company.taxRateDefault ?? 7.75,
      taxRateOceanside: company.taxRateOceanside ?? 8.25,
    }),
    [company, updateCompany, resetCompany, city]
  );

  return <CompanyContext.Provider value={value}>{children}</CompanyContext.Provider>;
}

const DEFAULT_COMPANY_CONTEXT: CompanyContextType = {
  company: INITIAL_COMPANY_PROFILE,
  updateCompany: () => {},
  resetCompany: () => {},
  companyName: INITIAL_COMPANY_PROFILE.dba || INITIAL_COMPANY_PROFILE.legalName || 'Rise Up Roofing',
  legalName: INITIAL_COMPANY_PROFILE.legalName || 'Rise Up Roofing & Solar LLC',
  dba: INITIAL_COMPANY_PROFILE.dba || 'Rise Up Roofing',
  licenseNumber: INITIAL_COMPANY_PROFILE.licenseNumber || 'CSLB #1115874',
  licenseType: INITIAL_COMPANY_PROFILE.licenseType || 'Class C-39 Roofing Contractor',
  hqAddress: INITIAL_COMPANY_PROFILE.hqAddress || '',
  yardAddress: INITIAL_COMPANY_PROFILE.yardAddress || '',
  publicPhone: INITIAL_COMPANY_PROFILE.publicPhone || '(760) 842-7890',
  dispatchHotline: INITIAL_COMPANY_PROFILE.dispatchHotline || '(760) 842-7899',
  primaryEmail: INITIAL_COMPANY_PROFILE.primaryEmail || 'info@riseuproofing.com',
  dispatchEmail: INITIAL_COMPANY_PROFILE.dispatchEmail || 'dispatch@riseuproofing.com',
  websiteUrl: INITIAL_COMPANY_PROFILE.websiteUrl || 'https://riseuproofing.com',
  city: 'Oceanside',
  taxRateDefault: INITIAL_COMPANY_PROFILE.taxRateDefault ?? 7.75,
  taxRateOceanside: INITIAL_COMPANY_PROFILE.taxRateOceanside ?? 8.25,
};

export function useCompany() {
  const context = useContext(CompanyContext);
  return context ?? DEFAULT_COMPANY_CONTEXT;
}
