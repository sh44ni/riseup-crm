import React, { useState } from 'react';
import { Home, MapPin } from 'lucide-react';
import type { UseFormRegister, FieldErrors, UseFormSetValue, UseFormWatch } from 'react-hook-form';
import type { ExistingClientFormData } from './types';
import { ROOF_MATERIAL_OPTIONS } from './types';
import {
  formatStreetAddress,
  formatCityName,
  formatStateCode,
  formatZipCode,
} from '@/utils/formatters';
import { CrmSelect } from '@/components/common/CrmSelect';
import {
  STORIES_DROPDOWN_OPTIONS,
  HOA_DROPDOWN_OPTIONS,
  CUSTOM_STORIES_OPTION_VALUE,
  normalizeStoriesValue,
  isPresetStoriesValue,
} from '@/utils/propertySpecsUtils';

interface PropertySpecsSectionProps {
  register: UseFormRegister<ExistingClientFormData>;
  errors: FieldErrors<ExistingClientFormData>;
  setValue: UseFormSetValue<ExistingClientFormData>;
  watch: UseFormWatch<ExistingClientFormData>;
}

export function PropertySpecsSection({
  register,
  setValue,
  watch,
}: PropertySpecsSectionProps) {
  const hoa = watch('hoa');
  const roofType = watch('roofType');
  const stories = watch('stories');
  const propertyType = watch('propertyType');

  const normalizedStories = normalizeStoriesValue(
    stories,
    propertyType !== 'Single Family' ? propertyType : undefined
  );
  const [isCustomStories, setIsCustomStories] = useState(
    () => !isPresetStoriesValue(normalizedStories)
  );
  const [customStoriesText, setCustomStoriesText] = useState(() =>
    isPresetStoriesValue(normalizedStories) ? '' : normalizedStories
  );

  return (
    <div className="space-y-3">
      <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400 flex items-center gap-1.5 border-b border-slate-100 dark:border-white/5 pb-1">
        <Home size={13} className="text-slate-400" />
        <span>Property & Roof Specifications</span>
      </h3>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="sm:col-span-3">
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Street Address
          </label>
          <div className="relative">
            <MapPin size={14} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              {...register('address', {
                onBlur: (e) => setValue('address', formatStreetAddress(e.target.value)),
              })}
              placeholder="e.g. 1420 Pacific Coast Hwy"
              className="w-full h-9 pl-9 pr-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
            />
          </div>
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            City
          </label>
          <input
            type="text"
            {...register('city', {
              onBlur: (e) => setValue('city', formatCityName(e.target.value)),
            })}
            placeholder="Oceanside"
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            State
          </label>
          <input
            type="text"
            {...register('state', {
              onBlur: (e) => setValue('state', formatStateCode(e.target.value) || 'CA'),
            })}
            placeholder="CA"
            maxLength={20}
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            ZIP Code
          </label>
          <input
            type="text"
            {...register('zip', {
              onBlur: (e) => setValue('zip', formatZipCode(e.target.value)),
            })}
            placeholder="92054"
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Roof Material
          </label>
          <CrmSelect
            value={roofType}
            onChange={(val) => setValue('roofType', val, { shouldValidate: true })}
            options={ROOF_MATERIAL_OPTIONS.map((mat) => ({ value: mat, label: mat }))}
            triggerClassName="h-9 font-medium"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Roof Size (Sq Ft)
          </label>
          <input
            type="number"
            min="500"
            step="50"
            {...register('roofSqf')}
            placeholder="e.g. 2400"
            className="w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
          />
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Stories
          </label>
          <CrmSelect
            value={isCustomStories ? CUSTOM_STORIES_OPTION_VALUE : normalizedStories}
            onChange={(val) => {
              if (val === CUSTOM_STORIES_OPTION_VALUE) {
                setIsCustomStories(true);
              } else {
                setIsCustomStories(false);
                setCustomStoriesText('');
                const num = parseInt(val, 10) || 1;
                setValue('stories', num, { shouldValidate: true });
                setValue('propertyType', val, { shouldValidate: true });
              }
            }}
            options={STORIES_DROPDOWN_OPTIONS}
            triggerClassName="h-9 font-medium"
          />
          {isCustomStories && (
            <input
              type="text"
              data-testid="create-client-stories-custom-input"
              value={customStoriesText}
              onChange={(e) => {
                const customVal = e.target.value;
                setCustomStoriesText(customVal);
                const m = customVal.trim().match(/^(\d+)/);
                setValue('stories', m ? parseInt(m[1], 10) : 1, { shouldValidate: true });
                setValue('propertyType', customVal.trim() || 'Single Family', {
                  shouldValidate: true,
                });
              }}
              placeholder="Enter custom stories (e.g. Split-level)..."
              className="mt-1.5 w-full h-9 px-3 rounded-xl border border-slate-200 dark:border-white/10 bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500/20 focus:border-emerald-500 transition-all font-medium"
            />
          )}
        </div>

        <div>
          <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
            HOA Community
          </label>
          <CrmSelect
            value={hoa ? 'Yes' : 'No'}
            onChange={(val) => setValue('hoa', val === 'Yes', { shouldValidate: true })}
            options={HOA_DROPDOWN_OPTIONS}
            triggerClassName="h-9 font-medium"
          />
        </div>
      </div>
    </div>
  );
}
