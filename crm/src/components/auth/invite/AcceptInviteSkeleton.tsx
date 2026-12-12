import React from 'react';

function ShimmerBlock({ className = '' }: { className?: string }) {
  return (
    <div
      className={`relative overflow-hidden rounded-xl bg-slate-200/75 dark:bg-slate-800/65 ${className}`}
      aria-hidden="true"
    >
      <div className="absolute inset-0 -translate-x-full animate-[shimmer_1.4s_ease-in-out_infinite] bg-gradient-to-r from-transparent via-white/55 dark:via-white/[0.08] to-transparent" />
    </div>
  );
}

/**
 * Dedicated route-matched skeleton for `/accept-invite`.
 * Mirrors the exact 2-column glass onboarding layout (Top header + Left Employee ID showcase + Right form card)
 * so navigating to `/accept-invite` never flashes the internal CRM Dashboard sidebar skeleton.
 */
export function AcceptInviteSkeleton() {
  return (
    <div className="h-screen w-full overflow-y-auto overflow-x-hidden light-glass-canvas dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col justify-between select-none">
      {/* Ambient background orbs */}
      <div className="fixed -top-32 left-[8%] w-[520px] h-[520px] bg-gradient-to-br from-sky-400/20 via-blue-400/10 to-transparent rounded-full blur-[110px] pointer-events-none" />
      <div className="fixed bottom-[-10%] right-[10%] w-[460px] h-[460px] bg-gradient-to-tl from-amber-300/15 via-sky-300/10 to-transparent rounded-full blur-[110px] pointer-events-none" />

      {/* Top Header Skeleton */}
      <header className="relative z-20 w-full border-b border-slate-200/60 dark:border-white/10 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <ShimmerBlock className="h-9 w-36 rounded-xl" />
            <ShimmerBlock className="hidden sm:block h-6 w-32 rounded-full" />
          </div>
          <div className="flex items-center gap-2.5">
            <ShimmerBlock className="h-8 w-24 rounded-full" />
            <ShimmerBlock className="h-8 w-20 rounded-full" />
          </div>
        </div>
      </header>

      {/* Main 2-Column Split Onboarding Skeleton */}
      <main className="relative z-10 flex-1 flex items-center justify-center px-4 sm:px-6 py-6">
        <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
          {/* Left Column: Live Digital ID Badge + Stepper Skeleton */}
          <div className="lg:col-span-5 light-glass-panel glossy-sheen rounded-3xl p-6 flex flex-col justify-between space-y-5">
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <ShimmerBlock className="h-5 w-36 rounded-full" />
                <ShimmerBlock className="h-5 w-20 rounded-full" />
              </div>

              {/* Employee ID Card Skeleton */}
              <div className="modal-inner-tile rounded-2xl p-4 space-y-4">
                <div className="flex items-center gap-3.5">
                  <ShimmerBlock className="w-16 h-16 rounded-2xl shrink-0" />
                  <div className="flex-1 space-y-2">
                    <ShimmerBlock className="h-5 w-36 rounded-lg" />
                    <ShimmerBlock className="h-3.5 w-44 rounded-md" />
                    <ShimmerBlock className="h-5 w-24 rounded-full" />
                  </div>
                </div>
                <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 grid grid-cols-2 gap-2">
                  <ShimmerBlock className="h-8 rounded-xl" />
                  <ShimmerBlock className="h-8 rounded-xl" />
                </div>
              </div>

              {/* 4-Step Vertical Progress Skeleton */}
              <div className="space-y-2.5 pt-1">
                {[0, 1, 2, 3].map((i) => (
                  <div key={i} className="flex items-center gap-3 p-2.5 rounded-xl bg-white/50 dark:bg-white/[0.03]">
                    <ShimmerBlock className="w-7 h-7 rounded-xl shrink-0" />
                    <div className="flex-1 space-y-1.5">
                      <ShimmerBlock className="h-3.5 w-28 rounded-md" />
                      <ShimmerBlock className="h-2.5 w-40 rounded-md" />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <ShimmerBlock className="h-12 w-full rounded-2xl" />
          </div>

          {/* Right Column: Form Card Skeleton */}
          <div className="lg:col-span-7 modal-glass-shell rounded-3xl p-6 sm:p-8 flex flex-col justify-between space-y-5">
            <div className="space-y-5">
              <div className="flex items-center justify-between">
                <div className="space-y-2">
                  <ShimmerBlock className="h-6 w-56 rounded-lg" />
                  <ShimmerBlock className="h-3.5 w-72 rounded-md" />
                </div>
                <ShimmerBlock className="h-12 w-12 rounded-2xl shrink-0" />
              </div>

              <div className="space-y-3.5 pt-2">
                <div className="space-y-1.5">
                  <ShimmerBlock className="h-3.5 w-36 rounded-md" />
                  <ShimmerBlock className="h-11 w-full rounded-xl" />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <ShimmerBlock className="h-3.5 w-28 rounded-md" />
                    <ShimmerBlock className="h-11 w-full rounded-xl" />
                  </div>
                  <div className="space-y-1.5">
                    <ShimmerBlock className="h-3.5 w-32 rounded-md" />
                    <ShimmerBlock className="h-11 w-full rounded-xl" />
                  </div>
                </div>
              </div>

              {/* SMS Consent Box Skeleton */}
              <div className="modal-inner-tile rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <ShimmerBlock className="h-4 w-44 rounded-md" />
                  <ShimmerBlock className="h-4 w-16 rounded-full" />
                </div>
                <ShimmerBlock className="h-12 w-full rounded-xl" />
                <ShimmerBlock className="h-12 w-full rounded-xl" />
              </div>
            </div>

            {/* Action CTA Button Skeleton */}
            <ShimmerBlock className="h-12 w-full rounded-xl" />
          </div>
        </div>
      </main>
    </div>
  );
}
