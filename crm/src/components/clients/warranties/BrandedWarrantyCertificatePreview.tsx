import React from 'react';
import { ShieldCheck, CheckCircle2 } from 'lucide-react';
import { WarrantyTemplateKey } from '@/types/client360Types';

interface WarrantyPreviewData {
  certNumber: string;
  templateKey: WarrantyTemplateKey;
  customerName: string;
  propertyAddress: string;
  projectTitle: string;
  materialSubtitle: string;
  representativeName: string;
  representativeEmail: string;
  signatureType?: 'typed' | 'drawn';
  signatureData?: string | null;
  issueDate: string;
  expirationDate: string;
}

interface BrandedWarrantyCertificatePreviewProps {
  data: WarrantyPreviewData;
}

export function BrandedWarrantyCertificatePreview({ data }: BrandedWarrantyCertificatePreviewProps) {
  const inlineMaterial =
    data.materialSubtitle.toUpperCase().includes('WESTLAKE')
      ? 'Westlake Royal™ TileSeal™ HT Underlayment'
      : data.materialSubtitle || 'Westlake Royal™ TileSeal™ HT Underlayment';

  return (
    <div
      data-testid="branded-warranty-preview"
      className="bg-white text-slate-900 rounded-2xl border-2 border-slate-300 shadow-xl overflow-hidden select-none font-sans"
    >
      {/* Top Header */}
      <div className="px-5 pt-4 pb-3 border-b-2 border-slate-900 flex flex-wrap items-center justify-between gap-3 bg-white">
        <div className="flex items-center gap-3">
          <img
            src="/logo.svg"
            alt="Rise Up Roofing"
            className="h-10 w-auto object-contain"
          />
          <div className="border-l-2 border-slate-300 pl-3 text-[10px] leading-snug text-slate-600">
            <div className="font-black text-xs text-slate-900">Rise Up Roofing &amp; Construction, Inc.</div>
            <div>2182 S El Camino Real, Ste 202, Oceanside, CA 92054</div>
            <div>(760) 622-1230 &bull; {data.representativeEmail || 'marc@riseuprac.com'} &bull; riseuprac.com</div>
          </div>
        </div>

        <div className="text-right">
          <div className="inline-block px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[8px] font-black uppercase tracking-wider mb-0.5">
            Quality Work. Stronger Homes. Brighter Tomorrows.
          </div>
          <div className="text-[9px] font-black uppercase tracking-wider text-slate-900">
            Licensed | Bonded | Insured
          </div>
          <div className="text-xs font-black text-sky-600">CSLB #1096492</div>
          <div className="text-[9px] font-bold text-slate-500">B / C39 / C46</div>
        </div>
      </div>

      {/* Hero Shield Banner */}
      <div className="mx-5 mt-3 rounded-xl bg-gradient-to-r from-slate-950 via-slate-900 to-sky-950 p-4 text-white border border-sky-500/50 shadow-md relative flex items-center gap-4">
        <span className="absolute top-2 right-2.5 px-2 py-0.5 rounded bg-white/10 border border-white/20 text-[9px] font-mono font-bold text-sky-200">
          CERT #{data.certNumber}
        </span>

        <div className="w-12 h-12 rounded-2xl bg-amber-500/20 border-2 border-amber-400 flex items-center justify-center shrink-0 text-amber-300 shadow-inner">
          <ShieldCheck size={28} />
        </div>

        <div className="flex-1 text-center pr-6">
          <div className="text-base sm:text-lg font-black tracking-wide uppercase text-white leading-tight">
            30-YEAR MATERIAL WARRANTY
          </div>
          <div className="text-sm sm:text-base font-black tracking-wide uppercase text-sky-400 leading-tight">
            10-YEAR WORKMANSHIP WARRANTY
          </div>
          <div className="h-px bg-gradient-to-r from-transparent via-amber-400 to-transparent my-1.5 w-4/5 mx-auto" />
          <div className="text-[10px] font-extrabold tracking-widest uppercase text-amber-200">
            {data.materialSubtitle || 'WESTLAKE ROYAL™ TILESEAL™ HT UNDERLAYMENT'}
          </div>
        </div>
      </div>

      {/* Property & Project Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-5 mt-3">
        <div className="rounded-lg bg-slate-50 border border-slate-200 border-l-4 border-l-slate-900 p-2.5">
          <div className="text-[9px] font-black uppercase tracking-wider text-sky-700">Property</div>
          <div className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">{data.customerName || 'Valued Homeowner'}</div>
          <div className="text-[10px] text-slate-600 truncate">{data.propertyAddress || 'San Diego County, CA'}</div>
        </div>

        <div className="rounded-lg bg-slate-50 border border-slate-200 border-l-4 border-l-sky-600 p-2.5">
          <div className="text-[9px] font-black uppercase tracking-wider text-sky-700">Project</div>
          <div className="text-xs font-extrabold text-slate-900 mt-0.5 truncate">
            {data.projectTitle || 'Tile Roof Re-Layment & Underlayment System'}
          </div>
          <div className="text-[10px] text-slate-600">
            Issued: <strong className="text-slate-900">{data.issueDate}</strong> &bull; Valid Until: <strong className="text-emerald-700">{data.expirationDate}</strong>
          </div>
        </div>
      </div>

      {/* Our Warranties Narrative */}
      <div className="px-5 mt-3">
        <div className="flex items-center gap-2 mb-1.5">
          <div className="h-px bg-slate-200 flex-1" />
          <span className="text-[10px] font-black uppercase tracking-widest text-slate-900">Our Warranties</span>
          <div className="h-px bg-slate-200 flex-1" />
        </div>
        <p className="text-[10px] text-slate-700 text-center bg-slate-50 border border-slate-200 rounded-lg px-3 py-2 leading-relaxed">
          <strong className="text-slate-900">Rise Up Roofing &amp; Construction</strong> proudly stands behind the quality of our work. The roof re-layment work completed under this agreement is backed by our <strong className="text-slate-900">10-Year Workmanship Warranty</strong> and our <strong className="text-slate-900">30-Year Manufacturer&apos;s Limited Material Warranty</strong> on <strong className="text-slate-900">{inlineMaterial}</strong>. We guarantee our installation will perform as intended and keep the covered roof area protected from leaks.
        </p>
      </div>

      {/* 2-Column Coverage & Exclusions */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-5 mt-3">
        {/* Left: What We Cover */}
        <div className="rounded-xl border border-slate-300 overflow-hidden flex flex-col">
          <div className="bg-slate-900 text-white px-3 py-1.5 text-[10px] font-black uppercase tracking-wider flex items-center justify-between">
            <span>What We Cover</span>
            <span className="text-sky-400 text-[9px]">CSLB #1096492</span>
          </div>
          <div className="p-2.5 space-y-2 bg-white flex-1">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
              <div className="text-[9.5px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1 mb-1.5 flex justify-between">
                <span>Workmanship (10 Years)</span>
                <span className="text-sky-700">10-Yr Labor</span>
              </div>
              <ul className="space-y-1 text-[9.5px] text-slate-700 leading-snug">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>Coverage applies strictly to the re-layment area where new underlayment was installed.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>Proper installation and reinstallation of roof tiles and related roofing components.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>Proper sealing and installation of flashings and roofing details in the scope of work.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>If a leak occurs due to our workmanship in the covered area, we will inspect and repair at no cost.</span>
                </li>
              </ul>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
              <div className="text-[9.5px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1 mb-1.5 flex justify-between">
                <span>Materials (30 Years)</span>
                <span className="text-amber-700">30-Yr Material</span>
              </div>
              <ul className="space-y-1 text-[9.5px] text-slate-700 leading-snug">
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span><strong>{inlineMaterial}</strong> is covered by a 30-Year Manufacturer&apos;s Limited Material Warranty.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>Covers manufacturing defects in the underlayment resulting in leaks.</span>
                </li>
                <li className="flex items-start gap-1.5">
                  <CheckCircle2 size={11} className="text-sky-600 shrink-0 mt-0.5" />
                  <span>Material repair or replacement provided in accordance with manufacturer terms.</span>
                </li>
              </ul>
            </div>
          </div>
        </div>

        {/* Right: Limitations & Exclusions */}
        <div className="rounded-xl border border-slate-300 overflow-hidden flex flex-col">
          <div className="bg-slate-800 text-white px-3 py-1.5 text-[10px] font-black uppercase tracking-wider">
            Limitations &amp; Exclusions
          </div>
          <div className="p-2.5 space-y-2 bg-white flex-1">
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
              <div className="text-[9.5px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1 mb-1">
                Workmanship Limitations
              </div>
              <p className="text-[9.2px] text-slate-600 leading-relaxed">
                Does not cover damage or leaks caused by severe weather, fallen branches or debris, foot traffic, solar or satellite installations, pest damage, structural movement, improper maintenance, alterations performed by others, or roof sections outside the contracted re-layment area. Existing reused tiles are not covered against future cracking, breakage, or normal aging unless caused by our installation.
              </p>
            </div>

            <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
              <div className="text-[9.5px] font-black uppercase text-slate-900 border-b border-slate-200 pb-1 mb-1">
                Material Limitations
              </div>
              <p className="text-[9.2px] text-slate-600 leading-relaxed">
                Material coverage is provided by the manufacturer and is subject to the manufacturer&apos;s warranty terms, conditions, and limitations. Applies only to manufacturing defects in the underlayment and does not cover labor outside our 10-year workmanship coverage, existing roof tiles, or storm/third-party damage.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Commitment & Representative Signature */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 px-5 mt-3">
        <div className="rounded-xl bg-sky-50/70 border border-sky-200 p-2.5 flex flex-col justify-center">
          <div className="text-[10px] font-black uppercase tracking-wider text-slate-900 mb-1">
            Our Commitment To You
          </div>
          <p className="text-[9.5px] text-slate-700 leading-snug">
            We stand behind our work. If you ever experience a concern within the covered area during the warranty period, contact <strong>Rise Up Roofing &amp; Construction</strong> and we will promptly inspect the roof and address any issue covered under this warranty.
          </p>
        </div>

        <div className="rounded-xl bg-white border border-slate-300 p-2.5 flex flex-col justify-between">
          <div>
            <div className="text-xs font-black text-slate-900">{data.representativeName || 'Marc Sarellano'}</div>
            <div className="text-[10px] font-bold text-sky-600">Rise Up Roofing &amp; Construction, Inc.</div>
          </div>
          <div className="mt-2 pt-1 grid grid-cols-3 gap-2 items-end">
            <div className="col-span-2 border-b border-slate-900 pb-0.5 min-h-[26px] flex items-end">
              {data.signatureType === 'drawn' && data.signatureData ? (
                <img
                  src={data.signatureData}
                  alt="Representative Signature"
                  className="max-h-7 w-auto object-contain"
                />
              ) : (
                <span className="font-serif italic text-sm text-slate-900 font-semibold">
                  {data.signatureData || data.representativeName || 'Marc Sarellano'}
                </span>
              )}
            </div>
            <div className="border-b border-slate-900 pb-0.5 text-[10px] font-bold text-slate-900">
              {data.issueDate}
            </div>
            <div className="col-span-2 text-[8px] font-bold uppercase tracking-wider text-slate-500">
              Signature
            </div>
            <div className="text-[8px] font-bold uppercase tracking-wider text-slate-500">
              Date
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Footer Bar */}
      <div className="mx-5 my-3 rounded-lg bg-slate-900 text-white px-3 py-1.5 text-[9px] font-extrabold tracking-wide flex flex-wrap items-center justify-between gap-2">
        <span>LICENSED &amp; INSURED | <span className="text-sky-400">CSLB LICENSE #1096492</span> | B / C39 / C46</span>
        <span className="text-amber-300">(760) 622-1230 &bull; Thank you for the opportunity to earn your business!</span>
      </div>
    </div>
  );
}
