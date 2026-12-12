import React, { useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ShieldCheck,
  Download,
  ExternalLink,
  CheckCircle2,
  Home,
  X,
  Printer,
} from 'lucide-react';
import { DevelopmentInProgressBanner } from '@/components/common/DevelopmentInProgressBanner';
import { CrmPageHero } from '@/components/common/CrmPageHero';
import { useCompany } from '@/context/CompanyContext';
import { useToast } from '@/context/ToastContext';

interface WarrantyItem {
  id: string;
  client: string;
  address: string;
  system: string;
  warrantyType: string;
  workmanship: string;
  issuedDate: string;
  status: string;
  cslbBadge: string;
}

function WarrantiesPage() {
  const { toast } = useToast();
  const { dba, licenseNumber } = useCompany();
  const companyName = dba || 'Rise Up';
  const licenseBadgeText = licenseNumber ? `CSLB #${licenseNumber}` : 'CSLB #1115874';
  const [search, setSearch] = useState('');
  const [selectedWarranty, setSelectedWarranty] = useState<WarrantyItem | null>(null);

  const WARRANTIES: WarrantyItem[] = [
    {
      id: 'WAR-9201',
      client: 'Marcus & Elena Bradley',
      address: '1420 Highland Dr, Carlsbad, CA',
      system: 'Owens Corning TruDefinition Duration (Onyx Black)',
      warrantyType: 'Platinum Protection 50-Year Non-Prorated',
      workmanship: `10-Year ${companyName} Certified Workmanship`,
      issuedDate: 'Sep 02, 2026',
      status: 'Registered & Active',
      cslbBadge: licenseBadgeText,
    },
    {
      id: 'WAR-9198',
      client: 'Jonathan Sterling',
      address: '882 Vista Way, Oceanside, CA',
      system: 'GAF Timberline HDZ (Pewter Gray)',
      warrantyType: 'GAF Golden Pledge 50-Year Warranty',
      workmanship: `10-Year ${companyName} Certified Workmanship`,
      issuedDate: 'Aug 28, 2026',
      status: 'Registered & Active',
      cslbBadge: licenseBadgeText,
    },
    {
      id: 'WAR-9185',
      client: 'Carlos & Sofia Morales',
      address: '3104 Ocean Crest Dr, Encinitas, CA',
      system: 'Eagle Concrete Spanish S-Tile (Terracotta)',
      warrantyType: 'Eagle Roofing Products Lifetime Limited',
      workmanship: `10-Year ${companyName} Certified Workmanship`,
      issuedDate: 'Aug 14, 2026',
      status: 'Registered & Active',
      cslbBadge: licenseBadgeText,
    },
    {
      id: 'WAR-9172',
      client: 'David Henderson',
      address: '2214 Sunset Blvd, Oceanside, CA',
      system: 'Carlisle Sure-Weld 60-mil White TPO Flat Roof',
      warrantyType: 'Carlisle 20-Year Total System Warranty',
      workmanship: `10-Year ${companyName} Certified Workmanship`,
      issuedDate: 'Jul 30, 2026',
      status: 'Registered & Active',
      cslbBadge: licenseBadgeText,
    },
  ];

  const q = search.trim().toLowerCase();
  const filtered = WARRANTIES.filter(
    (w) =>
      !q ||
      w.client.toLowerCase().includes(q) ||
      w.address.toLowerCase().includes(q) ||
      w.system.toLowerCase().includes(q) ||
      w.warrantyType.toLowerCase().includes(q) ||
      w.id.toLowerCase().includes(q)
  );

  return (
    <div className="space-y-6 w-full select-none pb-24">
      <CrmPageHero
        pageId="warranties"
        defaultEyebrow="Guarantees & Compliance"
        defaultTitle="Roofing Warranties & Protection"
        defaultSubtitle="50-year non-prorated manufacturer warranties and Rise Up 10-year workmanship certificates"
        searchValue={search}
        onSearchChange={setSearch}
        onSearchClear={() => setSearch('')}
        searchPlaceholder="Search certificates, clients, addresses..."
        bottomRightBadges={
          <div className="flex items-center gap-2 text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-50/90 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60 shadow-2xs">
              <ShieldCheck size={11} className="text-sky-600 dark:text-sky-400" />
              <span>Class C-39 Certified</span>
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50/90 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shadow-2xs">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
              <span>{filtered.length} Active Guarantees</span>
            </span>
          </div>
        }
      />

      <DevelopmentInProgressBanner
        moduleName="Roofing Warranties & Manufacturer Guarantees"
        expectedVersion="v3.2 Warranty Sprint"
        description="This warranty management module is currently undergoing active engineering. Automated GAF Golden Pledge and Owens Corning API registration feeds will be live in the upcoming release."
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {filtered.map((w) => (
          <div
            key={w.id}
            className="light-glass-card glossy-sheen rounded-3xl p-6 border border-slate-200/80 dark:border-white/10 shadow-xs hover:shadow-md transition-all space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-md bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800/60">
                  {w.id}
                </span>
                <h3 className="font-bold text-sm text-slate-900 dark:text-white mt-1.5 flex items-center gap-2">
                  <span>{w.client}</span>
                  <span className="text-[10px] px-1.5 py-0.2 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 font-bold border border-emerald-200 dark:border-emerald-800/60">
                    {w.cslbBadge}
                  </span>
                </h3>
                <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-1.5 mt-0.5">
                  <Home size={12} className="text-[#087CAE] dark:text-sky-400" />
                  <span>{w.address}</span>
                </div>
              </div>

              <span className="px-2.5 py-1 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-800 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/60 font-bold text-[10px] flex items-center gap-1">
                <CheckCircle2 size={11} />
                <span>{w.status}</span>
              </span>
            </div>

            <div className="p-4 rounded-2xl modal-inner-tile space-y-2 text-xs">
              <div className="font-bold text-slate-800 dark:text-slate-100">{w.system}</div>
              <div className="pt-1 flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span className="text-slate-400 dark:text-slate-500">Manufacturer Coverage:</span>
                <span className="font-semibold text-slate-900 dark:text-white">{w.warrantyType}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span className="text-slate-400 dark:text-slate-500">Workmanship:</span>
                <span className="font-semibold text-[#087CAE] dark:text-sky-400">{w.workmanship}</span>
              </div>
              <div className="flex items-center justify-between text-[11px] text-slate-600 dark:text-slate-300">
                <span className="text-slate-400 dark:text-slate-500">Issued On:</span>
                <span className="font-medium text-slate-700 dark:text-slate-200">{w.issuedDate}</span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setSelectedWarranty(w)}
                className="px-3.5 py-2 rounded-xl liquid-glass-btn text-slate-700 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              >
                <ExternalLink size={13} />
                <span>View Details</span>
              </button>
              <button
                type="button"
                onClick={() => toast.success(`Downloading official warranty certificate for ${w.client}...`)}
                className="px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 hover:bg-slate-800 dark:hover:bg-sky-500 text-white text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs cursor-pointer"
              >
                <Download size={13} />
                <span>Download Certificate (PDF)</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {selectedWarranty &&
        createPortal(
          <div onClick={() => setSelectedWarranty(null)} className="fixed inset-0 z-[99999] modal-backdrop-enter flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-md">
            <div onClick={(e) => e.stopPropagation()} className="modal-glass-shell modal-spring-enter rounded-3xl w-full max-w-lg p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-slate-200/80 dark:border-white/10 pb-3">
                <div className="flex items-center gap-2">
                  <ShieldCheck size={18} className="text-emerald-600 dark:text-emerald-400" />
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">Certificate {selectedWarranty.id} — {selectedWarranty.client}</h3>
                </div>
                <button type="button" onClick={() => setSelectedWarranty(null)} className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer">
                  <X size={16} />
                </button>
              </div>
              <div className="p-4 rounded-2xl modal-inner-tile space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <div><strong className="text-slate-900 dark:text-white">Property:</strong> {selectedWarranty.address}</div>
                <div><strong className="text-slate-900 dark:text-white">System:</strong> {selectedWarranty.system}</div>
                <div><strong className="text-slate-900 dark:text-white">Manufacturer Coverage:</strong> {selectedWarranty.warrantyType}</div>
                <div><strong className="text-slate-900 dark:text-white">Workmanship:</strong> {selectedWarranty.workmanship}</div>
                <div><strong className="text-slate-900 dark:text-white">Issued Date:</strong> {selectedWarranty.issuedDate} ({selectedWarranty.cslbBadge})</div>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => { toast.success(`Printing ${selectedWarranty.id}...`); window.print(); }} className="px-3.5 py-2 rounded-xl liquid-glass-btn text-xs font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5 cursor-pointer">
                  <Printer size={13} /> <span>Print Certificate</span>
                </button>
                <button type="button" onClick={() => setSelectedWarranty(null)} className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-sky-600 text-white text-xs font-bold cursor-pointer">
                  Close
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}

export default WarrantiesPage;
