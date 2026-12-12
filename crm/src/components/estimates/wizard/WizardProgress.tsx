import React from 'react';
import { ChevronDown } from 'lucide-react';

interface WizardProgressProps {
  currentStep: number;
  totalSteps: number;
  stepLabel: string;
  steps?: readonly string[];
  onStepChange?: (step: number) => void;
  maxStep?: number;
  minStep?: number;
  disabled?: boolean;
}

export function WizardProgress({
  currentStep,
  totalSteps,
  stepLabel,
  steps,
  onStepChange,
  maxStep = totalSteps - 1,
  minStep = 0,
  disabled,
}: WizardProgressProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col gap-1">
        {steps && onStepChange ? (
          <div className="relative min-w-0">
            <select
              aria-label="Wizard step"
              disabled={disabled}
              value={currentStep}
              onChange={(event) => onStepChange(Number(event.target.value))}
              className="appearance-none bg-transparent text-sm font-bold text-slate-800 dark:text-slate-100 pr-6 max-w-full cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 rounded"
            >
              {steps.map((label, index) => (
                <option
                  key={label}
                  value={index}
                  disabled={index > maxStep || index < minStep}
                  className="bg-white dark:bg-slate-900"
                >
                  {label}
                </option>
              ))}
            </select>
            <ChevronDown
              size={13}
              className="absolute right-0 top-1 pointer-events-none text-slate-400"
            />
          </div>
        ) : (
          <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{stepLabel}</div>
        )}
        <div className="flex items-center gap-1.5">
          {Array.from({ length: totalSteps }).map((_, i) => {
            const isCompleted = i < currentStep;
            const isCurrent = i === currentStep;

            let classes = 'w-2 h-2 rounded-full transition-all duration-300';
            if (isCurrent) {
              classes += ' bg-slate-900 dark:bg-sky-400 scale-125';
            } else if (isCompleted) {
              classes += ' bg-sky-500';
            } else {
              classes += ' border border-slate-300 dark:border-slate-600 bg-transparent';
            }

            return <div key={i} className={classes} />;
          })}
          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-medium ml-1">
            {currentStep + 1}/{totalSteps}
          </span>
        </div>
      </div>
    </div>
  );
}
