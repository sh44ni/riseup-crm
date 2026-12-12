import React from 'react';

interface ContractWizardProgressProps {
  currentStep: number;
  totalSteps: number;
  stepLabel: string;
}

export function ContractWizardProgress({ currentStep, totalSteps, stepLabel }: ContractWizardProgressProps) {
  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-col gap-1">
        <div className="text-sm font-bold text-slate-800 dark:text-slate-100">{stepLabel}</div>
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


