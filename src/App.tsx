import React, { useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { I18nProvider } from './i18n/I18nContext';
import { YogaAudioProvider } from './audio/AudioContext';
import { AppStateProvider, useAppState } from './context/AppStateContext';
import { IPhoneShell } from './components/shell/IPhoneShell';
import { SplashOverlay } from './components/shell/SplashOverlay';
import { AudioControlSheet } from './components/shell/AudioPillSheet';
import { ToastBanner } from './components/shell/ToastBanner';
import { HybridCheckoutSheet, type CheckoutPayload } from './components/shell/HybridCheckoutSheet';
import { VisitorApp } from './views/visitor/VisitorApp';
import { StudentApp } from './views/student/StudentApp';
import { CoachApp } from './views/coach/CoachApp';
import { AdminApp } from './views/admin/AdminApp';
import type { AppRole } from './types/domain';

const ShaletaRoot: React.FC = () => {
  const { role, setRole } = useAppState();
  const [entryScreen, setEntryScreen] = useState<'preloader' | 'access' | 'app'>('preloader');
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
        {role === 'VISITOR' && (
          <VisitorApp onCheckout={setCheckoutPayload} onOpenAccess={handleOpenProfileAccess} />
        )}
        {role === 'STUDENT' && (
          <StudentApp onCheckout={setCheckoutPayload} onOpenAccess={handleOpenProfileAccess} />
        )}
        {role === 'COACH' && <CoachApp onOpenAccess={handleOpenProfileAccess} />}
        {role === 'ADMIN' && <AdminApp onOpenAccess={handleOpenProfileAccess} />}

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
