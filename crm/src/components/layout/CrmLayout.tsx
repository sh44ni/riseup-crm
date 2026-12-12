import React, { useState, useRef, useEffect } from 'react';
import { Outlet, Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '@/context/AuthContext';
import { CrmSidebar } from './CrmSidebar';
import { CrmTopBar } from './CrmTopBar';
import { CrmRightPanel } from './CrmRightPanel';
import { ErrorBoundary } from '@/components/common/ErrorBoundary';
import { ContentLoadingFallback, PageLoadingFallback } from './PageLoadingFallback';
import { loginRedirect } from '@/lib/authRedirect';
const QuickAddLeadModal = React.lazy(() =>
  import('@/components/pipeline/QuickAddLeadModal').then((m) => ({ default: m.QuickAddLeadModal }))
);

// Lightweight page-enter animation wrapper — triggers on every route change.
// Uses opacity + translateY (both GPU-composited) — zero layout thrashing.
function PageTransitionWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div className="animate-page-enter flex-1 min-w-0 min-h-0 h-full flex flex-col">
      {children}
    </div>
  );
}


export function CrmLayout() {
  const { user, isLoading, isHydrating } = useAuth();
  const [showQuickAdd, setShowQuickAdd] = useState(false);
  const location = useLocation();
  const centerViewportRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (centerViewportRef.current) {
      centerViewportRef.current.scrollTop = 0;
    }
    window.scrollTo(0, 0);
  }, [location.pathname, location.search, location.state]);

  const isDashboard = location.pathname === '/';
  const isCalendar = location.pathname.startsWith('/calendar');
  const isSingleScreen = isDashboard || isCalendar;
  const isLightGlass =
    location.pathname === '/' ||
    location.pathname.startsWith('/leads') ||
    location.pathname.startsWith('/pipeline') ||
    location.pathname.startsWith('/clients') ||
    location.pathname.startsWith('/estimates') ||
    location.pathname.startsWith('/contracts') ||
    location.pathname.startsWith('/calendar') ||
    location.pathname.startsWith('/tasks') ||
    location.pathname.startsWith('/analytics') ||
    location.pathname.startsWith('/settings') ||
    location.pathname.startsWith('/jobs') ||
    location.pathname.startsWith('/inspections') ||
    location.pathname.startsWith('/finances') ||
    location.pathname.startsWith('/warranties') ||
    location.pathname.startsWith('/marketing') ||
    location.pathname.startsWith('/changelog');

  if (isLoading || isHydrating) {
    return <PageLoadingFallback />;
  }

  if (!user) {
    return <Navigate to={loginRedirect(location.pathname, location.search, location.hash)} replace />;
  }

  return (
    <div className={`h-screen w-full flex antialiased overflow-hidden relative ${isLightGlass ? 'light-glass-canvas text-slate-800' : 'bg-[#070B12] text-slate-100'}`}>
      {isLightGlass && (
        <>
          {/* Architectural Micro-Dot Lattice Pattern across full workspace including Right Sidebar */}
          <div
            className="fixed inset-0 pointer-events-none opacity-30 [background-image:radial-gradient(#94a3b8_1px,transparent_1px)] [background-size:24px_24px] z-0"
            aria-hidden="true"
          />
          {/* Ambient Coastal Luminous Orbs spanning Center Viewport + Right Sidebar */}
          <div className="fixed inset-0 pointer-events-none overflow-hidden transform-gpu will-change-transform opacity-80 z-0" aria-hidden="true">
            <div className="absolute -top-24 left-[10%] w-[520px] h-[520px] bg-gradient-to-br from-sky-400/30 via-blue-400/18 to-transparent rounded-full blur-3xl" />
            <div className="absolute top-[15%] right-[2%] w-[460px] h-[460px] bg-gradient-to-bl from-sky-300/25 via-amber-200/20 to-transparent rounded-full blur-3xl" />
            <div className="absolute top-[48%] left-[12%] w-[480px] h-[480px] bg-gradient-to-tr from-purple-400/20 via-indigo-300/12 to-transparent rounded-full blur-3xl" />
            <div className="absolute top-[55%] right-[4%] w-[420px] h-[420px] bg-gradient-to-tl from-emerald-300/22 via-sky-300/15 to-transparent rounded-full blur-3xl" />
            <div className="absolute -bottom-16 right-[10%] w-[500px] h-[500px] bg-gradient-to-tr from-cyan-400/25 via-sky-300/18 to-transparent rounded-full blur-3xl" />
          </div>
        </>
      )}

      {/* Column 1: Left Navigation Sidebar */}
      <CrmSidebar />

      {/* Column 2: Center Viewport */}
      <div
        id="crm-center-viewport"
        data-crm-scroll-container="true"
        ref={centerViewportRef}
        className={`flex-1 flex flex-col min-w-0 h-screen ${isSingleScreen ? 'overflow-y-auto lg:overflow-hidden' : 'overflow-y-auto'} overflow-x-hidden no-scrollbar relative z-10`}
      >
        {!isLightGlass && <CrmTopBar />}
        <main className={`flex-1 min-w-0 min-h-0 relative z-10 ${isSingleScreen ? 'flex flex-col px-3 sm:px-4 py-2' : isLightGlass ? 'px-4 py-2.5' : 'p-6'}`}>
          <ErrorBoundary fallbackTitle="Module Error Encountered">
            <React.Suspense fallback={<ContentLoadingFallback />}>
              <PageTransitionWrapper key={location.pathname}>
                <Outlet />
              </PageTransitionWrapper>
            </React.Suspense>
          </ErrorBoundary>
        </main>
      </div>

      {/* Column 3: Right Intelligence Cockpit (Skipped on /leads as requested) */}
      {isDashboard && (
        <ErrorBoundary fallbackTitle="Widget Panel Unavailable">
          <CrmRightPanel onQuickAdd={() => setShowQuickAdd(true)} />
        </ErrorBoundary>
      )}

      {/* Quick Add Modal */}
      {showQuickAdd && (
        <React.Suspense fallback={null}>
          <QuickAddLeadModal isOpen={showQuickAdd} onClose={() => setShowQuickAdd(false)} />
        </React.Suspense>
      )}
    </div>
  );
}
