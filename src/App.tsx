import React, { Suspense, lazy, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { I18nProvider } from './i18n/I18nContext';
import { YogaAudioProvider } from './audio/AudioContext';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { IPhoneShell } from './components/shell/IPhoneShell';
import { SplashOverlay } from './components/shell/SplashOverlay';
import { AudioControlSheet } from './components/shell/AudioPillSheet';
import { ToastBanner } from './components/shell/ToastBanner';
import { HybridCheckoutSheet, type CheckoutPayload } from './components/shell/HybridCheckoutSheet';
import type { AppRole } from './types/domain';

const VisitorApp = lazy(() =>
  import('./views/visitor/VisitorApp').then((m) => ({ default: m.VisitorApp }))
);
const StudentApp = lazy(() =>
  import('./views/student/StudentApp').then((m) => ({ default: m.StudentApp }))
);
const CoachApp = lazy(() =>
  import('./views/coach/CoachApp').then((m) => ({ default: m.CoachApp }))
);
const CofounderArteView = lazy(() =>
  import('./views/cofounder/CofounderArteView').then((m) => ({ default: m.CofounderArteView }))
);
const AdminApp = lazy(() =>
  import('./views/admin/AdminApp').then((m) => ({ default: m.AdminApp }))
);

function readInitialEventId(): string | null {
  if (typeof window === 'undefined') return null;
  const param = new URLSearchParams(window.location.search).get('event');
  return param && param.trim() ? param.trim() : null;
}

const RoleFallback: React.FC = () => (
  <div className="flex-1 flex items-center justify-center bg-transparent">
    <div className="w-7 h-7 rounded-full border-2 border-sand border-t-terracotta animate-spin" />
  </div>
);

const ShaletaRoot: React.FC = () => {
  const { role, setRole } = useAppState();
  const [initialEventId] = useState<string | null>(() => readInitialEventId());
  const [entryScreen, setEntryScreen] = useState<'preloader' | 'access' | 'app'>(() =>
    readInitialEventId() ? 'app' : 'preloader'
  );
  const [checkoutPayload, setCheckoutPayload] = useState<CheckoutPayload | null>(null);

  const handleEnterRole = (selectedRole: AppRole) => {
    setCheckoutPayload(null);
    setRole(selectedRole);
    setEntryScreen('app');
  };

  const handleOpenProfileAccess = () => {
    setCheckoutPayload(null);
    setEntryScreen('access');
  };

  return (
    <IPhoneShell>
      <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
        <Suspense fallback={<RoleFallback />}>
          {role === 'VISITOR' && (
            <VisitorApp
              onCheckout={setCheckoutPayload}
              onOpenAccess={handleOpenProfileAccess}
              initialEventId={initialEventId}
            />
          )}
          {role === 'STUDENT' && (
            <StudentApp
              onCheckout={setCheckoutPayload}
              onOpenAccess={handleOpenProfileAccess}
              initialEventId={initialEventId}
            />
          )}
          {role === 'COACH' && <CoachApp onOpenAccess={handleOpenProfileAccess} />}
          {role === 'COFOUNDER' && <CofounderArteView onOpenAccess={handleOpenProfileAccess} />}
          {role === 'ADMIN' && <AdminApp onOpenAccess={handleOpenProfileAccess} />}
        </Suspense>

        <ToastBanner />
        <AudioControlSheet />
        <HybridCheckoutSheet
          payload={checkoutPayload}
          onClose={() => setCheckoutPayload(null)}
        />

        <AnimatePresence>
          {entryScreen !== 'app' && (
            <SplashOverlay
              key={entryScreen}
              initialPhase={entryScreen}
              onEnterRole={handleEnterRole}
            />
          )}
        </AnimatePresence>
      </div>
    </IPhoneShell>
  );
};

export const App: React.FC = () => (
  <I18nProvider>
    <YogaAudioProvider>
      <AppStateProvider>
        <ShaletaRoot />
      </AppStateProvider>
    </YogaAudioProvider>
  </I18nProvider>
);

export default App;
