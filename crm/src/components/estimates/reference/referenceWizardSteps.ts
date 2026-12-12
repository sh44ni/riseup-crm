import type { ReferenceDefaults } from './referenceTypes';

export const referenceWizardSteps = [
  {
    label: 'Client & Details',
    description: 'Choose the proposal date and enter the client and property details.',
  },
  {
    label: 'Photos & Uploads',
    description: 'Add photographs to the page frames, then adjust their crop and captions.',
  },
  {
    label: 'Scope & Pricing',
    description: 'Select the included services and review their scope, allowances and prices.',
  },
  {
    label: 'Warranty & Payment',
    description: 'Confirm warranty coverage and the payment schedule for this project.',
  },
  {
    label: 'Page Wording',
    description: 'Make any project-specific changes to the wording in the proposal.',
  },
  {
    label: 'Company & Branding',
    description: 'Review contact details, licenses and the artwork used in this estimate.',
  },
  {
    label: 'Review Draft',
    description: 'Check every page and save your draft before returning to estimates.',
  },
] as const;

export function referenceStepPage(defaults: ReferenceDefaults, section: number): number {
  const roles = [
    'cover',
    'cover',
    'three-services',
    'warranty-payments',
    'cover',
    'cover',
    'cover',
  ];
  if (section === 2)
    return (
      defaults.template.pages.find((page) =>
        ['repair-scope', 'four-options', 'three-services'].includes(page.role),
      )?.number ?? 1
    );
  return defaults.template.pages.find((page) => page.role === roles[section])?.number ?? 1;
}

export function initialReferenceStep(savedStep: number): number {
  const parameter = new URLSearchParams(window.location.search).get('step');
  const value = parameter === null ? savedStep : Number(parameter);
  return Number.isInteger(value) && value >= 0 && value < referenceWizardSteps.length ? value : 0;
}
