import React from 'react';
import { Home } from 'lucide-react';
import { CrmSelect } from '@/components/common/CrmSelect';
import {
  STORIES_DROPDOWN_OPTIONS,
  CUSTOM_STORIES_OPTION_VALUE,
  HOA_DROPDOWN_OPTIONS,
  normalizeStoriesValue,
  normalizeHoaValue,
} from '@/utils/propertySpecsUtils';
import type { ClientContactData } from './ClientEditContactModal';

const BASE_ROOF_MATERIAL_OPTIONS = [
  'Concrete Tile',
  'Eagle Concrete Tile',
  'Spanish Clay S-Tile',
  'Architectural Shingle',
  'Standing Seam Metal',
  'Flat TPO Commercial',
  'Tile Relay & Underlayment',
];

export interface EditContactPropertySpecsFieldsProps {
  formData: ClientContactData;
  isCustomStories: boolean;
  customStoriesText: string;
  onStoriesDropdownChange: (val: string) => void;
  onCustomStoriesTextChange: (val: string) => void;
  onHoaChange: (val: string) => void;
  onRoofMaterialChange: (val: string) => void;
  onRoofAreaChange: (val: number) => void;
  onRoofAgeChange: (val: number) => void;
  onPitchChange: (val: string) => void;
  onDeckingConditionChange: (val: string) => void;
  showDealValue?: boolean;
  onDealValueChange?: (val: number | undefined) => void;
}

export function EditContactPropertySpecsFields({
  formData,
  isCustomStories,
  customStoriesText,
  onStoriesDropdownChange,
  onCustomStoriesTextChange,
  onHoaChange,
  onRoofMaterialChange,
  onRoofAreaChange,
  onRoofAgeChange,
  onPitchChange,
  onDeckingConditionChange,
  showDealValue,
  onDealValueChange,
}: EditContactPropertySpecsFieldsProps) {
  const dropdownStoriesValue = isCustomStories
    ? CUSTOM_STORIES_OPTION_VALUE
    : normalizeStoriesValue(formData.stories);

  const currentMaterial =
    formData.roofMaterial && formData.roofMaterial !== 'Not Specified'
      ? formData.roofMaterial
      : '';

  const materialOptions = React.useMemo(() => {
    if (currentMaterial && !BASE_ROOF_MATERIAL_OPTIONS.includes(currentMaterial)) {
      return [currentMaterial, ...BASE_ROOF_MATERIAL_OPTIONS];
    }
    return BASE_ROOF_MATERIAL_OPTIONS;
  }, [currentMaterial]);

  const inputClass =
    'w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder-slate-400 text-xs focus:outline-none focus:border-sky-600 dark:focus:border-sky-500 transition-all';

  return (
    <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-3">
      <div className="flex items-center gap-1.5 text-xs font-extrabold text-slate-800 dark:text-slate-100">
        <Home size={13} className="text-sky-600 dark:text-sky-400" />
        <span>Property & Roof Specifications</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Roof Material
          </label>
          <CrmSelect
            value={currentMaterial}
            onChange={onRoofMaterialChange}
            options={materialOptions}
            placeholder="Select material..."
            triggerClassName="py-2 text-xs"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Roof Area (sq ft)
          </label>
          <input
            type="number"
            min={0}
            value={formData.roofAreaSqFt ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              onRoofAreaChange(raw === '' ? 0 : Number(raw) || 0);
            }}
            placeholder="e.g. 2400"
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Stories
          </label>
          <CrmSelect
            value={dropdownStoriesValue}
            onChange={onStoriesDropdownChange}
            options={STORIES_DROPDOWN_OPTIONS}
            triggerClassName="py-2 text-xs"
          />
          {isCustomStories && (
            <input
              type="text"
              data-testid="contact-stories-custom-input"
              value={customStoriesText}
              onChange={(e) => onCustomStoriesTextChange(e.target.value)}
              placeholder="Enter custom value (e.g. Split-level, 4-story)"
              className={`mt-2 ${inputClass}`}
              autoFocus
            />
          )}
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Roof Age (Years)
          </label>
          <input
            type="number"
            min={0}
            value={formData.roofAgeYears ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              onRoofAgeChange(raw === '' ? 0 : Number(raw) || 0);
            }}
            placeholder="e.g. 10"
            className={inputClass}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            HOA Community
          </label>
          <CrmSelect
            value={normalizeHoaValue(formData.hoaCommunity)}
            onChange={onHoaChange}
            options={HOA_DROPDOWN_OPTIONS}
            triggerClassName="py-2 text-xs"
          />
        </div>

        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Roof Pitch
          </label>
          <input
            type="text"
            value={formData.pitch || ''}
            onChange={(e) => onPitchChange(e.target.value)}
            placeholder="e.g. 4/12"
            className={inputClass}
          />
        </div>
      </div>

      {showDealValue && onDealValueChange && (
        <div>
          <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
            Deal Value ($)
          </label>
          <input
            type="number"
            min={0}
            step="any"
            value={formData.dealValue ?? ''}
            onChange={(e) => {
              const raw = e.target.value;
              onDealValueChange(raw === '' ? undefined : Number(raw) || 0);
            }}
            placeholder="e.g. 16500"
            className={inputClass}
          />
        </div>
      )}

      <div>
        <label className="text-xs font-bold text-slate-700 dark:text-slate-200 block mb-1">
          Decking Condition & Notes
        </label>
        <textarea
          rows={2}
          value={formData.deckingCondition || ''}
          onChange={(e) => onDeckingConditionChange(e.target.value)}
          placeholder="e.g. Original 1/2 inch plywood, dry rot near chimney"
          className={inputClass}
        />
      </div>
    </div>
  );
}
