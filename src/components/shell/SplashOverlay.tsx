import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ChevronDown,
  ChevronRight,
  Compass,
  Crown,
  Eye,
  EyeOff,
  Flower2,
  Loader2,
  Lock,
  Palette,
  Sparkles,
  UserCheck,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useYogaAudio } from '../../audio/AudioContext';
import { useAppState } from '../../context/AppStateContext';
import { resetUserPassword, signInWithGoogle } from '../../firebase/auth';
import { fetchUserRoleAndProfile } from '../../firebase/firestoreRepo';
import { ADMIN_EMAIL } from '../../firebase/client';
import type { AppRole, Weekday } from '../../types/domain';
import { ShaletaLogo } from './ShaletaLogo';

interface SplashOverlayProps {
  initialPhase?: 'preloader' | 'access';
  onEnterRole: (role: AppRole) => void;
}

const DEMO_ACCESS_PIN = '2027';

const INTOLERANCE_CHIPS = [
  'Gluten',
  'Lactosa',
  'Frutos secos',
  'Vegetariana',
  'Vegana',
  'Marisco',
  'Huevo',
] as const;

type ShaletaChoice = 'PLAN_1_TUE' | 'PLAN_1_THU' | 'PLAN_2_DAYS';

export const SplashOverlay: React.FC<SplashOverlayProps> = ({
  initialPhase = 'preloader',
  onEnterRole,
}) => {
  const { lang, setLang, t } = useI18n();
  const { playing, startWithPreset, togglePlay } = useYogaAudio();
  const {
    authUser,
    toast,
    switchDemoStudent,
    loginUserAccount,
    registerUserAccount,
  } = useAppState();

  const [phase, setPhase] = useState<'preloader' | 'access'>(initialPhase);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [authTab, setAuthTab] = useState<'login' | 'register'>('login');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authFeedback, setAuthFeedback] = useState<string | null>(null);
  const [externalAuthUrl, setExternalAuthUrl] = useState<string | null>(null);
  const [demoOpen, setDemoOpen] = useState(false);

  // Login form state
  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [showLoginPw, setShowLoginPw] = useState(false);
  const [resetLoading, setResetLoading] = useState(false);

  // Register form state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [showRegPw, setShowRegPw] = useState(false);
  const [regPhone, setRegPhone] = useState('');
  const [regIntolerances, setRegIntolerances] = useState<string[]>([]);
  const [regDietaryNotes, setRegDietaryNotes] = useState('');
  const [regInjuries, setRegInjuries] = useState('');
  const [regWantsShaleta, setRegWantsShaleta] = useState(false);
  const [regShaletaChoice, setRegShaletaChoice] = useState<ShaletaChoice>('PLAN_1_TUE');

  // Demo PIN modal state (Coach, Cofounder, Admin)
  const [pendingPinDemo, setPendingPinDemo] = useState<{
    title: string;
    onUnlock: () => void;
  } | null>(null);
  const [demoPin, setDemoPin] = useState('');
  const [demoPinError, setDemoPinError] = useState(false);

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

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthFeedback(null);
    setAuthLoading(true);
    try {
      const res = await loginUserAccount(loginEmail, loginPassword);
      if (res.ok && res.role) {
        await enterRoleWithAudio(res.role);
      } else {
        setAuthError(res.error || (lang === 'ca' ? 'No s’ha pogut iniciar sessió.' : 'No se pudo iniciar sesión.'));
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleForgotPassword = async () => {
    setAuthError(null);
    setAuthFeedback(null);
    setResetLoading(true);
    try {
      const res = await resetUserPassword(loginEmail);
      if (res.ok) {
        setAuthFeedback(res.message);
        toast(res.message, 'success');
      } else {
        setAuthError(res.message);
      }
    } finally {
      setResetLoading(false);
    }
  };

  const toggleIntolerance = (chip: string) => {
    setRegIntolerances((prev) =>
      prev.includes(chip) ? prev.filter((item) => item !== chip) : [...prev, chip]
    );
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthFeedback(null);
    setAuthLoading(true);
    try {
      const requestedPlan: 'PLAN_1_DAY' | 'PLAN_2_DAYS' | undefined = regWantsShaleta
        ? regShaletaChoice === 'PLAN_2_DAYS'
          ? 'PLAN_2_DAYS'
          : 'PLAN_1_DAY'
        : undefined;
      const requestedDay: Weekday | undefined = regWantsShaleta
        ? regShaletaChoice === 'PLAN_1_THU'
          ? 'THU'
          : 'TUE'
        : undefined;

      const res = await registerUserAccount({
        fullName: regName,
        email: regEmail,
        password: regPassword,
        phoneE164: regPhone,
        dietaryIntolerances: regIntolerances,
        dietaryNotes: regDietaryNotes,
        injuries: regInjuries,
        medicalNotes: '',
        wantsShaleta: regWantsShaleta,
        requestedPlan,
        requestedDay,
      });
      if (res.ok) {
        await enterRoleWithAudio(res.role);
      } else {
        setAuthError(res.error || (lang === 'ca' ? 'No s’ha pogut crear el compte.' : 'No se pudo crear la cuenta.'));
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthFeedback(null);
    setAuthLoading(true);
    try {
      const res = await signInWithGoogle();
      if (res.needsExternalBrowser && res.standaloneUrl) {
        setExternalAuthUrl(res.standaloneUrl);
        toast(res.errorMessage || t.common.openInBrowser, 'warning');
      } else if (res.user) {
        setExternalAuthUrl(null);
        let targetRole: AppRole = 'STUDENT';
        if (res.user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          targetRole = 'ADMIN';
        } else {
          try {
            const fetched = await fetchUserRoleAndProfile(res.user.uid);
            if (fetched) {
              targetRole = fetched.role;
              if (fetched.profile && (fetched.role === 'STUDENT' || fetched.role === 'COFOUNDER')) {
                switchDemoStudent(fetched.profile.id);
              }
            }
          } catch {
            targetRole = 'STUDENT';
          }
        }
        toast(
          lang === 'ca'
            ? `Et donem la benvinguda, ${res.user.displayName || 'Shaleta'}`
            : `Te damos la bienvenida, ${res.user.displayName || 'Shaleta'}`,
          'success'
        );
        await enterRoleWithAudio(targetRole);
      } else if (res.errorMessage) {
        toast(res.errorMessage, 'alert');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const openPinModal = (title: string, onUnlock: () => void) => {
    setDemoPin('');
    setDemoPinError(false);
    setPendingPinDemo({ title, onUnlock });
  };

  const handleDemoPinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingPinDemo) return;
    if (demoPin.trim() === DEMO_ACCESS_PIN) {
      const { onUnlock } = pendingPinDemo;
      setPendingPinDemo(null);
      setDemoPinError(false);
      onUnlock();
    } else {
      setDemoPinError(true);
    }
  };

  const demoRows: {
    id: string;
    title: string;
    badge: string;
    icon: React.FC<{ className?: string; strokeWidth?: number }>;
    accent: string;
    onClick: () => void;
  }[] = [
    {
      id: 'demo-anna',
      title: lang === 'ca' ? 'Membre Shaleta' : 'Miembro Shaleta',
      badge: 'Anna Soler',
      icon: Flower2,
      accent: 'bg-terracotta-soft text-terracotta-dark border-terracotta/25',
      onClick: () => {
        switchDemoStudent('stu-anna');
        enterRoleWithAudio('STUDENT');
      },
    },
    {
      id: 'demo-eva',
      title: lang === 'ca' ? 'Membre Esdeveniments' : 'Miembro Eventos',
      badge: 'Eva',
      icon: Compass,
      accent: 'bg-travertine text-ink-earth border-sand',
      onClick: () => {
        switchDemoStudent('stu-eva');
        enterRoleWithAudio('STUDENT');
      },
    },
    {
      id: 'demo-ina',
      title: lang === 'ca' ? 'Equip Coach' : 'Equipo Coach',
      badge: 'PIN',
      icon: UserCheck,
      accent: 'bg-eucalyptus-soft text-eucalyptus-deep border-eucalyptus/30',
      onClick: () => {
        openPinModal(
          lang === 'ca' ? 'Accés Equip Coach' : 'Acceso Equipo Coach',
          () => {
            void enterRoleWithAudio('COACH');
          }
        );
      },
    },
    {
      id: 'demo-claudia',
      title: lang === 'ca' ? 'Cofundadora Art i Asana' : 'Cofundadora Arte y Asana',
      badge: 'PIN',
      icon: Palette,
      accent: 'bg-terracotta-soft/75 text-terracotta-dark border-terracotta/25',
      onClick: () => {
        openPinModal(
          lang === 'ca' ? 'Accés Cofundadora Art i Asana' : 'Acceso Cofundadora Arte y Asana',
          () => {
            switchDemoStudent('cofounder-claudia');
            void enterRoleWithAudio('COFOUNDER');
          }
        );
      },
    },
    {
      id: 'demo-laura',
      title: 'Laura · Directora',
      badge: 'PIN',
      icon: Crown,
      accent: 'bg-ochre-soft text-ochre-deep border-ochre/30',
      onClick: () => {
        openPinModal(
          lang === 'ca' ? 'Accés Laura · Directora' : 'Acceso Laura · Directora',
          () => {
            void enterRoleWithAudio('ADMIN');
          }
        );
      },
    },
  ];

  return (
    <motion.div
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.4, ease: [0.22, 1, 0.36, 1] } }}
      className="absolute inset-0 z-[70] bg-linen-logo flex flex-col overflow-hidden select-none"
    >
      {/* Mobile-native 9:16 bamboo & eucalyptus background */}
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
            'radial-gradient(ellipse 85% 65% at 50% 42%, rgba(233,231,218,0.48) 0%, rgba(233,231,218,0.22) 100%)',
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

            {/* Scrollable mobile-first auth access body */}
            <div className="flex-1 overflow-y-auto no-scrollbar px-5 pb-8 pt-2 space-y-3.5">
              {/* Brand Emblem */}
              <div className="flex flex-col items-center text-center pt-1">
                <ShaletaLogo size="access" />
              </div>

              {/* Prominent Top Guest Entry CTA */}
              <button
                type="button"
                onClick={() => enterRoleWithAudio('VISITOR')}
                className="w-full text-left p-3.5 rounded-[22px] bg-linen-ivory/95 border border-sand shadow-card hover:border-oak active:scale-[0.98] transition-all flex items-center gap-3"
              >
                <div className="w-10 h-10 rounded-2xl bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep flex items-center justify-center shrink-0">
                  <Compass className="w-5 h-5" strokeWidth={1.6} />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold text-ink-obsidian">
                    {lang === 'ca' ? 'Entrar com a visitant' : 'Entrar como visitante'}
                  </p>
                  <p className="text-[11px] text-ink-stone truncate">
                    {lang === 'ca' ? 'Veure agenda, galeria i tarifes' : 'Ver agenda, galería y tarifas'}
                  </p>
                </div>
                <ChevronRight className="w-4 h-4 text-ink-stone shrink-0" strokeWidth={1.6} />
              </button>

              {/* Main Auth Card: Iniciar sesión | Crear cuenta */}
              <div className="rounded-[24px] bg-linen-ivory/95 border border-sand shadow-card p-4 space-y-3.5">
                <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand/70">
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('login');
                      setAuthError(null);
                      setAuthFeedback(null);
                    }}
                    className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                      authTab === 'login'
                        ? 'bg-linen-ivory text-ink-obsidian shadow-card'
                        : 'text-ink-stone'
                    }`}
                  >
                    {lang === 'ca' ? 'Iniciar sessió' : 'Iniciar sesión'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setAuthTab('register');
                      setAuthError(null);
                      setAuthFeedback(null);
                    }}
                    className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                      authTab === 'register'
                        ? 'bg-linen-ivory text-ink-obsidian shadow-card'
                        : 'text-ink-stone'
                    }`}
                  >
                    {lang === 'ca' ? 'Crear compte' : 'Crear cuenta'}
                  </button>
                </div>

                {authError && (
                  <p className="text-[11.5px] leading-snug text-clay bg-clay-soft/70 border border-clay/25 rounded-xl px-3 py-2 font-medium">
                    {authError}
                  </p>
                )}

                {authFeedback && (
                  <p className="text-[11.5px] leading-snug text-eucalyptus-deep bg-eucalyptus-soft/80 border border-eucalyptus/30 rounded-xl px-3 py-2 font-medium">
                    {authFeedback}
                  </p>
                )}

                {authTab === 'login' ? (
                  <form onSubmit={handleLoginSubmit} className="space-y-3 select-text">
                    <label className="block">
                      <span className="text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Correu electrònic' : 'Correo electrónico'}
                      </span>
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={loginEmail}
                        onChange={(e) => setLoginEmail(e.target.value)}
                        placeholder="tu@correo.es"
                        className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2.5 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                      />
                    </label>

                    <label className="block">
                      <span className="text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Contrasenya' : 'Contraseña'}
                      </span>
                      <div className="relative mt-1">
                        <input
                          type={showLoginPw ? 'text' : 'password'}
                          required
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="••••••"
                          className="w-full rounded-xl bg-linen-canvas border border-sand pl-3 pr-10 py-2.5 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                        />
                        <button
                          type="button"
                          onClick={() => setShowLoginPw((v) => !v)}
                          aria-label={showLoginPw ? 'Ocultar contraseña' : 'Ver contraseña'}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-stone p-1"
                        >
                          {showLoginPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                        </button>
                      </div>
                    </label>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={resetLoading}
                        onClick={handleForgotPassword}
                        className="text-[11px] font-medium text-terracotta-dark hover:underline disabled:opacity-50"
                      >
                        {lang === 'ca' ? 'Has oblidat la contrasenya?' : '¿Olvidaste tu contraseña?'}
                      </button>
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-3 rounded-full bg-ink-obsidian text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 shadow-warm active:scale-[0.98] disabled:opacity-60 transition-transform"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>{lang === 'ca' ? 'Entrar al meu espai' : 'Entrar a mi espacio'}</span>
                    </button>

                    <div className="relative py-1 flex items-center gap-2">
                      <div className="flex-1 h-px bg-sand/80" />
                      <span className="text-[10px] uppercase tracking-wider text-ink-stone">
                        {lang === 'ca' ? 'o' : 'o'}
                      </span>
                      <div className="flex-1 h-px bg-sand/80" />
                    </div>

                    <button
                      type="button"
                      disabled={authLoading}
                      onClick={handleGoogleSignIn}
                      className="w-full py-2.5 rounded-full bg-linen-canvas border border-sand text-ink-earth text-[12px] font-medium flex items-center justify-center gap-2 active:scale-[0.98] disabled:opacity-60 transition-transform"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-oak" strokeWidth={1.6} />
                      <span>
                        {authUser
                          ? `${lang === 'ca' ? 'Continuar amb' : 'Continuar como'} ${authUser.displayName?.split(' ')[0] || 'Google'}`
                          : t.common.signInGoogle}
                      </span>
                    </button>
                    {externalAuthUrl && (
                      <a
                        href={externalAuthUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block text-center text-[11px] font-semibold text-terracotta-dark underline py-0.5"
                      >
                        {t.common.openInBrowser}
                      </a>
                    )}
                  </form>
                ) : (
                  <form onSubmit={handleRegisterSubmit} className="space-y-3 select-text">
                    <label className="block">
                      <span className="text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Nom complet' : 'Nombre completo'}
                      </span>
                      <input
                        type="text"
                        required
                        autoComplete="name"
                        value={regName}
                        onChange={(e) => setRegName(e.target.value)}
                        placeholder={lang === 'ca' ? 'Nom i cognoms' : 'Nombre y apellidos'}
                        className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                      />
                    </label>

                    <div className="grid grid-cols-1 gap-2.5">
                      <label className="block">
                        <span className="text-[11px] font-medium text-ink-stone">
                          {lang === 'ca' ? 'Correu electrònic' : 'Correo electrónico'}
                        </span>
                        <input
                          type="email"
                          required
                          autoComplete="email"
                          value={regEmail}
                          onChange={(e) => setRegEmail(e.target.value)}
                          placeholder="tu@correo.es"
                          className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                        />
                      </label>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="block">
                          <span className="text-[11px] font-medium text-ink-stone">
                            {lang === 'ca' ? 'Contrasenya (mín. 6)' : 'Contraseña (mín. 6)'}
                          </span>
                          <div className="relative mt-1">
                            <input
                              type={showRegPw ? 'text' : 'password'}
                              required
                              minLength={6}
                              autoComplete="new-password"
                              value={regPassword}
                              onChange={(e) => setRegPassword(e.target.value)}
                              placeholder="••••••"
                              className="w-full rounded-xl bg-linen-canvas border border-sand pl-2.5 pr-8 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                            />
                            <button
                              type="button"
                              onClick={() => setShowRegPw((v) => !v)}
                              aria-label={showRegPw ? 'Ocultar' : 'Ver'}
                              className="absolute right-1.5 top-1/2 -translate-y-1/2 text-ink-stone p-0.5"
                            >
                              {showRegPw ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                            </button>
                          </div>
                        </label>

                        <label className="block">
                          <span className="text-[11px] font-medium text-ink-stone">WhatsApp</span>
                          <input
                            type="tel"
                            required
                            autoComplete="tel"
                            value={regPhone}
                            onChange={(e) => setRegPhone(e.target.value)}
                            placeholder="+34 600 123 456"
                            className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                          />
                        </label>
                      </div>
                    </div>

                    {/* Intolerances chips */}
                    <div className="space-y-1.5">
                      <span className="block text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Intoleràncies i alimentació' : 'Intolerancias y alimentación'}
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        {INTOLERANCE_CHIPS.map((chip) => {
                          const selected = regIntolerances.includes(chip);
                          return (
                            <button
                              key={chip}
                              type="button"
                              onClick={() => toggleIntolerance(chip)}
                              className={`px-2.5 py-1 rounded-full border text-[11px] font-medium transition-colors ${
                                selected
                                  ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark'
                                  : 'bg-linen-canvas border-sand text-ink-earth'
                              }`}
                            >
                              {chip}
                            </button>
                          );
                        })}
                      </div>
                      <input
                        type="text"
                        value={regDietaryNotes}
                        onChange={(e) => setRegDietaryNotes(e.target.value)}
                        placeholder={
                          lang === 'ca'
                            ? 'Altres notes d’alimentació (opcional)'
                            : 'Otras notas de alimentación (opcional)'
                        }
                        className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-1.5 text-[12px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                      />
                    </div>

                    {/* Injuries */}
                    <label className="block">
                      <span className="text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Lesions o adaptacions (opcional)' : 'Lesiones o adaptaciones (opcional)'}
                      </span>
                      <textarea
                        rows={2}
                        value={regInjuries}
                        onChange={(e) => setRegInjuries(e.target.value)}
                        placeholder={
                          lang === 'ca'
                            ? 'Ex.: molèstia lumbar, genoll, embaràs…'
                            : 'Ej.: molestia lumbar, rodilla, embarazo…'
                        }
                        className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px] text-ink-obsidian resize-none focus:outline-none focus:border-terracotta"
                      />
                    </label>

                    {/* Participation choice cards */}
                    <div className="space-y-2">
                      <span className="block text-[11px] font-medium text-ink-stone">
                        {lang === 'ca' ? 'Com vols participar?' : '¿Cómo quieres participar?'}
                      </span>

                      <button
                        type="button"
                        onClick={() => setRegWantsShaleta(false)}
                        className={`w-full text-left p-3 rounded-2xl border transition-all ${
                          !regWantsShaleta
                            ? 'bg-eucalyptus-soft/75 border-eucalyptus/45 text-ink-obsidian'
                            : 'bg-linen-canvas border-sand text-ink-earth'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              !regWantsShaleta ? 'border-eucalyptus-deep' : 'border-ink-stone/40'
                            }`}
                          >
                            {!regWantsShaleta && <span className="w-2 h-2 rounded-full bg-eucalyptus-deep" />}
                          </span>
                          <span className="text-[12.5px] font-semibold">
                            {lang === 'ca'
                              ? 'Només Retirs, Diumenges i Art i Asana'
                              : 'Solo Retiros, Domingos y Arte y Asana'}
                          </span>
                        </div>
                      </button>

                      <button
                        type="button"
                        onClick={() => setRegWantsShaleta(true)}
                        className={`w-full text-left p-3 rounded-2xl border transition-all ${
                          regWantsShaleta
                            ? 'bg-terracotta-soft/75 border-terracotta/45 text-ink-obsidian'
                            : 'bg-linen-canvas border-sand text-ink-earth'
                        }`}
                      >
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-4 h-4 rounded-full border-2 flex items-center justify-center shrink-0 ${
                              regWantsShaleta ? 'border-terracotta-dark' : 'border-ink-stone/40'
                            }`}
                          >
                            {regWantsShaleta && <span className="w-2 h-2 rounded-full bg-terracotta-dark" />}
                          </span>
                          <span className="text-[12.5px] font-semibold">
                            {lang === 'ca'
                              ? 'Sol·licitar plaça a Shaleta (classes M/J)'
                              : 'Solicitar plaza en Shaleta (clases M/J)'}
                          </span>
                        </div>
                        <p className="text-[10.5px] text-ink-stone mt-1 pl-6">
                          {lang === 'ca'
                            ? 'S’activarà quan Laura confirmi el pagament de la quota.'
                            : 'Se activará cuando Laura confirme el pago de tu cuota.'}
                        </p>
                      </button>

                      {regWantsShaleta && (
                        <div className="grid grid-cols-3 gap-1.5 pt-0.5">
                          {(
                            [
                              {
                                id: 'PLAN_1_TUE' as const,
                                label: lang === 'ca' ? '1 dia · Dimarts' : '1 día · Martes',
                              },
                              {
                                id: 'PLAN_1_THU' as const,
                                label: lang === 'ca' ? '1 dia · Dijous' : '1 día · Jueves',
                              },
                              {
                                id: 'PLAN_2_DAYS' as const,
                                label: lang === 'ca' ? '2 dies · Dm/Dj' : '2 días · Mar/Jue',
                              },
                            ] as const
                          ).map((opt) => (
                            <button
                              key={opt.id}
                              type="button"
                              onClick={() => setRegShaletaChoice(opt.id)}
                              className={`py-2 px-1.5 rounded-xl border text-[10.5px] font-semibold text-center leading-tight transition-colors ${
                                regShaletaChoice === opt.id
                                  ? 'bg-ink-obsidian border-ink-obsidian text-linen-ivory'
                                  : 'bg-linen-canvas border-sand text-ink-earth'
                              }`}
                            >
                              {opt.label}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <button
                      type="submit"
                      disabled={authLoading}
                      className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 shadow-warm active:scale-[0.98] disabled:opacity-60 transition-transform"
                    >
                      {authLoading && <Loader2 className="w-4 h-4 animate-spin" />}
                      <span>
                        {regWantsShaleta
                          ? lang === 'ca'
                            ? 'Crear compte i sol·licitar plaça'
                            : 'Crear cuenta y solicitar plaza'
                          : lang === 'ca'
                            ? 'Crear el meu compte'
                            : 'Crear mi cuenta'}
                      </span>
                    </button>
                  </form>
                )}
              </div>

              {/* Discreet Collapsible Quick Demo Access Accordion */}
              <div className="rounded-[20px] bg-linen-ivory/80 border border-sand/85 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setDemoOpen((v) => !v)}
                  className="w-full px-4 py-3 flex items-center justify-between text-left active:bg-travertine/50 transition-colors"
                >
                  <span className="text-[11.5px] font-semibold uppercase tracking-[0.14em] text-ink-earth">
                    {lang === 'ca' ? 'Accés demo ràpid' : 'Acceso demo rápido'}
                  </span>
                  <ChevronDown
                    className={`w-4 h-4 text-ink-stone transition-transform duration-200 ${
                      demoOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                <AnimatePresence initial={false}>
                  {demoOpen && (
                    <motion.div
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: 'auto', opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      transition={{ duration: 0.22 }}
                      className="overflow-hidden"
                    >
                      <div className="px-3 pb-3 space-y-1.5 border-t border-sand/60 pt-2">
                        {demoRows.map((row) => {
                          const Icon = row.icon;
                          return (
                            <button
                              key={row.id}
                              type="button"
                              onClick={row.onClick}
                              className="w-full flex items-center gap-2.5 p-2.5 rounded-2xl bg-linen-canvas/90 border border-sand/80 hover:border-oak active:scale-[0.98] transition-all text-left"
                            >
                              <div
                                className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 ${row.accent}`}
                              >
                                <Icon className="w-4 h-4" strokeWidth={1.6} />
                              </div>
                              <div className="min-w-0 flex-1 flex items-center gap-1.5">
                                <span className="text-[12.5px] font-semibold text-ink-obsidian truncate">
                                  {row.title}
                                </span>
                                <span className="px-1.5 py-0.5 rounded-full bg-travertine text-[9.5px] font-medium text-ink-earth shrink-0">
                                  {row.badge}
                                </span>
                              </div>
                              <ChevronRight className="w-3.5 h-3.5 text-ink-stone shrink-0" />
                            </button>
                          );
                        })}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Demo Access PIN Modal */}
      <AnimatePresence>
        {pendingPinDemo && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="absolute inset-0 z-30 bg-ink-obsidian/55 backdrop-blur-sm flex items-center justify-center p-5"
          >
            <motion.form
              onSubmit={handleDemoPinSubmit}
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
                    {pendingPinDemo.title}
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
                  value={demoPin}
                  onChange={(e) => {
                    setDemoPin(e.target.value);
                    setDemoPinError(false);
                  }}
                  placeholder="••••"
                  className="w-full text-center tracking-[0.45em] text-[20px] font-semibold rounded-2xl bg-linen-canvas border border-sand px-4 py-3 text-ink-obsidian focus:outline-none focus:border-terracotta"
                />
                {demoPinError && (
                  <p className="text-[11px] text-clay text-center mt-1.5 font-medium">
                    {lang === 'ca' ? 'Codi incorrecte. Torna-ho a provar.' : 'Código incorrecto. Inténtalo de nuevo.'}
                  </p>
                )}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setPendingPinDemo(null)}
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
