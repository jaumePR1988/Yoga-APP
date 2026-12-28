import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronRight,
  Compass,
  Crown,
  Flower2,
  Lock,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useYogaAudio } from '../../audio/AudioContext';
import { useAppState } from '../../context/AppStateContext';
import { signInWithGoogle } from '../../firebase/auth';
import type { AppRole } from '../../types/domain';
import { ShaletaLogo } from './ShaletaLogo';

interface SplashOverlayProps {
  initialPhase?: 'preloader' | 'access';
  onEnterRole: (role: AppRole) => void;
}

const ADMIN_DEMO_PIN = '2027';

export const SplashOverlay: React.FC<SplashOverlayProps> = ({
  initialPhase = 'preloader',
  onEnterRole,
}) => {
  const { lang, setLang, t } = useI18n();
  const { playing, startWithPreset, togglePlay } = useYogaAudio();
  const { authUser, toast } = useAppState();

  const [phase, setPhase] = useState<'preloader' | 'access'>(initialPhase);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);
  const [externalAuthUrl, setExternalAuthUrl] = useState<string | null>(null);
  const [adminPinOpen, setAdminPinOpen] = useState(false);
  const [adminPin, setAdminPin] = useState('');
  const [adminPinError, setAdminPinError] = useState(false);

  useEffect(() => {
    if (phase !== 'preloader') return;
    const timer = window.setTimeout(() => {
      setPhase('access');
    }, 3600);
    return () => window.clearTimeout(timer);
  }, [phase]);

  const enterRoleWithAudio = async (selectedRole: AppRole) => {
    if (musicEnabled && !playing) {
      await startWithPreset('rain');
    } else if (!musicEnabled && playing) {
      await togglePlay();
    }
    onEnterRole(selectedRole);
  };

  const handleSelectProfile = async (selectedRole: AppRole) => {
    if (selectedRole === 'ADMIN') {
      setAdminPin('');
      setAdminPinError(false);
      setAdminPinOpen(true);
      return;
    }
    await enterRoleWithAudio(selectedRole);
  };

  const handleAdminPinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (adminPin.trim() === ADMIN_DEMO_PIN) {
      setAdminPinOpen(false);
      setAdminPinError(false);
      await enterRoleWithAudio('ADMIN');
    } else {
      setAdminPinError(true);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res.needsExternalBrowser && res.standaloneUrl) {
        setExternalAuthUrl(res.standaloneUrl);
        toast(res.errorMessage || t.common.openInBrowser, 'warning');
      } else if (res.user) {
        setExternalAuthUrl(null);
        if (musicEnabled && !playing) {
          await startWithPreset('rain');
        }
        toast(
          lang === 'ca'
            ? `Benvinguda, ${res.user.displayName || 'Shaleta'}`
            : `Bienvenida, ${res.user.displayName || 'Shaleta'}`,
          'success'
        );
        const isLaura = res.user.email === 'jpedragosar@gmail.com';
        onEnterRole(isLaura ? 'ADMIN' : 'STUDENT');
      } else if (res.errorMessage) {
        toast(res.errorMessage, 'alert');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const profileCards: {
    role: AppRole;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    accent: string;
  }[] = [
    {
      role: 'STUDENT',
      title: lang === 'ca' ? 'Alumna' : 'Alumna',
      subtitle: lang === 'ca' ? 'Classes M/J, diumenges, retirs i perfil' : 'Clases M/J, domingos, retiros y perfil',
      badge: 'Anna Soler',
      icon: Flower2,
      accent: 'bg-terracotta-soft text-terracotta-dark border-terracotta/25',
    },
    {
      role: 'ADMIN',
      title: lang === 'ca' ? 'Laura · Directora' : 'Laura · Directora',
      subtitle: lang === 'ca' ? 'Gestió, esdeveniments, alumnes i finances' : 'Gestión, eventos, alumnas y finanzas',
      badge: lang === 'ca' ? 'Estudi' : 'Estudio',
      icon: Crown,
      accent: 'bg-ochre-soft text-ochre-deep border-ochre/30',
    },
    {
      role: 'COACH',
      title: lang === 'ca' ? 'Professora · Coach' : 'Profesora · Coach',
      subtitle: lang === 'ca' ? 'Agenda assignada, llista i avisos' : 'Agenda asignada, lista y avisos',
      badge: 'Ina Morales',
      icon: UserCheck,
      accent: 'bg-eucalyptus-soft text-eucalyptus-deep border-eucalyptus/30',
    },
    {
      role: 'VISITOR',
      title: lang === 'ca' ? 'Explorar sense compte' : 'Explorar sin cuenta',
      subtitle: lang === 'ca' ? 'Agenda pública, galeria i tarifes' : 'Agenda pública, galería y tarifas',
      badge: lang === 'ca' ? 'Visitant' : 'Visitante',
      icon: Compass,
      accent: 'bg-travertine text-ink-earth border-sand',
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
      className="absolute inset-0 z-[70] bg-linen-logo flex flex-col overflow-hidden select-none"
    >
      {/* Mobile-native 9:16 bamboo & eucalyptus background inside the phone screen */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0 opacity-[0.68] bg-cover bg-center"
        style={{ backgroundImage: "url('/images/bg-zen-mobile.jpg')" }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-0"
        style={{
          background:
            'radial-gradient(ellipse 85% 65% at 50% 42%, rgba(233,231,218,0.45) 0%, rgba(233,231,218,0.18) 100%)',
        }}
      />
      <AnimatePresence mode="wait">
        {phase === 'preloader' ? (
          <motion.button
            key="preloader"
            type="button"
            onClick={() => setPhase('access')}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, scale: 1.03, transition: { duration: 0.4 } }}
            className="relative z-10 flex-1 w-full flex flex-col items-center justify-center px-8 text-center cursor-pointer"
          >
            <div className="relative flex items-center justify-center">
              <motion.div
                initial={{ opacity: 0, scale: 0.92, y: 10 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                transition={{ duration: 0.9, ease: [0.22, 1, 0.36, 1] }}
                className="relative z-10"
              >
                <ShaletaLogo size="splash" />
              </motion.div>
            </div>

            <motion.p
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.35, duration: 0.7 }}
              className="font-serif italic text-[22px] text-ink-earth mt-6 tracking-wide"
            >
              {t.brand.splashLine}
            </motion.p>

            {/* Serene animated loading hairline */}
            <div className="mt-7 w-28 h-[2px] rounded-full bg-sand/90 overflow-hidden">
              <motion.div
                initial={{ x: '-100%' }}
                animate={{ x: '0%' }}
                transition={{ duration: 3.2, ease: [0.22, 1, 0.36, 1] }}
                className="h-full w-full bg-terracotta/80 rounded-full"
              />
            </div>
            <motion.span
              initial={{ opacity: 0 }}
              animate={{ opacity: 0.7 }}
              transition={{ delay: 0.5, duration: 0.6 }}
              className="mt-3 text-[10px] uppercase tracking-[0.22em] text-ink-stone"
            >
              Mollet · Gallecs
            </motion.span>
          </motion.button>
        ) : (
          <motion.div
            key="access"
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 flex-1 flex flex-col min-h-0 bg-transparent safe-top safe-bottom"
          >
            {/* Top discreet audio + language controls */}
            <div className="shrink-0 flex items-center justify-between px-5 pt-3 pb-1">
              <button
                type="button"
                onClick={() => setMusicEnabled((v) => !v)}
                className={`h-8 px-3 rounded-full border text-[11px] font-medium inline-flex items-center gap-1.5 transition-colors active:scale-95 ${
                  musicEnabled
                    ? 'bg-eucalyptus-soft/90 border-eucalyptus/35 text-eucalyptus-deep'
                    : 'bg-linen-ivory/80 border-sand text-ink-stone'
                }`}
              >
                {musicEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" strokeWidth={1.6} />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" strokeWidth={1.6} />
                )}
                <span>
                  {musicEnabled
                    ? lang === 'ca'
                      ? 'Amb música'
                      : 'Con música'
                    : lang === 'ca'
                      ? 'En silenci'
                      : 'En silencio'}
                </span>
              </button>

              <div
                className="inline-flex items-center p-0.5 rounded-full bg-linen-ivory/80 border border-sand"
                role="group"
                aria-label="Idioma"
              >
                {(['es', 'ca'] as const).map((code) => (
                  <button
                    key={code}
                    type="button"
                    onClick={() => setLang(code)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider transition-colors ${
                      lang === code
                        ? 'bg-ink-obsidian text-linen-ivory'
                        : 'text-ink-stone hover:text-ink-obsidian'
                    }`}
                  >
                    {code}
                  </button>
                ))}
              </div>
            </div>

            {/* Scrollable luxury profile access body */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-6 pt-2 flex flex-col justify-between gap-3">
              {/* Transparent Brand Emblem floating natively over zen bamboo/linen */}
              <div className="flex flex-col items-center text-center pt-2 pb-1">
                <ShaletaLogo size="access" />
                <p className="text-[11px] uppercase tracking-[0.2em] text-ink-earth mt-3 font-medium">
                  {lang === 'ca' ? 'Tria el teu perfil' : 'Elige tu perfil'}
                </p>
              </div>

              {/* 4 Profile Access Cards */}
              <div className="space-y-2.5">
                {profileCards.map((card, index) => {
                  const Icon = card.icon;
                  return (
                    <motion.button
                      key={card.role}
                      type="button"
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: 0.06 * index, duration: 0.35 }}
                      onClick={() => handleSelectProfile(card.role)}
                      className="w-full text-left p-3.5 rounded-[22px] bg-linen-ivory/95 border border-sand shadow-card hover:border-oak active:scale-[0.98] transition-all flex items-center gap-3.5"
                    >
                      <div
                        className={`w-11 h-11 rounded-2xl border flex items-center justify-center shrink-0 ${card.accent}`}
                      >
                        <Icon className="w-5 h-5" strokeWidth={1.6} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="text-[14px] font-semibold text-ink-obsidian truncate">
                            {card.title}
                          </span>
                          <span className="px-2 py-0.5 rounded-full bg-travertine text-[10px] font-medium text-ink-earth shrink-0">
                            {card.badge}
                          </span>
                        </div>
                        <p className="text-[11px] text-ink-stone mt-0.5 truncate">
                          {card.subtitle}
                        </p>
                      </div>
                      <ChevronRight className="w-4 h-4 text-ink-stone shrink-0" strokeWidth={1.6} />
                    </motion.button>
                  );
                })}
              </div>

              {/* Cloud Google Sign-In CTA */}
              <div className="space-y-2 pt-1">
                <button
                  type="button"
                  disabled={authLoading}
                  onClick={handleGoogleSignIn}
                  className="w-full py-3.5 rounded-full bg-ink-obsidian text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 shadow-warm active:scale-[0.98] disabled:opacity-60 transition-transform"
                >
                  <Sparkles className="w-4 h-4 text-oak" strokeWidth={1.6} />
                  <span>
                    {authUser
                      ? `${lang === 'ca' ? 'Continuar com' : 'Continuar como'} ${authUser.displayName?.split(' ')[0] || 'Google'}`
                      : t.common.signInGoogle}
                  </span>
                </button>
                {externalAuthUrl && (
                  <a
                    href={externalAuthUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block text-center text-[11px] font-semibold text-terracotta-dark underline py-1"
                  >
                    {t.common.openInBrowser}
                  </a>
                )}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin PIN Modal (2027) so students cannot snoop into Laura's dashboard */}
      <AnimatePresence>
        {adminPinOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 bg-ink-obsidian/55 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.form
              onSubmit={handleAdminPinSubmit}
              initial={{ scale: 0.94, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.94, opacity: 0 }}
              className="w-full max-w-[310px] p-5 rounded-3xl bg-linen-ivory border border-sand shadow-warm space-y-4"
            >
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-ochre-soft border border-ochre/30 text-ochre-deep flex items-center justify-center shrink-0">
                  <Lock className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="font-serif text-[20px] leading-tight text-ink-obsidian">
                    {lang === 'ca' ? 'Accés Laura · Directora' : 'Acceso Laura · Directora'}
                  </h3>
                  <p className="text-[11px] text-ink-stone">
                    {lang === 'ca' ? 'Introdueix el codi d’accés' : 'Introduce el código de acceso'}
                  </p>
                </div>
              </div>

              <div>
                <input
                  type="password"
                  inputMode="numeric"
                  maxLength={8}
                  autoFocus
                  value={adminPin}
                  onChange={(e) => {
                    setAdminPin(e.target.value);
                    setAdminPinError(false);
                  }}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.45em] text-[20px] font-semibold rounded-2xl bg-linen-canvas border border-sand px-4 py-3 text-ink-obsidian focus:outline-none focus:border-terracotta"
                />
                {adminPinError && (
                  <p className="text-[11px] text-clay text-center mt-1.5 font-medium">
                    {lang === 'ca' ? 'Codi incorrecte. Torna-ho a provar.' : 'Código incorrecto. Inténtalo de nuevo.'}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setAdminPinOpen(false)}
                  className="flex-1 py-2.5 rounded-full bg-travertine border border-sand text-[12px] font-semibold text-ink-earth"
                >
                  {lang === 'ca' ? 'Cancel·lar' : 'Cancelar'}
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                >
                  {lang === 'ca' ? 'Entrar' : 'Entrar'}
                </button>
              </div>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
};
