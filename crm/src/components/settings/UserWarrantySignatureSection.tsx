import React, { useState, useEffect } from 'react';
import { Award } from 'lucide-react';
import { useAuth } from '@/context/AuthContext';
import { getMyWarrantySignature, WarrantySignatureMode } from '@/api/warrantiesApi';
import { WarrantySignaturePad } from '@/components/clients/warranties/WarrantySignaturePad';

export function UserWarrantySignatureSection() {
  const { isOwner, can } = useAuth();
  const canIssueWarranties = isOwner || can('warranties.issue') || can('warranties.create');

  const [signerName, setSignerName] = useState('Marc Sarellano');
  const [signatureType, setSignatureType] = useState<WarrantySignatureMode>('typed');
  const [signatureData, setSignatureData] = useState<string | null>(null);

  useEffect(() => {
    if (!canIssueWarranties) return;
    let cancelled = false;
    getMyWarrantySignature()
      .then((profile) => {
        if (cancelled || !profile) return;
        setSignerName(profile.signerName || 'Marc Sarellano');
        setSignatureType(profile.signatureType === 'drawn' ? 'drawn' : 'typed');
        setSignatureData(profile.signatureData || null);
      })
      .catch(() => {
        // Ignore if not yet configured
      });
    return () => {
      cancelled = true;
    };
  }, [canIssueWarranties]);

  if (!canIssueWarranties) return null;

  return (
    <div className="light-glass-card rounded-3xl p-6 border border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-slate-900/60 backdrop-blur-md shadow-xs space-y-4">
      <div className="flex items-center gap-3 pb-3 border-b border-slate-200/70 dark:border-white/10">
        <div className="w-9 h-9 rounded-xl bg-sky-100 dark:bg-sky-950/60 text-sky-700 dark:text-sky-400 flex items-center justify-center">
          <Award size={18} />
        </div>
        <div>
          <h3 className="text-base font-black text-slate-900 dark:text-white">
            Warranty Certificate Representative Signature
          </h3>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure your personal signature and printed name for issuing official Client 360 Warranty Certificates (separate from the Contract Company Signature).
          </p>
        </div>
      </div>

      <WarrantySignaturePad
        signerName={signerName}
        signatureType={signatureType}
        signatureData={signatureData}
        showSignerNameInput
        showSaveDefaultButton
        onChangeSignerName={setSignerName}
        onChangeSignature={(type, data) => {
          setSignatureType(type);
          setSignatureData(data);
        }}
      />
    </div>
  );
}
