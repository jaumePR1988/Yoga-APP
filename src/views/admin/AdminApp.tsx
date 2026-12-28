import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarHeart,
  Flower2,
  Home,
  LogOut,
  Settings2,
  Wallet,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { signOutUser } from '../../firebase/auth';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { AdminTodayView } from './AdminTodayView';
import { AdminShaletaView } from './AdminShaletaView';
import { AdminEventsView } from './AdminEventsView';
import { AdminFinanceView } from './AdminFinanceView';
import { AdminStudioView } from './AdminStudioView';

interface AdminAppProps {
  onOpenAccess: () => void;
}

export const AdminApp: React.FC<AdminAppProps> = ({ onOpenAccess }) => {
  const { t } = useI18n();
  const { state, authUser } = useAppState();
  const [activeTab, setActiveTab] = useState<'today' | 'shaleta' | 'events' | 'finances' | 'studio'>('today');
  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  const pendingBadge = state.paymentSubmissions.filter((p) => p.status === 'PENDING_VERIFICATION').length;

  const tabs = [
    { id: 'today', label: t.nav.admin.today, icon: Home, badge: pendingBadge },
    { id: 'shaleta', label: t.nav.admin.shaleta, icon: Flower2 },
    { id: 'events', label: t.nav.admin.events, icon: CalendarHeart },
    { id: 'finances', label: t.nav.admin.finances, icon: Wallet },
    { id: 'studio', label: t.nav.admin.studio, icon: Settings2 },
  ];

  const headerTitles = {
    today: 'Hoy',
    shaleta: 'Shaleta',
    events: 'Eventos',
    finances: 'Finanzas',
    studio: 'Estudio',
  };

  const handleSwitchProfile = async () => {
    if (authUser) await signOutUser();
    onOpenAccess();
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      <header className="shrink-0 ios-glass border-b border-sand/60 px-4 pt-3 pb-2.5 flex items-center justify-between gap-2 safe-top z-20">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-stone">Laura Griera</p>
          <p className="font-serif text-[22px] leading-tight text-ink-obsidian">
            {headerTitles[activeTab]}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <AudioPillButton />
          <button
            type="button"
            onClick={handleSwitchProfile}
            aria-label="Cambiar perfil"
            className="w-9 h-9 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth hover:text-ink-obsidian active:scale-95 transition-transform"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      <main ref={mainRef} className="flex-1 overflow-y-auto no-scrollbar px-4 pt-4 pb-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
          >
            {activeTab === 'today' && <AdminTodayView onNavigateTab={setActiveTab} />}
            {activeTab === 'shaleta' && <AdminShaletaView />}
            {activeTab === 'events' && <AdminEventsView />}
            {activeTab === 'finances' && <AdminFinanceView />}
            {activeTab === 'studio' && <AdminStudioView onOpenAccess={onOpenAccess} />}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomTabBar
        tabs={tabs}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
      />
    </div>
  );
};
