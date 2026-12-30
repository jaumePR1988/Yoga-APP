import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  Bell,
  CalendarDays,
  CalendarPlus,
  Camera,
  CheckCircle2,
  Compass,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Home,
  Images,
  KeyRound,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Receipt,
  Sparkles,
  User,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { changeUserPassword, signOutUser } from '../../firebase/auth';
import { formatEur } from '../../domain/financeMath';
import { downloadIcsEvent } from '../../domain/calendarExport';
import { formatHumanDate, formatHumanDateRange, formatMonthYearLabel, getUpcomingPollMonthKey } from '../../domain/dateUtils';
import { getStudentMonthCalendarQuota } from '../../domain/annualCalendar';
import {
  buildWhatsAppUrl,
  calculateEffectiveMonth,
  checkRegularBookingEligibility,
  daysUntilDate,
  filterVisibleRegularSessions,
  getMonthLabel,
  isLastWeekOfMonth,
} from '../../domain/quotaRules';
import type { PaymentMethod, RegularSession, StudioEvent, Weekday } from '../../types/domain';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { BottomSheet } from '../../components/shell/BottomSheet';
import type { CheckoutPayload } from '../../components/shell/HybridCheckoutSheet';
import { PublicEventSheet } from '../../components/shared/EventDetailContent';
import { GalleryBrowser } from '../../components/shared/GalleryBrowser';
import { AnnualCalendarGrid } from '../../components/shared/AnnualCalendarGrid';
import { SundayMonthlyPollCard } from '../../components/shared/SundayMonthlyPollCard';

interface StudentAppProps {
  onCheckout: (payload: CheckoutPayload) => void;
  onOpenAccess: () => void;
  initialEventId?: string | null;
}

const INTOLERANCE_OPTIONS = ['Gluten', 'Lactosa', 'Frutos secos', 'Vegetariana', 'Vegana'];
const ABSENCE_POLICY_TEXT =
  'Al avisar tu ausencia ayudas a Laura a organizar la sala. Por normativa de Shaleta, las clases no asistidas no se devuelven ni se recuperan.';

export const StudentApp: React.FC<StudentAppProps> = ({
  onCheckout,
  onOpenAccess,
  initialEventId = null,
}) => {
  const { t, lang, setLang, pick } = useI18n();
  const {
    state,
    activeStudent,
    authUser,
    lastWeekPreview,
    bookRegularSession,
    notifySessionAbsence,
    requestPlanChange,
    requestUpgradeToShaleta,
    toggleSundayInterest,
    updateStudentHealth,
    updateStudentAvatar,
    updateStudentProfile,
    notifySundayAbsenceNoRefund,
    requestSundayTransfer,
    updateParticipantIntolerances,
    markAllNotificationsRead,
    toast,
  } = useAppState();

  const isShaletaMember =
    activeStudent.plan === 'PLAN_1_DAY' || activeStudent.plan === 'PLAN_2_DAYS';

  const [activeTab, setActiveTab] = useState<'home' | 'classes' | 'experiences' | 'gallery' | 'profile'>('home');
  const [classesSegment, setClassesSegment] = useState<'shaleta' | 'sundays'>('shaleta');
  const [classesView, setClassesView] = useState<'list' | 'calendar'>('list');
  const [calendarYear, setCalendarYear] = useState<number>(
    () => state.settings.calendarYear || new Date().getFullYear()
  );
  const [materialZoomOpen, setMaterialZoomOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifFilter, setNotifFilter] = useState<'ALL' | 'CLASSES' | 'PAYMENTS' | 'EVENTS'>('ALL');
  const [normOpen, setNormOpen] = useState(false);
  const [absenceTarget, setAbsenceTarget] = useState<RegularSession | null>(null);
  const [sundayAbsenceTarget, setSundayAbsenceTarget] = useState<{
    eventId: string;
    participantId: string;
    title: string;
  } | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<StudioEvent | null>(null);
  const [dossierEvent, setDossierEvent] = useState<StudioEvent | null>(null);
  const [transferTarget, setTransferTarget] = useState<{ eventId: string; participantId: string; title: string } | null>(null);
  const [friendName, setFriendName] = useState('');
  const [friendPhone, setFriendPhone] = useState('');
  const [friendDiet, setFriendDiet] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const avatarInputRef = useRef<HTMLInputElement>(null);
  const handledEventRef = useRef<string | null>(null);

  // Upgrade to Shaleta sheet state (for Events-only students)
  const [upgradeSheetOpen, setUpgradeSheetOpen] = useState(false);
  const [upgradeChoice, setUpgradeChoice] = useState<'TUE' | 'THU' | 'BOTH'>('BOTH');
  const [upgradeMethod, setUpgradeMethod] = useState<PaymentMethod>('BIZUM_P2P');

  // Password change sheet state
  const [pwdSheetOpen, setPwdSheetOpen] = useState(false);
  const [currPwd, setCurrPwd] = useState('');
  const [newPwd, setNewPwd] = useState('');
  const [confirmPwd, setConfirmPwd] = useState('');
  const [pwdSaving, setPwdSaving] = useState(false);

  // Profile change sheet state
  const [planSheetOpen, setPlanSheetOpen] = useState(false);
  const [changeKind, setChangeKind] = useState<'DOWNGRADE_2_TO_1' | 'UPGRADE_1_TO_2' | 'CANCEL'>(
    activeStudent.plan === 'PLAN_1_DAY' ? 'UPGRADE_1_TO_2' : 'DOWNGRADE_2_TO_1'
  );
  const [keptDay, setKeptDay] = useState<Weekday>('TUE');
  const [changeReason, setChangeReason] = useState('');

  // Health & personal profile drafts
  const [injuriesDraft, setInjuriesDraft] = useState(activeStudent.injuries);
  const [medDraft, setMedDraft] = useState(activeStudent.medicalNotes);
  const [phoneDraft, setPhoneDraft] = useState(activeStudent.phoneE164);
  const [profileDietDraft, setProfileDietDraft] = useState<string[]>(activeStudent.dietaryIntolerances);

  // Dossier intolerance editor
  const [dietDraft, setDietDraft] = useState<string[]>([]);
  const [dietNoteDraft, setDietNoteDraft] = useState('');

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab, classesSegment]);

  // Auto-open PublicEventSheet for Instagram deep links (/?event=<id>)
  useEffect(() => {
    if (!initialEventId || handledEventRef.current === initialEventId) return;
    const match = state.events.find(
      (e) =>
        e.id === initialEventId &&
        e.status !== 'CANCELLED' &&
        (e.isPublic || e.participants.some((p) => p.userId === activeStudent.id))
    );
    if (match) {
      handledEventRef.current = initialEventId;
      setSelectedEvent(match);
    }
  }, [initialEventId, state.events, activeStudent.id]);

  useEffect(() => {
    setInjuriesDraft(activeStudent.injuries);
    setMedDraft(activeStudent.medicalNotes);
    setPhoneDraft(activeStudent.phoneE164);
    setProfileDietDraft(activeStudent.dietaryIntolerances);
    setChangeKind(activeStudent.plan === 'PLAN_1_DAY' ? 'UPGRADE_1_TO_2' : 'DOWNGRADE_2_TO_1');
  }, [
    activeStudent.id,
    activeStudent.injuries,
    activeStudent.medicalNotes,
    activeStudent.phoneE164,
    activeStudent.dietaryIntolerances,
    activeStudent.plan,
  ]);

  const currentMonth = useMemo(() => {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
  }, []);

  const showLastWeekReminder =
    isShaletaMember &&
    (isLastWeekOfMonth() || lastWeekPreview) &&
    activeStudent.monthlyPaymentStatus !== 'PAID';

  const myNotifs = state.notifications.filter(
    (n) =>
      n.recipientScope === 'ALL_STUDENTS' ||
      (n.recipientScope === 'STUDENT' && n.recipientId === activeStudent.id)
  );
  const unreadCount = myNotifs.filter((n) => !n.read).length;

  const monthQuota = useMemo(
    () =>
      getStudentMonthCalendarQuota(
        activeStudent,
        state.sessions,
        state.settings.closures,
        currentMonth
      ),
    [activeStudent, state.sessions, state.settings.closures, currentMonth]
  );

  const visibleSessions = useMemo(
    () => filterVisibleRegularSessions(state.sessions),
    [state.sessions]
  );

  const nextBookedSession = useMemo(
    () =>
      isShaletaMember
        ? visibleSessions.upcoming.find((s) =>
            s.bookings.some(
              (b) =>
                b.studentId === activeStudent.id &&
                (b.status === 'CONFIRMED' || b.status === 'PENDING_VERIFICATION')
            )
          ) ?? null
        : null,
    [isShaletaMember, visibleSessions.upcoming, activeStudent.id]
  );

  const sundayEvents = useMemo(
    () =>
      state.events
        .filter((e) => (e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS') && e.status !== 'CANCELLED')
        .sort((a, b) => a.startDate.localeCompare(b.startDate)),
    [state.events]
  );
  const pollMonthKey = useMemo(() => {
    const upcoming = getUpcomingPollMonthKey();
    if (sundayEvents.some((e) => e.startDate.startsWith(upcoming))) return upcoming;
    return sundayEvents[0]?.startDate.slice(0, 7) ?? upcoming;
  }, [sundayEvents]);
  const pollMonthEvents = useMemo(
    () => sundayEvents.filter((e) => e.startDate.startsWith(pollMonthKey)),
    [sundayEvents, pollMonthKey]
  );
  const myPollVotesCount = useMemo(
    () =>
      pollMonthEvents.filter((e) =>
        e.participants.some(
          (p) =>
            p.userId === activeStudent.id &&
            p.rosterStatus !== 'CANCELLED' &&
            p.rosterStatus !== 'TRANSFERRED_OUT'
        )
      ).length,
    [pollMonthEvents, activeStudent.id]
  );
  const retreatAndWorkshopEvents = state.events.filter(
    (e) => e.kind === 'RETREAT' || e.kind === 'ARTE_Y_ASANA'
  );

  const myEnrolledEvents = useMemo(
    () =>
      state.events.filter((e) =>
        e.participants.some((p) => p.userId === activeStudent.id && p.rosterStatus !== 'CANCELLED')
      ),
    [state.events, activeStudent.id]
  );

  const pendingEventBalances = useMemo(
    () =>
      myEnrolledEvents
        .map((evt) => {
          const me = evt.participants.find((p) => p.userId === activeStudent.id);
          const bill = me ? evt.participantBilling[me.id] : undefined;
          return bill && bill.balanceDueCents > 0 ? { evt, bill } : null;
        })
        .filter((x): x is { evt: StudioEvent; bill: StudioEvent['participantBilling'][string] } => Boolean(x)),
    [myEnrolledEvents, activeStudent.id]
  );

  const myReceipts = useMemo(
    () =>
      state.paymentSubmissions.filter(
        (p) => p.userId === activeStudent.id || p.studentName === activeStudent.fullName
      ),
    [state.paymentSubmissions, activeStudent.id, activeStudent.fullName]
  );

  const effPreview = calculateEffectiveMonth(new Date());

  const tabs = [
    { id: 'home', label: t.nav.student.home, icon: Home, badge: unreadCount },
    { id: 'classes', label: t.nav.student.classes, icon: CalendarDays },
    { id: 'experiences', label: t.nav.student.experiences, icon: Compass },
    { id: 'gallery', label: t.nav.student.gallery, icon: Images },
    { id: 'profile', label: t.nav.student.profile, icon: User },
  ];

  const openDossier = (evt: StudioEvent) => {
    const me = evt.participants.find((p) => p.userId === activeStudent.id);
    setDietDraft(me?.dietaryIntolerances ?? activeStudent.dietaryIntolerances);
    setDietNoteDraft(me?.dietaryNotes ?? '');
    setDossierEvent(evt);
  };

  const handleSwitchProfile = async () => {
    if (authUser) await signOutUser();
    onOpenAccess();
  };

  const handleAvatarFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        const minSide = Math.min(img.width, img.height);
        const sx = (img.width - minSide) / 2;
        const sy = (img.height - minSide) / 2;
        ctx.drawImage(img, sx, sy, minSide, minSide, 0, 0, size, size);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        updateStudentAvatar(activeStudent.id, dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPwd.length < 6) {
      toast('La nueva contraseña debe tener al menos 6 caracteres.', 'warning');
      return;
    }
    if (newPwd !== confirmPwd) {
      toast('Las contraseñas nuevas no coinciden.', 'warning');
      return;
    }
    setPwdSaving(true);
    try {
      const res = await changeUserPassword(currPwd, newPwd);
      toast(res.message, res.ok ? 'success' : 'alert');
      if (res.ok) {
        setCurrPwd('');
        setNewPwd('');
        setConfirmPwd('');
        setPwdSheetOpen(false);
      }
    } finally {
      setPwdSaving(false);
    }
  };

  const initials = activeStudent.fullName
    .split(' ')
    .map((p) => p[0])
    .filter(Boolean)
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      <header className="shrink-0 ios-glass border-b border-sand/60 px-4 pt-3 pb-2.5 flex items-center justify-between gap-2 safe-top z-20">
        <button
          type="button"
          onClick={() => setActiveTab('profile')}
          className="flex items-center gap-2.5 text-left min-w-0"
        >
          {activeStudent.avatarUrl ? (
            <img
              src={activeStudent.avatarUrl}
              alt={activeStudent.fullName}
              className="w-9 h-9 rounded-full object-cover border border-sand shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[12px] font-semibold flex items-center justify-center shrink-0">
              {initials}
            </div>
          )}
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-[0.16em] text-ink-stone">Mi Espacio</p>
            <p className="font-serif text-[21px] leading-tight text-ink-obsidian truncate">
              Hola, {activeStudent.fullName.split(' ')[0]}
            </p>
          </div>
        </button>
        <div className="flex items-center gap-1.5">
          <AudioPillButton />
          <button
            type="button"
            onClick={() => {
              setNotifOpen(true);
              markAllNotificationsRead();
            }}
            aria-label="Notificaciones"
            className="relative w-9 h-9 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth active:scale-95"
          >
            <Bell className="w-4 h-4" strokeWidth={1.6} />
            {unreadCount > 0 && (
              <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-terracotta" />
            )}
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
            className="space-y-4"
          >
            {activeTab === 'home' && (
              <>
                {/* Warm upgrade banner for Events-only students */}
                {!isShaletaMember && (
                  <div className="p-4 rounded-3xl bg-terracotta-soft/85 border border-terracotta/35 shadow-card space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <Sparkles className="w-5 h-5 text-terracotta-dark shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <p className="font-serif text-[21px] leading-tight text-ink-obsidian">
                          ¿Quieres venir a las clases de Martes y Jueves?
                        </p>
                        {activeStudent.requestedPlan ? (
                          <p className="text-[12px] text-terracotta-dark font-semibold mt-1">
                            Solicitud pendiente de validación por Laura (
                            {activeStudent.requestedPlan === 'PLAN_2_DAYS'
                              ? '2 días/sem · Martes y Jueves'
                              : `1 día/sem · ${activeStudent.requestedDays?.[0] === 'THU' ? 'Jueves' : 'Martes'}`}
                            ).
                          </p>
                        ) : (
                          <p className="text-[12px] text-ink-earth mt-1 leading-snug">
                            Únete a los grupos regulares en Espai Shaleta (20:00–21:00 h) y reserva tu esterilla cada semana.
                          </p>
                        )}
                      </div>
                    </div>
                    {!activeStudent.requestedPlan && (
                      <button
                        type="button"
                        onClick={() => setUpgradeSheetOpen(true)}
                        className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold shadow-warm active:scale-[0.98]"
                      >
                        Pasar a Alumna Shaleta
                      </button>
                    )}
                  </div>
                )}

                {/* Tu próxima práctica hero card */}
                {nextBookedSession && (() => {
                  const dLeft = daysUntilDate(nextBookedSession.dateKey);
                  const countdownLabel =
                    dLeft <= 0 ? 'Hoy' : dLeft === 1 ? 'Mañana' : `En ${dLeft} días`;
                  return (
                    <div className="p-4 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[10px] font-semibold uppercase tracking-wider">
                            Tu próxima práctica · {countdownLabel}
                          </span>
                          <h2 className="font-serif text-[23px] leading-tight text-ink-obsidian mt-1.5">
                            {nextBookedSession.dayOfWeek === 'TUE' ? t.common.tuesday : t.common.thursday} · {nextBookedSession.startTime}–{nextBookedSession.endTime}
                          </h2>
                          <p className="text-[11px] text-ink-stone tabular-nums mt-0.5">
                            {nextBookedSession.dateKey} · {state.settings.studioLocation.exactName}
                          </p>
                          {nextBookedSession.extraMaterial && nextBookedSession.extraMaterial.length > 0 && (
                            <div className="mt-2 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[11px] font-semibold">
                              <Package className="w-3.5 h-3.5 shrink-0" />
                              <span>Material extra: {nextBookedSession.extraMaterial.join(', ')}</span>
                            </div>
                          )}
                        </div>
                      </div>
                      <div className="flex gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            downloadIcsEvent({
                              id: `shaleta-${nextBookedSession.id}`,
                              title: `Yoga Shaleta · ${nextBookedSession.dayOfWeek === 'TUE' ? 'Martes' : 'Jueves'}`,
                              description: nextBookedSession.notes,
                              location: state.settings.studioLocation.address,
                              dateKey: nextBookedSession.dateKey,
                              startTime: nextBookedSession.startTime,
                              endTime: nextBookedSession.endTime,
                            });
                            toast('Añadido al calendario (.ics).', 'success');
                          }}
                          className="flex-1 py-2 rounded-full bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 active:scale-95"
                        >
                          <CalendarPlus className="w-3.5 h-3.5 text-terracotta" />
                          <span>Al calendario</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setAbsenceTarget(nextBookedSession)}
                          className="px-3.5 py-2 rounded-full border border-clay/30 bg-clay-soft/60 text-[11px] font-semibold text-clay active:scale-95"
                        >
                          Avisar ausencia
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Automatic last-week-of-month payment reminder */}
                {showLastWeekReminder && (
                  <div className="p-4 rounded-2xl bg-ochre-soft border border-ochre/35 space-y-2.5">
                    <div className="flex items-start gap-2.5">
                      <AlertCircle className="w-4 h-4 text-ochre-deep shrink-0 mt-0.5" />
                      <div>
                        <p className="text-[12px] font-semibold text-ochre-deep">
                          {t.shaleta.lastWeekReminder}
                        </p>
                        <p className="text-[11px] text-ink-earth mt-0.5 leading-snug">
                          {t.shaleta.lastWeekBody}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(state.settings.bizumPhone).catch(() => {});
                          toast(`Bizum copiado: ${state.settings.bizumPhone}`, 'success');
                        }}
                        className="flex-1 py-2 rounded-full bg-linen-ivory border border-ochre/35 text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1 active:scale-95"
                      >
                        <Copy className="w-3 h-3 text-ochre-deep" />
                        <span>Copiar Bizum</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const firstName = activeStudent.fullName.split(' ')[0].toUpperCase();
                          const concept = `SHALETA-${activeStudent.monthlyPaymentMonth}-${firstName}`;
                          navigator.clipboard?.writeText(concept).catch(() => {});
                          toast(`Concepto copiado: ${concept}`, 'success');
                        }}
                        className="flex-1 py-2 rounded-full bg-linen-ivory border border-ochre/35 text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1 active:scale-95"
                      >
                        <Copy className="w-3 h-3 text-ochre-deep" />
                        <span>Copiar concepto</span>
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        onCheckout({
                          title: `Cuota mensual Shaleta (${activeStudent.plan === 'PLAN_2_DAYS' ? '2 días' : '1 día'})`,
                          targetType: 'SHALETA_MONTHLY',
                          targetId: activeStudent.id,
                          amountCents: activeStudent.monthlyPriceCents,
                        })
                      }
                      className="w-full py-2.5 rounded-full bg-ochre text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                    >
                      Pagar cuota siguiente ({formatEur(activeStudent.monthlyPriceCents)})
                    </button>
                  </div>
                )}

                {/* Pending Retreat / Workshop balance banner */}
                {pendingEventBalances.length > 0 && (
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-ochre/35 flex items-center justify-between gap-2.5 shadow-card">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-ochre-deep">
                        Saldo pendiente · {pendingEventBalances[0].evt.title}
                      </p>
                      <p className="text-[12px] font-semibold text-ink-obsidian tabular-nums mt-0.5">
                        Resto por abonar: {formatEur(pendingEventBalances[0].bill.balanceDueCents)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const { evt, bill } = pendingEventBalances[0];
                        onCheckout({
                          title: `Resto pendiente · ${evt.title}`,
                          targetType:
                            evt.kind === 'RETREAT' ? 'RETREAT_BALANCE' : 'ARTE_Y_ASANA_BALANCE',
                          targetId: evt.id,
                          amountCents: bill.balanceDueCents,
                          totalAgreedCents: bill.agreedPriceCents + bill.roomSupplementCents,
                          isBalancePayment: true,
                        });
                      }}
                      className="px-3.5 py-2 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold shrink-0 active:scale-95"
                    >
                      Pagar resto
                    </button>
                  </div>
                )}

                {/* Mi Tarifa Card (Shaleta members) */}
                {isShaletaMember ? (
                  <div className="p-4 rounded-3xl bg-linen-logo border border-sand shadow-card space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                          Tu tarifa activa
                        </span>
                        <h2 className="font-serif text-[25px] leading-tight text-ink-obsidian">
                          {activeStudent.plan === 'PLAN_2_DAYS'
                            ? t.shaleta.plan2
                            : t.shaleta.plan1}
                        </h2>
                        <p className="text-[12px] text-ink-earth mt-0.5">
                          {activeStudent.assignedDays
                            .map((d) => (d === 'TUE' ? t.common.tuesday : t.common.thursday))
                            .join(' y ')}{' '}
                          · 20:00–21:00 h
                        </p>
                      </div>
                      <span className="px-3 py-1 rounded-full bg-linen-ivory border border-sand text-[12px] font-semibold tabular-nums">
                        {formatEur(activeStudent.monthlyPriceCents)}
                      </span>
                    </div>

                    {/* Real calendar session quota */}
                    <div className="pt-2 border-t border-sand/80 space-y-2">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-ink-earth font-medium">
                          Sesiones en {getMonthLabel(currentMonth, lang)}
                        </span>
                        <span className="font-semibold tabular-nums text-ink-obsidian">
                          {monthQuota.usedCount} / {monthQuota.effectiveAvailable}
                        </span>
                      </div>
                      <div className="flex gap-1.5">
                        {Array.from({ length: Math.max(4, monthQuota.effectiveAvailable) }).map((_, i) => (
                          <span
                            key={i}
                            className={`h-2 flex-1 rounded-full ${
                              i < monthQuota.usedCount ? 'bg-terracotta' : 'bg-linen-ivory border border-sand'
                            }`}
                          />
                        ))}
                      </div>
                      <p className="text-[10.5px] text-ink-earth tabular-nums">
                        {monthQuota.availableInCalendar} clases en calendario este mes ·{' '}
                        <strong>{monthQuota.remaining} disponibles</strong> en tu tarifa.
                      </p>
                      <p className="text-[10px] text-ink-stone">
                        Por normativa de Shaleta, las clases no asistidas no se devuelven ni se recuperan.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="p-4 rounded-3xl bg-linen-logo border border-sand shadow-card space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                      Tu perfil
                    </span>
                    <h2 className="font-serif text-[24px] leading-tight text-ink-obsidian">
                      Alumna de Eventos
                    </h2>
                    <p className="text-[12px] text-ink-earth">
                      Participa en Retiros, Domingos de yoga y talleres de Arte y Asana.
                    </p>
                  </div>
                )}

                {/* Monthly Sunday Poll Summary Card */}
                {pollMonthEvents.length > 0 && (
                  <div className="p-4 rounded-3xl bg-gradient-to-br from-terracotta-soft/80 via-linen-ivory to-ochre-soft/55 border border-terracotta/30 shadow-card space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-terracotta-dark">
                          Encuesta mensual · Domingos
                        </span>
                        <h2 className="font-serif text-[21px] leading-tight text-ink-obsidian mt-0.5">
                          Encuesta de Domingos · {formatMonthYearLabel(pollMonthKey, lang)}
                        </h2>
                        <p className="text-[11.5px] text-ink-earth mt-0.5">
                          {pollMonthEvents.length} domingos del mes ·{' '}
                          {myPollVotesCount > 0
                            ? `${myPollVotesCount} ${myPollVotesCount === 1 ? 'marcado por ti' : 'marcados por ti'}`
                            : 'Vota cuáles te van bien (mín. 7)'}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setClassesSegment('sundays');
                        setActiveTab('classes');
                      }}
                      className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold shadow-warm active:scale-[0.98]"
                    >
                      Votar en la encuesta de domingos
                    </button>
                  </div>
                )}

                {/* Mis Experiencias Inscritas */}
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-serif text-[22px] text-ink-obsidian">Mis inscripciones</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('experiences')}
                      className="text-[11px] font-semibold text-terracotta-dark"
                    >
                      Ver todas
                    </button>
                  </div>
                  {myEnrolledEvents.map((evt) => {
                    const me = evt.participants.find((p) => p.userId === activeStudent.id);
                    const bill = me ? evt.participantBilling[me.id] : undefined;
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => {
                          if (evt.kind === 'RETREAT' || evt.kind === 'ARTE_Y_ASANA') {
                            openDossier(evt);
                          } else {
                            setClassesSegment('sundays');
                            setActiveTab('classes');
                          }
                        }}
                        className="w-full text-left flex gap-3 p-3 rounded-2xl bg-linen-ivory border border-sand shadow-card active:scale-[0.98]"
                      >
                        <img
                          src={evt.coverImageUrl}
                          alt={evt.title}
                          className="w-16 h-16 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] font-semibold uppercase tracking-wider text-eucalyptus-deep">
                            {t.services[evt.kind]}
                          </span>
                          <h3 className="text-[13px] font-semibold text-ink-obsidian truncate">{evt.title}</h3>
                          <p className="text-[11px] text-ink-stone mt-0.5 tabular-nums">
                            {evt.startDate} ·{' '}
                            {bill && bill.balanceDueCents > 0
                              ? `Resto pte: ${formatEur(bill.balanceDueCents)}`
                              : 'Confirmada'}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </section>
              </>
            )}

            {activeTab === 'classes' && (() => {
              const renderSundayCards = () => (
                <div className="space-y-4">
                  <SundayMonthlyPollCard
                    onCheckout={onCheckout}
                    onSelectEvent={setSelectedEvent}
                  />
                  <div className="pt-1 space-y-3">
                    <h3 className="font-serif text-[20px] text-ink-obsidian px-1">
                      Detalle y ubicación de cada domingo
                    </h3>
                  {sundayEvents.map((evt) => {
                    const me = evt.participants.find(
                      (p) =>
                        p.userId === activeStudent.id &&
                        p.rosterStatus !== 'CANCELLED' &&
                        p.rosterStatus !== 'TRANSFERRED_OUT'
                    );
                    const paidCount = evt.participants.filter(
                      (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'PENDING_VERIFICATION'
                    ).length;
                    const interestedCount = evt.participants.filter(
                      (p) => p.rosterStatus === 'INTERESTED'
                    ).length;
                    const pollTotal = paidCount + interestedCount;
                    const minQ = evt.minParticipants || 7;
                    const quorumReached = pollTotal >= minQ || evt.status === 'QUORUM_MET';
                    const quorumPct = Math.min(100, Math.round((pollTotal / minQ) * 100));
                    const paidPct = Math.min(100, Math.round((paidCount / minQ) * 100));
                    const showExactLoc =
                      evt.locationVisibility === 'PUBLIC' ||
                      (Boolean(me) && me?.rosterStatus !== 'INTERESTED');
                    const isFull =
                      evt.maxParticipants !== null && evt.occupiedCount >= evt.maxParticipants;

                    const openSundayCheckout = () =>
                      onCheckout({
                        title: evt.title,
                        targetType:
                          evt.kind === 'SUNDAY_GALLECS' ? 'SUNDAY_GALLECS' : 'SUNDAY_INDOOR',
                        targetId: evt.id,
                        amountCents: evt.priceCents,
                        totalAgreedCents: evt.priceCents,
                        requireNoCancelConsent: true,
                        defaultStudentName: activeStudent.fullName,
                        defaultStudentPhone: activeStudent.phoneE164,
                        defaultStudentEmail: activeStudent.email,
                      });

                    return (
                      <div key={evt.id} className="bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card">
                        <div className="relative aspect-[16/9]">
                          <img src={evt.coverImageUrl} alt={evt.title} className="w-full h-full object-cover" />
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-clay text-linen-ivory text-[10px] font-semibold">
                            {t.common.noCancellation}
                          </span>
                          <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-ink-obsidian/80 text-linen-ivory text-[11px] font-semibold tabular-nums">
                            {formatEur(evt.priceCents)}
                          </span>
                        </div>
                        <div className="p-4 space-y-2.5">
                          <h3 className="font-serif text-[21px] leading-snug text-ink-obsidian">{evt.title}</h3>
                          <p className="text-[11px] font-semibold text-terracotta tabular-nums">
                            {formatHumanDateRange(evt.startDate, evt.endDate, lang)} · {evt.startTime}–{evt.endTime}
                          </p>
                          <p className="text-[12px] text-ink-earth flex items-center gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0" />
                            <span>{showExactLoc ? evt.location.exactName : evt.location.publicArea}</span>
                          </p>

                          {/* Poll Quorum Bar */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[11px] text-ink-stone tabular-nums gap-2">
                              <span>
                                <strong>{paidCount}</strong> pagadas · <strong>{interestedCount}</strong> en encuesta / mín. {minQ}
                                {evt.maxParticipants ? ` · máx. ${evt.maxParticipants}` : ''}
                              </span>
                              <span className={quorumReached ? 'text-eucalyptus-deep font-semibold' : ''}>
                                {quorumReached ? '¡Mínimo!' : `${quorumPct}%`}
                              </span>
                            </div>
                            <div className="relative h-2 rounded-full bg-travertine overflow-hidden">
                              <div
                                className="absolute inset-y-0 left-0 rounded-full bg-ochre/70 transition-all"
                                style={{ width: `${quorumPct}%` }}
                              />
                              <div
                                className="absolute inset-y-0 left-0 rounded-full bg-eucalyptus transition-all"
                                style={{ width: `${paidPct}%` }}
                              />
                            </div>
                          </div>

                          {me?.refundPending && (
                            <div className="p-2.5 rounded-xl bg-clay-soft/85 border border-clay/30 text-[11.5px] font-semibold text-clay">
                              Devolución pendiente por no alcanzar el mínimo de 7 personas.
                            </div>
                          )}

                          {me && me.rosterStatus !== 'INTERESTED' ? (
                            <div className="space-y-2 pt-1">
                              <div className="flex items-center justify-between text-[12px]">
                                <span className="font-semibold text-eucalyptus-deep">
                                  {me.rosterStatus === 'ABSENCE_NO_REFUND'
                                    ? 'Ausencia comunicada (sin reembolso)'
                                    : me.rosterStatus === 'PENDING_VERIFICATION'
                                      ? 'Pago pendiente de verificar'
                                      : 'Plaza confirmada'}
                                </span>
                                <a
                                  href={evt.location.googleMapsUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-ink-earth underline text-[11px]"
                                >
                                  Ver mapa
                                </a>
                              </div>
                              {me.rosterStatus === 'CONFIRMED' && (
                                <div className="flex gap-2">
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setSundayAbsenceTarget({
                                        eventId: evt.id,
                                        participantId: me.id,
                                        title: evt.title,
                                      })
                                    }
                                    className="flex-1 py-2 rounded-full border border-sand bg-travertine text-[11px] font-medium text-ink-earth"
                                  >
                                    Avisar ausencia
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setTransferTarget({ eventId: evt.id, participantId: me.id, title: evt.title })
                                    }
                                    className="flex-1 py-2 rounded-full border border-terracotta/40 bg-terracotta-soft text-[11px] font-semibold text-terracotta-dark"
                                  >
                                    Ceder a amiga
                                  </button>
                                </div>
                              )}
                            </div>
                          ) : me?.rosterStatus === 'INTERESTED' && quorumReached ? (
                            <div className="space-y-2 pt-1">
                              <div className="p-2.5 rounded-xl bg-terracotta-soft border border-terracotta/35 text-[11.5px] font-semibold text-terracotta-dark text-center">
                                ¡Mínimo de {minQ} alcanzado! Pago obligatorio para confirmar tu plaza.
                              </div>
                              <button
                                type="button"
                                onClick={openSundayCheckout}
                                className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold shadow-warm active:scale-[0.98]"
                              >
                                ¡Ya somos {minQ}! Pagar ahora ({formatEur(evt.priceCents)})
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSundayInterest(evt.id)}
                                className="w-full py-1 text-[11px] text-ink-stone underline"
                              >
                                Quitar mi interés
                              </button>
                            </div>
                          ) : me?.rosterStatus === 'INTERESTED' ? (
                            <div className="space-y-2 pt-1">
                              <div className="p-2.5 rounded-xl bg-ochre-soft/80 border border-ochre/30 text-[11.5px] text-ochre-deep text-center font-medium">
                                Apuntada en la encuesta · Te avisaremos al llegar a {minQ}.
                              </div>
                              <button
                                type="button"
                                disabled={isFull}
                                onClick={openSundayCheckout}
                                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold disabled:opacity-45 active:scale-[0.98]"
                              >
                                Reservar y pagar ya ({formatEur(evt.priceCents)})
                              </button>
                              <button
                                type="button"
                                onClick={() => toggleSundayInterest(evt.id)}
                                className="w-full py-1 text-[11px] text-ink-stone underline"
                              >
                                Quitar mi interés
                              </button>
                            </div>
                          ) : !quorumReached ? (
                            <div className="space-y-2 pt-1">
                              <button
                                type="button"
                                onClick={() => toggleSundayInterest(evt.id)}
                                className="w-full py-2.5 rounded-full bg-ochre-soft border border-ochre/45 text-ochre-deep text-[12.5px] font-semibold active:scale-[0.98]"
                              >
                                Me interesa (encuesta · pagar al llegar a {minQ})
                              </button>
                              <button
                                type="button"
                                disabled={isFull}
                                onClick={openSundayCheckout}
                                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold disabled:opacity-45 active:scale-[0.98]"
                              >
                                Reservar y pagar ya ({formatEur(evt.priceCents)})
                              </button>
                              <p className="text-[10.5px] text-center text-ink-stone">
                                Si no se llega al mínimo de {minQ} personas, te devolvemos el importe.
                              </p>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={isFull}
                              onClick={openSundayCheckout}
                              className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold disabled:opacity-45 active:scale-[0.98]"
                            >
                              {isFull ? 'Plazas completas' : `Ver ubicación y reservar (${formatEur(evt.priceCents)})`}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                  </div>
                </div>
              );

              if (!isShaletaMember) {
                return (
                  <>
                    <div className="flex items-center justify-between gap-2">
                      <h1 className="font-serif text-[28px] text-ink-obsidian">Domingos y Calendario</h1>
                      <button
                        type="button"
                        onClick={() => setNormOpen(true)}
                        className="px-3 py-1.5 rounded-full bg-linen-ivory border border-sand text-[11px] font-semibold text-ink-earth"
                      >
                        Normativa
                      </button>
                    </div>

                    {/* Warm upgrade banner on Clases */}
                    <div className="p-4 rounded-3xl bg-terracotta-soft/85 border border-terracotta/35 shadow-card space-y-2.5">
                      <div className="flex items-start gap-2.5">
                        <Sparkles className="w-5 h-5 text-terracotta-dark shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="font-serif text-[20px] leading-tight text-ink-obsidian">
                            ¿Quieres venir a las clases de Martes y Jueves?
                          </p>
                          {activeStudent.requestedPlan ? (
                            <p className="text-[12px] text-terracotta-dark font-semibold mt-1">
                              Solicitud pendiente de validación por Laura.
                            </p>
                          ) : (
                            <p className="text-[11.5px] text-ink-earth mt-1">
                              Activa tu tarifa mensual Shaleta y reserva tus esterillas de Martes o Jueves.
                            </p>
                          )}
                        </div>
                      </div>
                      {!activeStudent.requestedPlan && (
                        <button
                          type="button"
                          onClick={() => setUpgradeSheetOpen(true)}
                          className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold shadow-warm active:scale-[0.98]"
                        >
                          Pasar a Alumna Shaleta
                        </button>
                      )}
                    </div>

                    <section className="space-y-2.5">
                      <h2 className="font-serif text-[22px] text-ink-obsidian">
                        Domingos (encuesta mensual y reservas)
                      </h2>
                      {renderSundayCards()}
                    </section>

                    <section className="space-y-2.5 pt-2">
                      <AnnualCalendarGrid
                        year={calendarYear}
                        onYearChange={setCalendarYear}
                        closures={state.settings.closures}
                        sessions={state.sessions}
                        events={state.events.filter((e) => e.isPublic && e.status !== 'CANCELLED')}
                        editable={false}
                        lang={lang}
                        onSelectEvent={(eventId) => {
                          const found = state.events.find((e) => e.id === eventId);
                          if (found) setSelectedEvent(found);
                        }}
                      />
                    </section>
                  </>
                );
              }

              return (
                <>
                  <div className="flex items-center justify-between gap-2">
                    <h1 className="font-serif text-[28px] text-ink-obsidian">Clases</h1>
                    <div className="flex items-center gap-1.5">
                      <div className="inline-flex p-0.5 rounded-full bg-travertine border border-sand">
                        {([
                          ['list', 'Lista'],
                          ['calendar', 'Mes'],
                        ] as const).map(([v, label]) => (
                          <button
                            key={v}
                            type="button"
                            onClick={() => setClassesView(v)}
                            className={`px-2.5 py-1 rounded-full text-[11px] font-semibold transition-all ${
                              classesView === v ? 'bg-ink-obsidian text-linen-ivory' : 'text-ink-stone'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={() => setNormOpen(true)}
                        className="px-3 py-1.5 rounded-full bg-linen-ivory border border-sand text-[11px] font-semibold text-ink-earth"
                      >
                        Normativa
                      </button>
                    </div>
                  </div>

                  {classesView === 'calendar' && (
                    <AnnualCalendarGrid
                      year={calendarYear}
                      onYearChange={setCalendarYear}
                      closures={state.settings.closures}
                      sessions={state.sessions}
                      events={state.events.filter((e) => e.isPublic && e.status !== 'CANCELLED')}
                      editable={false}
                      lang={lang}
                      onSelectEvent={(eventId) => {
                        const found = state.events.find((e) => e.id === eventId);
                        if (found) setSelectedEvent(found);
                      }}
                    />
                  )}

                  {/* Segmented control: Shaleta | Domingos */}
                  <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
                    <button
                      type="button"
                      onClick={() => setClassesSegment('shaleta')}
                      className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                        classesSegment === 'shaleta' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
                      }`}
                    >
                      Shaleta (M/J)
                    </button>
                    <button
                      type="button"
                      onClick={() => setClassesSegment('sundays')}
                      className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                        classesSegment === 'sundays' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
                      }`}
                    >
                      Domingos
                    </button>
                  </div>

                  {classesSegment === 'shaleta' ? (
                    <div className="space-y-3">
                      <div className="p-3 rounded-2xl bg-travertine/70 border border-sand text-[11px] text-ink-earth leading-snug">
                        {ABSENCE_POLICY_TEXT}
                      </div>

                      {/* Material Necesario Card */}
                      <div className="p-3.5 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider font-semibold text-terracotta-dark">
                              Curso 2026–2027
                            </p>
                            <h3 className="font-serif text-[20px] leading-tight text-ink-obsidian">
                              Material Necesario
                            </h3>
                          </div>
                          <a
                            href={state.settings.materialPdfUrl}
                            download="Material-Shaleta-2026-2027.pdf"
                            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold active:scale-95"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Descargar PDF de material</span>
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() => setMaterialZoomOpen(true)}
                          className="w-full rounded-2xl overflow-hidden border border-sand bg-linen-canvas active:scale-[0.99] transition-transform"
                          aria-label="Ampliar imagen de material necesario"
                        >
                          <img
                            src={state.settings.materialImageUrl}
                            alt="Material necesario Shaleta 2026-2027"
                            className="w-full max-h-48 object-cover object-top"
                          />
                        </button>
                        <p className="text-[10.5px] text-ink-stone text-center">
                          Toca la imagen para ampliarla o descarga el PDF.
                        </p>
                      </div>

                      {visibleSessions.upcoming
                        .filter((sess) => sess.status === 'SCHEDULED')
                        .map((sess) => {
                          const myBooking = sess.bookings.find(
                            (b) =>
                              b.studentId === activeStudent.id &&
                              (b.status === 'CONFIRMED' || b.status === 'PENDING_VERIFICATION' || b.status === 'ATTENDED')
                          );
                          const elig = checkRegularBookingEligibility(
                            activeStudent,
                            sess,
                            state.settings.pricing.dropInCents
                          );
                          const freeSpots = Math.max(0, sess.capacity - sess.occupiedCount);
                          return (
                            <div
                              key={sess.id}
                              className="p-4 rounded-2xl bg-linen-ivory border border-sand shadow-card space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[11px] uppercase tracking-wider font-semibold text-terracotta">
                                    {sess.dayOfWeek === 'TUE' ? t.common.tuesday : t.common.thursday} · {sess.startTime}–{sess.endTime}
                                  </p>
                                  <h3 className="text-[14px] font-semibold text-ink-obsidian tabular-nums mt-0.5">
                                    {sess.dateKey}
                                  </h3>
                                  <p className="text-[11px] text-ink-stone">{sess.notes}</p>
                                </div>
                                <div className="text-right shrink-0">
                                  <span
                                    className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-semibold tabular-nums ${
                                      freeSpots === 0
                                        ? 'bg-clay-soft text-clay'
                                        : 'bg-eucalyptus-soft text-eucalyptus-deep'
                                    }`}
                                  >
                                    {freeSpots === 0 ? 'Completo' : `${freeSpots} libres`}
                                  </span>
                                  <p className="text-[10px] text-ink-stone tabular-nums mt-0.5">
                                    {sess.occupiedCount}/{sess.capacity} plazas
                                  </p>
                                </div>
                              </div>

                              {sess.extraMaterial && sess.extraMaterial.length > 0 && (
                                <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[11px] font-semibold">
                                  <Package className="w-3.5 h-3.5 shrink-0" />
                                  <span>Material extra: {sess.extraMaterial.join(', ')}</span>
                                </div>
                              )}

                              <div className="h-1.5 w-full rounded-full bg-travertine overflow-hidden">
                                <div
                                  className="h-full bg-eucalyptus rounded-full transition-all"
                                  style={{ width: `${Math.min(100, (sess.occupiedCount / sess.capacity) * 100)}%` }}
                                />
                              </div>

                              {myBooking ? (
                                <div className="flex items-center justify-between gap-2 pt-1">
                                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-eucalyptus-deep">
                                    <CheckCircle2 className="w-4 h-4" />
                                    {myBooking.status === 'PENDING_VERIFICATION'
                                      ? 'Pendiente de verificar'
                                      : myBooking.status === 'ATTENDED'
                                        ? 'Asistida'
                                        : 'Plaza reservada'}
                                  </span>
                                  {myBooking.status === 'CONFIRMED' && (
                                    <button
                                      type="button"
                                      onClick={() => setAbsenceTarget(sess)}
                                      className="px-3 py-1.5 rounded-full border border-clay/35 bg-clay-soft/60 text-clay text-[11px] font-semibold"
                                    >
                                      {t.shaleta.notifyAbsence}
                                    </button>
                                  )}
                                </div>
                              ) : elig.mode === 'QUOTA' && elig.allowed ? (
                                <button
                                  type="button"
                                  onClick={() => bookRegularSession(sess.id)}
                                  className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold active:scale-[0.98]"
                                >
                                  Apuntarme a esta clase ({freeSpots} libres)
                                </button>
                              ) : elig.mode === 'NON_ASSIGNED_DROP_IN' && !elig.allowed ? (
                                <div className="flex items-center gap-1.5 text-[11px] text-ink-stone pt-1">
                                  <Lock className="w-3.5 h-3.5" />
                                  <span>{lang === 'ca' ? elig.reasonCa : elig.reasonEs}</span>
                                </div>
                              ) : (elig.mode === 'FIFTH_WEEK_DROP_IN' || elig.mode === 'NON_ASSIGNED_DROP_IN') && elig.allowed ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onCheckout({
                                      title:
                                        elig.mode === 'FIFTH_WEEK_DROP_IN'
                                          ? `5ª sesión (${sess.dateKey})`
                                          : `Clase suelta (${sess.dateKey})`,
                                      targetType:
                                        elig.mode === 'FIFTH_WEEK_DROP_IN'
                                          ? 'SHALETA_FIFTH_WEEK'
                                          : 'SHALETA_DROP_IN',
                                      targetId: sess.id,
                                      amountCents: state.settings.pricing.dropInCents,
                                    })
                                  }
                                  className="w-full py-2.5 rounded-full bg-ochre text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                                >
                                  {elig.mode === 'FIFTH_WEEK_DROP_IN'
                                    ? t.shaleta.fifthWeekCta
                                    : `Reservar clase suelta (${formatEur(state.settings.pricing.dropInCents)})`}
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold opacity-40"
                                >
                                  {lang === 'ca' ? elig.reasonCa : elig.reasonEs}
                                </button>
                              )}
                            </div>
                          );
                        })}

                      {visibleSessions.recentCompleted.length > 0 && (
                        <div className="pt-2 space-y-2.5">
                          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-stone font-semibold px-1">
                            Realizadas recientes (semana en curso · máx. 3)
                          </p>
                          {[...visibleSessions.recentCompleted].reverse().map((sess) => {
                            const myBooking = sess.bookings.find((b) => b.studentId === activeStudent.id);
                            return (
                              <div
                                key={sess.id}
                                className="p-3.5 rounded-2xl bg-linen-ivory/75 border border-sand/70 flex items-center justify-between gap-2"
                              >
                                <div>
                                  <p className="text-[10px] uppercase tracking-wider font-semibold text-ink-stone">
                                    {sess.dayOfWeek === 'TUE' ? t.common.tuesday : t.common.thursday} · {sess.startTime}–{sess.endTime}
                                  </p>
                                  <p className="text-[13px] font-semibold text-ink-obsidian tabular-nums mt-0.5">
                                    {sess.dateKey}
                                  </p>
                                  <p className="text-[11px] text-ink-stone">{sess.notes}</p>
                                </div>
                                <span
                                  className={`px-2.5 py-1 rounded-full text-[10px] font-semibold shrink-0 ${
                                    myBooking?.status === 'ATTENDED'
                                      ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                                      : myBooking?.status === 'ABSENCE_NOTIFIED'
                                        ? 'bg-clay-soft text-clay'
                                        : 'bg-travertine text-ink-stone'
                                  }`}
                                >
                                  {myBooking?.status === 'ATTENDED'
                                    ? 'Asistida ✓'
                                    : myBooking?.status === 'ABSENCE_NOTIFIED'
                                      ? 'Ausencia'
                                      : 'Realizada'}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    renderSundayCards()
                  )}
                </>
              );
            })()}

            {activeTab === 'experiences' && (
              <>
                <h1 className="font-serif text-[28px] text-ink-obsidian">Retiros & Talleres</h1>
                <p className="text-[12px] text-ink-stone">
                  Consulta el programa, Canva, ubicación, tu habitación y pagos pendientes.
                </p>
                <div className="space-y-3.5">
                  {retreatAndWorkshopEvents.map((evt) => {
                    const me = evt.participants.find((p) => p.userId === activeStudent.id);
                    const bill = me ? evt.participantBilling[me.id] : undefined;
                    return (
                      <div key={evt.id} className="bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card">
                        <img src={evt.coverImageUrl} alt={evt.title} className="w-full aspect-[16/9] object-cover" />
                        <div className="p-4 space-y-2.5">
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <span className="text-[10px] font-semibold uppercase tracking-wider text-terracotta">
                                {t.services[evt.kind]}
                              </span>
                              <h3 className="font-serif text-[22px] leading-snug text-ink-obsidian">{evt.title}</h3>
                            </div>
                            <span className="text-[12px] font-semibold tabular-nums text-ink-obsidian">
                              {formatEur(evt.priceCents)}
                            </span>
                          </div>
                          <p className="text-[12px] text-ink-earth">{evt.summary}</p>
                          {me ? (
                            <div className="pt-2 border-t border-sand/60 space-y-2">
                              <div className="flex justify-between text-[11px] tabular-nums">
                                <span className="text-eucalyptus-deep font-semibold">Inscrita</span>
                                {bill && bill.balanceDueCents > 0 ? (
                                  <span className="text-ochre-deep font-semibold">
                                    Resto pendiente: {formatEur(bill.balanceDueCents)}
                                  </span>
                                ) : (
                                  <span className="text-eucalyptus-deep font-semibold">Todo pagado</span>
                                )}
                              </div>
                              <button
                                type="button"
                                onClick={() => openDossier(evt)}
                                className="w-full py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[12px] font-semibold"
                              >
                                Abrir dossier (Canva, programa y pagos)
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setSelectedEvent(evt)}
                              className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold"
                            >
                              Ver información y reservar
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {activeTab === 'gallery' && <GalleryBrowser items={state.gallery} />}

            {activeTab === 'profile' && (
              <>
                <div className="p-4 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-3">
                  <div className="flex items-center gap-3.5">
                    <div className="relative shrink-0">
                      <input
                        ref={avatarInputRef}
                        type="file"
                        accept="image/*"
                        onChange={handleAvatarFileChange}
                        className="hidden"
                      />
                      {activeStudent.avatarUrl ? (
                        <img
                          src={activeStudent.avatarUrl}
                          alt={activeStudent.fullName}
                          className="w-16 h-16 rounded-full object-cover border-2 border-sand shadow-sm"
                        />
                      ) : (
                        <div className="w-16 h-16 rounded-full bg-terracotta-soft border-2 border-terracotta/30 text-terracotta-dark font-serif text-[22px] font-semibold flex items-center justify-center">
                          {initials}
                        </div>
                      )}
                      <button
                        type="button"
                        onClick={() => avatarInputRef.current?.click()}
                        aria-label="Cambiar foto de perfil"
                        className="absolute -bottom-1 -right-1 w-7 h-7 rounded-full bg-ink-obsidian text-linen-ivory border-2 border-linen-ivory flex items-center justify-center shadow-sm active:scale-95"
                      >
                        <Camera className="w-3.5 h-3.5" strokeWidth={1.8} />
                      </button>
                    </div>
                    <div className="min-w-0 flex-1">
                      <h1 className="font-serif text-[25px] leading-tight text-ink-obsidian truncate">
                        {activeStudent.fullName}
                      </h1>
                      <p className="text-[11px] text-ink-stone truncate">{activeStudent.email}</p>
                      <div className="flex items-center gap-2 mt-1">
                        <button
                          type="button"
                          onClick={() => avatarInputRef.current?.click()}
                          className="text-[11px] font-semibold text-terracotta-dark underline"
                        >
                          {activeStudent.avatarUrl ? 'Cambiar foto' : 'Añadir foto'}
                        </button>
                        {activeStudent.avatarUrl && (
                          <button
                            type="button"
                            onClick={() => updateStudentAvatar(activeStudent.id, '')}
                            className="text-[11px] text-ink-stone underline"
                          >
                            Quitar
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2.5 border-t border-sand/60 text-[12px]">
                    {isShaletaMember ? (
                      <>
                        <span className="text-ink-earth">
                          {activeStudent.plan === 'PLAN_2_DAYS' ? t.shaleta.plan2 : t.shaleta.plan1}
                          <span className="block text-[10.5px] text-ink-stone tabular-nums">
                            {monthQuota.availableInCalendar} clases en calendario · {monthQuota.remaining} disp.
                          </span>
                        </span>
                        <span className="font-semibold tabular-nums">
                          {formatEur(activeStudent.monthlyPriceCents)}/mes
                        </span>
                      </>
                    ) : (
                      <>
                        <span className="text-ink-earth">Alumna de Eventos</span>
                        <span className="text-[11px] font-semibold text-ink-stone">Sin tarifa M/J</span>
                      </>
                    )}
                  </div>
                </div>

                {/* Upgrade to Shaleta (Events-only) OR 1-month advance notice change */}
                {isShaletaMember ? (
                  <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                    <h3 className="text-[13px] font-semibold text-ink-obsidian">{t.shaleta.changePlanTitle}</h3>
                    <p className="text-[11px] text-ink-stone leading-relaxed">{t.shaleta.changePlanRule}</p>
                    {activeStudent.pendingChange ? (
                      <div className="p-3 rounded-xl bg-ochre-soft border border-ochre/30 text-[12px] text-ochre-deep">
                        Solicitud activa: <strong>{activeStudent.pendingChange.type}</strong> · Efectiva el mes{' '}
                        <strong className="tabular-nums">{activeStudent.pendingChange.effectiveMonth}</strong>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setPlanSheetOpen(true)}
                        className="w-full py-2.5 rounded-full bg-travertine border border-sand text-[12px] font-semibold text-ink-obsidian"
                      >
                        Solicitar baja o cambio 2→1
                      </button>
                    )}
                  </div>
                ) : (
                  <div className="p-4 rounded-2xl bg-terracotta-soft/80 border border-terracotta/30 space-y-2.5">
                    <h3 className="text-[13px] font-semibold text-ink-obsidian">
                      ¿Quieres venir a las clases de Martes y Jueves?
                    </h3>
                    {activeStudent.requestedPlan ? (
                      <p className="text-[12px] text-terracotta-dark font-semibold">
                        Solicitud pendiente de validación por Laura.
                      </p>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setUpgradeSheetOpen(true)}
                        className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                      >
                        Pasar a Alumna Shaleta
                      </button>
                    )}
                  </div>
                )}

                {/* Editable injury notes */}
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                  <h3 className="text-[13px] font-semibold text-ink-obsidian">{t.common.injuries}</h3>
                  <input
                    type="text"
                    value={injuriesDraft}
                    onChange={(e) => setInjuriesDraft(e.target.value)}
                    placeholder="Ej. molestia lumbar, rodilla…"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <textarea
                    rows={2}
                    value={medDraft}
                    onChange={(e) => setMedDraft(e.target.value)}
                    placeholder="Notas médicas o adaptaciones para Laura"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateStudentHealth(activeStudent.id, {
                        injuries: injuriesDraft,
                        medicalNotes: medDraft,
                      })
                    }
                    className="w-full py-2.5 rounded-full bg-eucalyptus text-linen-ivory text-[12px] font-semibold"
                  >
                    Guardar notas de salud
                  </button>
                </div>

                {/* Editable phone & general intolerances */}
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                  <h3 className="text-[13px] font-semibold text-ink-obsidian">Contacto e intolerancias</h3>
                  <input
                    type="tel"
                    value={phoneDraft}
                    onChange={(e) => setPhoneDraft(e.target.value)}
                    placeholder="Teléfono WhatsApp (+34...)"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <div className="flex flex-wrap gap-1.5">
                    {INTOLERANCE_OPTIONS.map((opt) => {
                      const active = profileDietDraft.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setProfileDietDraft((curr) =>
                              active ? curr.filter((x) => x !== opt) : [...curr, opt]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] border ${
                            active
                              ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark font-semibold'
                              : 'bg-linen-canvas border-sand text-ink-earth'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      updateStudentProfile(activeStudent.id, {
                        phoneE164: phoneDraft.trim() || activeStudent.phoneE164,
                        dietaryIntolerances: profileDietDraft,
                      })
                    }
                    className="w-full py-2 rounded-full bg-travertine border border-sand text-ink-obsidian text-[12px] font-semibold active:scale-[0.98]"
                  >
                    Guardar contacto y preferencias
                  </button>
                </div>

                {/* Personal Receipts History */}
                {myReceipts.length > 0 && (
                  <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                    <h3 className="text-[13px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                      <Receipt className="w-4 h-4 text-terracotta" />
                      <span>Mis pagos y recibos</span>
                    </h3>
                    <div className="space-y-1.5">
                      {myReceipts.slice(0, 5).map((r) => (
                        <div
                          key={r.referenceCode}
                          className="p-2.5 rounded-xl bg-linen-canvas border border-sand/60 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-ink-obsidian truncate">{r.targetLabel}</p>
                            <p className="text-[10px] font-mono text-ink-stone">{r.referenceCode}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <p className="font-bold tabular-nums text-ink-obsidian">{formatEur(r.amountCents)}</p>
                            <p className={`text-[10px] font-semibold ${r.status === 'VERIFIED_PAID' ? 'text-eucalyptus-deep' : 'text-ochre-deep'}`}>
                              {r.status === 'VERIFIED_PAID' ? 'Pagado' : 'Pendiente'}
                            </p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* Language, Normativa, WhatsApp, Logout */}
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[12px] font-medium text-ink-earth">Idioma</span>
                    <div className="inline-flex p-0.5 rounded-full bg-travertine border border-sand">
                      {(['es', 'ca'] as const).map((code) => (
                        <button
                          key={code}
                          type="button"
                          onClick={() => setLang(code)}
                          className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                            lang === code ? 'bg-ink-obsidian text-linen-ivory' : 'text-ink-stone'
                          }`}
                        >
                          {code}
                        </button>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (typeof window === 'undefined' || !('Notification' in window)) {
                        toast('Este navegador no admite notificaciones push. En iPhone añádela a la pantalla de inicio.', 'warning');
                        return;
                      }
                      if (Notification.permission === 'granted') {
                        new Notification('Shaleta · Laura Griera', {
                          body: 'Las notificaciones ya están activas en este dispositivo.',
                          icon: '/images/shaleta-logo-transparent.png',
                        });
                        toast('Notificaciones push activas ✓', 'success');
                        return;
                      }
                      const perm = await Notification.requestPermission();
                      if (perm === 'granted') {
                        new Notification('Shaleta · Laura Griera', {
                          body: 'Recibirás avisos de tus clases, cambios y recordatorios aquí.',
                          icon: '/images/shaleta-logo-transparent.png',
                        });
                        toast('¡Notificaciones activadas en este dispositivo!', 'success');
                      } else {
                        toast('Permiso de notificaciones denegado en el navegador.', 'warning');
                      }
                    }}
                    className="w-full py-2.5 rounded-full border border-eucalyptus/35 bg-eucalyptus-soft/75 text-[12px] font-semibold text-eucalyptus-deep flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    <span>
                      {typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted'
                        ? 'Notificaciones push activas ✓ (Probar)'
                        : 'Activar notificaciones push'}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setPwdSheetOpen(true)}
                    className="w-full py-2.5 rounded-full border border-sand bg-linen-canvas text-[12px] font-medium text-ink-obsidian flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-terracotta" />
                    <span>Cambiar contraseña</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setNormOpen(true)}
                    className="w-full py-2.5 rounded-full border border-sand bg-travertine text-[12px] font-medium text-ink-obsidian"
                  >
                    Ver normativa y calendario
                  </button>
                  <a
                    href={buildWhatsAppUrl(state.settings.whatsappContactE164, `Hola Laura! Soy ${activeStudent.fullName}.`)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full py-2.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[12px] font-semibold flex items-center justify-center gap-2"
                  >
                    <MessageCircle className="w-4 h-4" />
                    <span>Escribir a Laura por WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleSwitchProfile}
                    className="w-full py-2.5 rounded-full border border-sand bg-travertine text-[12px] text-ink-obsidian font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <LogOut className="w-4 h-4" />
                    <span>{authUser ? 'Cerrar sesión / Cambiar perfil' : 'Cambiar perfil'}</span>
                  </button>
                </div>
              </>
            )}
          </motion.div>
        </AnimatePresence>
      </main>

      <BottomTabBar
        tabs={tabs}
        activeTab={activeTab}
        onChange={(id) => setActiveTab(id as typeof activeTab)}
      />

      {/* Absence Confirmation Sheet */}
      <BottomSheet
        open={Boolean(absenceTarget)}
        onClose={() => setAbsenceTarget(null)}
        title={t.shaleta.absenceConfirmTitle}
        subtitle={absenceTarget?.dateKey}
      >
        <div className="space-y-4">
          <p className="text-[13px] text-ink-earth leading-relaxed">{ABSENCE_POLICY_TEXT}</p>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setAbsenceTarget(null)}
              className="flex-1 py-3 rounded-full border border-sand bg-linen-ivory text-[13px] font-medium"
            >
              {t.common.cancel}
            </button>
            <button
              type="button"
              onClick={() => {
                if (absenceTarget) notifySessionAbsence(absenceTarget.id);
                setAbsenceTarget(null);
              }}
              className="flex-1 py-3 rounded-full bg-clay text-linen-ivory text-[13px] font-semibold"
            >
              Confirmar ausencia
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Sunday Absence Confirmation Sheet (irreversible, offers Transfer) */}
      <BottomSheet
        open={Boolean(sundayAbsenceTarget)}
        onClose={() => setSundayAbsenceTarget(null)}
        title="¿Avisar ausencia en Domingo?"
        subtitle={sundayAbsenceTarget?.title}
      >
        <div className="space-y-3.5">
          <p className="text-[13px] text-ink-earth leading-relaxed">
            Las sesiones de domingo <strong>no admiten cancelación ni reembolso</strong>. Si lo prefieres, puedes ceder tu plaza pagada a una amiga antes de la clase.
          </p>
          <button
            type="button"
            onClick={() => {
              if (sundayAbsenceTarget) {
                const target = sundayAbsenceTarget;
                setSundayAbsenceTarget(null);
                setTransferTarget(target);
              }
            }}
            className="w-full py-3 rounded-full bg-terracotta-soft border border-terracotta/40 text-terracotta-dark text-[13px] font-semibold"
          >
            Mejor ceder mi plaza a una amiga
          </button>
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => setSundayAbsenceTarget(null)}
              className="flex-1 py-2.5 rounded-full border border-sand bg-linen-ivory text-[12px] font-medium"
            >
              Volver
            </button>
            <button
              type="button"
              onClick={() => {
                if (sundayAbsenceTarget) {
                  notifySundayAbsenceNoRefund(
                    sundayAbsenceTarget.eventId,
                    sundayAbsenceTarget.participantId
                  );
                }
                setSundayAbsenceTarget(null);
              }}
              className="flex-1 py-2.5 rounded-full bg-clay text-linen-ivory text-[12px] font-semibold"
            >
              Confirmar ausencia
            </button>
          </div>
        </div>
      </BottomSheet>

      {/* Plan Change / Cancel Sheet (1-month full calendar calculation) */}
      <BottomSheet
        open={planSheetOpen}
        onClose={() => setPlanSheetOpen(false)}
        title={t.shaleta.changePlanTitle}
        subtitle={t.shaleta.changePlanRule}
      >
        <div className="space-y-4">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            {activeStudent.plan === 'PLAN_1_DAY' ? (
              <button
                type="button"
                onClick={() => setChangeKind('UPGRADE_1_TO_2')}
                className={`py-2 rounded-lg text-[11px] font-semibold ${
                  changeKind === 'UPGRADE_1_TO_2' ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                }`}
              >
                Subir 1 → 2 días
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setChangeKind('DOWNGRADE_2_TO_1')}
                className={`py-2 rounded-lg text-[11px] font-semibold ${
                  changeKind === 'DOWNGRADE_2_TO_1' ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                }`}
              >
                Cambio 2 → 1 día
              </button>
            )}
            <button
              type="button"
              onClick={() => setChangeKind('CANCEL')}
              className={`py-2 rounded-lg text-[11px] font-semibold ${
                changeKind === 'CANCEL' ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
              }`}
            >
              Baja definitiva
            </button>
          </div>

          {changeKind === 'DOWNGRADE_2_TO_1' && (
            <div className="space-y-1.5">
              <p className="text-[12px] font-medium text-ink-earth">¿Qué día quieres mantener?</p>
              <div className="flex gap-2">
                {(['TUE', 'THU'] as Weekday[]).map((d) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setKeptDay(d)}
                    className={`flex-1 py-2.5 rounded-xl border text-[12px] font-semibold ${
                      keptDay === d ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark' : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    {d === 'TUE' ? t.common.tuesday : t.common.thursday}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="p-3.5 rounded-2xl bg-ochre-soft border border-ochre/35 text-[12px] text-ink-obsidian space-y-1">
            <p className="font-semibold text-ochre-deep">Fecha efectiva calculada:</p>
            <p className="tabular-nums font-semibold">
              {lang === 'ca' ? effPreview.effectiveDateLabelCa : effPreview.effectiveDateLabelEs}
            </p>
            <p className="text-[11px] text-ink-earth">
              El mes de {getMonthLabel(effPreview.noticeBillingMonth, lang)} mantiene tu tarifa actual.
            </p>
          </div>

          <textarea
            rows={2}
            value={changeReason}
            onChange={(e) => setChangeReason(e.target.value)}
            placeholder="Motivo (opcional)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
          />

          <button
            type="button"
            onClick={() => {
              requestPlanChange(
                activeStudent.id,
                changeKind,
                changeKind === 'CANCEL'
                  ? []
                  : changeKind === 'UPGRADE_1_TO_2'
                    ? ['TUE', 'THU']
                    : [keptDay],
                changeReason
              );
              setPlanSheetOpen(false);
            }}
            className="w-full py-3.5 rounded-full bg-ink-obsidian text-linen-ivory text-[13px] font-semibold"
          >
            Enviar solicitud
          </button>
        </div>
      </BottomSheet>

      {/* Sunday Spot Transfer Request Sheet */}
      <BottomSheet
        open={Boolean(transferTarget)}
        onClose={() => setTransferTarget(null)}
        title="Ceder mi plaza a una amiga"
        subtitle={transferTarget?.title}
      >
        <div className="space-y-3">
          <p className="text-[12px] text-ink-earth leading-relaxed">
            Como los domingos no admiten cancelación, Laura puede transferir tu plaza pagada a otra persona sin doble cobro.
          </p>
          <input
            type="text"
            value={friendName}
            onChange={(e) => setFriendName(e.target.value)}
            placeholder="Nombre de tu amiga *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="tel"
            value={friendPhone}
            onChange={(e) => setFriendPhone(e.target.value)}
            placeholder="Teléfono WhatsApp *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="text"
            value={friendDiet}
            onChange={(e) => setFriendDiet(e.target.value)}
            placeholder="Lesiones o notas (opcional)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <button
            type="button"
            disabled={!friendName.trim() || !friendPhone.trim()}
            onClick={() => {
              if (transferTarget) {
                requestSundayTransfer(
                  transferTarget.eventId,
                  transferTarget.participantId,
                  friendName.trim(),
                  friendPhone.trim(),
                  friendDiet.trim()
                );
              }
              setFriendName('');
              setFriendPhone('');
              setFriendDiet('');
              setTransferTarget(null);
            }}
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold disabled:opacity-40"
          >
            Enviar solicitud a Laura
          </button>
        </div>
      </BottomSheet>

      {/* Attendee Dossier Sheet (Retreat & Arte y Asana) */}
      <BottomSheet
        open={Boolean(dossierEvent)}
        onClose={() => setDossierEvent(null)}
        title={dossierEvent?.title}
        subtitle="Tu dossier de asistente"
        maxHeightClass="max-h-[90%]"
      >
        {dossierEvent && (() => {
          const me = dossierEvent.participants.find((p) => p.userId === activeStudent.id);
          const bill = me ? dossierEvent.participantBilling[me.id] : undefined;
          const myRoom = dossierEvent.rooms.find((r) => r.roomId === me?.roomId);
          return (
            <div className="space-y-4">
              {/* Payment status & Pay remaining balance */}
              {bill && (
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    <div>
                      <p className="text-ink-stone text-[10px] uppercase">Pagado</p>
                      <p className="font-semibold tabular-nums text-eucalyptus-deep text-[16px]">
                        {formatEur(bill.depositPaidCents + bill.balancePaidCents)}
                      </p>
                    </div>
                    <div>
                      <p className="text-ink-stone text-[10px] uppercase">Resto pendiente</p>
                      <p className="font-semibold tabular-nums text-ink-obsidian text-[16px]">
                        {formatEur(bill.balanceDueCents)}
                      </p>
                    </div>
                  </div>
                  {bill.balanceDueCents > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        setDossierEvent(null);
                        onCheckout({
                          title: `Resto pendiente · ${dossierEvent.title}`,
                          targetType:
                            dossierEvent.kind === 'RETREAT' ? 'RETREAT_BALANCE' : 'ARTE_Y_ASANA_BALANCE',
                          targetId: dossierEvent.id,
                          amountCents: bill.balanceDueCents,
                          totalAgreedCents: bill.agreedPriceCents + bill.roomSupplementCents,
                          isBalancePayment: true,
                        });
                      }}
                      className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold"
                    >
                      Pagar resto pendiente ({formatEur(bill.balanceDueCents)})
                    </button>
                  )}
                </div>
              )}

              {/* Room */}
              {myRoom && (
                <div className="p-3.5 rounded-2xl bg-travertine border border-sand">
                  <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                    Tu habitación asignada
                  </p>
                  <p className="text-[14px] font-semibold text-ink-obsidian mt-0.5">{myRoom.label}</p>
                  <p className="text-[11px] text-ink-earth">{myRoom.bedConfig}</p>
                </div>
              )}

              {/* Location */}
              <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                <p className="text-[11px] uppercase tracking-wider text-ink-stone font-semibold flex items-center gap-1">
                  <MapPin className="w-3.5 h-3.5 text-terracotta" />
                  {t.common.location}
                </p>
                <p className="text-[13px] font-semibold text-ink-obsidian">{dossierEvent.location.exactName}</p>
                <p className="text-[12px] text-ink-earth">{dossierEvent.location.address}</p>
                <a
                  href={dossierEvent.location.googleMapsUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-travertine border border-sand text-[11px] font-medium"
                >
                  <span>{t.common.openMaps}</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>

              {/* Canva Dossier */}
              {dossierEvent.canvaAsset && (
                <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                  <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                    <FileText className="w-4 h-4 text-terracotta" />
                    {dossierEvent.canvaAsset.title}
                  </p>
                  {dossierEvent.canvaAsset.previewImageUrl && (
                    <img
                      src={dossierEvent.canvaAsset.previewImageUrl}
                      alt="Canva"
                      className="w-full rounded-xl aspect-[16/10] object-cover border border-sand"
                    />
                  )}
                  <a
                    href={dossierEvent.canvaAsset.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-travertine border border-sand text-[11px] font-medium"
                  >
                    <span>Abrir planning en Canva</span>
                    <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              )}

              {/* Day/Hour Schedule */}
              {dossierEvent.scheduleItems.length > 0 && (
                <div className="space-y-2">
                  <h4 className="font-serif text-[20px] text-ink-obsidian">Programa por días</h4>
                  {dossierEvent.scheduleItems.map((it) => (
                    <div key={it.id} className="p-3 rounded-xl bg-linen-ivory border border-sand/80 flex gap-3">
                      <div className="shrink-0 w-16 text-[11px] font-semibold text-terracotta tabular-nums">
                        <p>{it.dayLabel}</p>
                        <p className="text-ink-stone">{it.startTime}</p>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold text-ink-obsidian">{it.title}</p>
                        <p className="text-[11px] text-ink-earth">{it.description}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {/* Editable Food Intolerances */}
              {me && (
                <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                  <p className="text-[12px] font-semibold text-ink-obsidian">{t.common.intolerances}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {INTOLERANCE_OPTIONS.map((opt) => {
                      const active = dietDraft.includes(opt);
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() =>
                            setDietDraft((curr) =>
                              active ? curr.filter((x) => x !== opt) : [...curr, opt]
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[11px] border ${
                            active
                              ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark font-semibold'
                              : 'bg-linen-canvas border-sand text-ink-earth'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="text"
                    value={dietNoteDraft}
                    onChange={(e) => setDietNoteDraft(e.target.value)}
                    placeholder="Otras alergias o notas…"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      updateParticipantIntolerances(dossierEvent.id, me.id, dietDraft, dietNoteDraft)
                    }
                    className="w-full py-2.5 rounded-full bg-eucalyptus text-linen-ivory text-[12px] font-semibold"
                  >
                    Guardar intolerancias
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      {/* Notifications Sheet */}
      <BottomSheet
        open={notifOpen}
        onClose={() => setNotifOpen(false)}
        title="Avisos"
        subtitle={`${myNotifs.length} mensajes · ${unreadCount} sin leer`}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex gap-1.5 overflow-x-auto pb-0.5">
              {([
                ['ALL', 'Todos'],
                ['CLASSES', 'Clases'],
                ['PAYMENTS', 'Pagos'],
                ['EVENTS', 'Eventos'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setNotifFilter(key)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap ${
                    notifFilter === key
                      ? 'bg-ink-obsidian text-linen-ivory'
                      : 'bg-travertine border border-sand text-ink-earth'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            {unreadCount > 0 && (
              <button
                type="button"
                onClick={markAllNotificationsRead}
                className="text-[11px] font-semibold text-terracotta shrink-0 underline"
              >
                Marcar leídos
              </button>
            )}
          </div>
          <div className="space-y-2.5">
            {myNotifs
              .filter((n) => {
                if (notifFilter === 'ALL') return true;
                if (notifFilter === 'PAYMENTS') return n.kind === 'PAYMENT_REMINDER';
                if (notifFilter === 'CLASSES') return n.kind === 'GROUP_ANNOUNCEMENT';
                return n.kind !== 'PAYMENT_REMINDER' && n.kind !== 'GROUP_ANNOUNCEMENT';
              })
              .map((n) => (
                <div key={n.id} className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[12px] font-semibold text-ink-obsidian">{n.title}</p>
                    <span className="text-[10px] text-ink-stone tabular-nums shrink-0">
                      {formatHumanDate(n.createdAt.slice(0, 10), lang)}
                    </span>
                  </div>
                  <p className="text-[12px] text-ink-earth leading-snug">{n.body}</p>
                  <p className="text-[10px] text-ink-stone">{n.senderName}</p>
                </div>
              ))}
          </div>
        </div>
      </BottomSheet>

      {/* Normativa Sheet */}
      <BottomSheet open={normOpen} onClose={() => setNormOpen(false)} title="Normativa & Calendario">
        <div className="space-y-3">
          {state.settings.normativaSections.map((sec) => (
            <div key={sec.id} className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-1">
              <p className="text-[13px] font-semibold text-ink-obsidian">{pick(sec.title)}</p>
              <p className="text-[12px] text-ink-earth leading-relaxed">{pick(sec.body)}</p>
            </div>
          ))}
          <div className="p-3.5 rounded-2xl bg-travertine border border-sand">
            <p className="text-[11px] uppercase tracking-wider font-semibold text-ink-stone">Festivos / Cierre</p>
            <p className="text-[12px] text-ink-obsidian tabular-nums mt-1">
              {state.settings.closures.join(' · ')}
            </p>
          </div>
        </div>
      </BottomSheet>

      {/* Change Password Sheet */}
      <BottomSheet
        open={pwdSheetOpen}
        onClose={() => setPwdSheetOpen(false)}
        title="Cambiar contraseña"
        subtitle="Mínimo 6 caracteres para mantener tu cuenta protegida"
      >
        <form onSubmit={handlePasswordSubmit} className="space-y-3">
          <label className="block">
            <span className="text-[11px] text-ink-stone font-medium">Contraseña actual</span>
            <input
              required
              type="password"
              autoComplete="current-password"
              value={currPwd}
              onChange={(e) => setCurrPwd(e.target.value)}
              placeholder="••••••••"
              className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-ink-stone font-medium">Nueva contraseña</span>
            <input
              required
              minLength={6}
              type="password"
              autoComplete="new-password"
              value={newPwd}
              onChange={(e) => setNewPwd(e.target.value)}
              placeholder="Mínimo 6 caracteres"
              className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
          </label>
          <label className="block">
            <span className="text-[11px] text-ink-stone font-medium">Confirmar nueva contraseña</span>
            <input
              required
              minLength={6}
              type="password"
              autoComplete="new-password"
              value={confirmPwd}
              onChange={(e) => setConfirmPwd(e.target.value)}
              placeholder="Repite la nueva contraseña"
              className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
          </label>
          <button
            type="submit"
            disabled={pwdSaving || !currPwd || !newPwd || !confirmPwd}
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold disabled:opacity-45 active:scale-[0.98]"
          >
            {pwdSaving ? 'Actualizando…' : 'Guardar nueva contraseña'}
          </button>
        </form>
      </BottomSheet>

      {/* Upgrade to Shaleta BottomSheet (Events-only students) */}
      <BottomSheet
        open={upgradeSheetOpen}
        onClose={() => setUpgradeSheetOpen(false)}
        title="Pasar a Alumna Shaleta"
        subtitle="Martes y Jueves · 20:00–21:00 h · Espai Shaleta"
      >
        <div className="space-y-4">
          <div className="space-y-2">
            <p className="text-[11.5px] font-semibold text-ink-stone">
              Elige tu tarifa y día fijo
            </p>
            {([
              {
                id: 'TUE' as const,
                title: '1 día/sem (Martes)',
                sub: '4 clases/mes · Martes fijo',
                price: formatEur(state.settings.pricing.plan1DayCents),
              },
              {
                id: 'THU' as const,
                title: '1 día/sem (Jueves)',
                sub: '4 clases/mes · Jueves fijo',
                price: formatEur(state.settings.pricing.plan1DayCents),
              },
              {
                id: 'BOTH' as const,
                title: '2 días/sem (Martes y Jueves)',
                sub: '8 clases/mes · Ambos días',
                price: formatEur(state.settings.pricing.plan2DaysCents),
              },
            ]).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setUpgradeChoice(opt.id)}
                className={`w-full p-3.5 rounded-2xl border text-left flex items-center justify-between gap-2 transition-all ${
                  upgradeChoice === opt.id
                    ? 'bg-terracotta-soft border-terracotta text-ink-obsidian'
                    : 'bg-linen-ivory border-sand text-ink-earth'
                }`}
              >
                <div>
                  <p className="text-[13px] font-semibold text-ink-obsidian">{opt.title}</p>
                  <p className="text-[11px] text-ink-stone">{opt.sub}</p>
                </div>
                <span className="font-serif text-[20px] font-semibold tabular-nums text-ink-obsidian">
                  {opt.price}/mes
                </span>
              </button>
            ))}
          </div>

          <div className="space-y-2">
            <p className="text-[11.5px] font-semibold text-ink-stone">Método de pago</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['BIZUM_P2P', 'Bizum'],
                ['CASH', 'Efectivo'],
                ['BANK_TRANSFER', 'Transferencia'],
              ] as const).map(([methodId, label]) => (
                <button
                  key={methodId}
                  type="button"
                  onClick={() => setUpgradeMethod(methodId)}
                  className={`py-2.5 rounded-xl border text-[11px] font-semibold ${
                    upgradeMethod === methodId
                      ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                      : 'bg-linen-ivory border-sand text-ink-earth'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <p className="text-[11px] text-ink-stone leading-snug bg-travertine border border-sand rounded-xl px-3 py-2">
            Laura validará tu solicitud y el pago para activar tu plaza regular en el calendario.
          </p>

          <button
            type="button"
            onClick={() => {
              const plan = upgradeChoice === 'BOTH' ? 'PLAN_2_DAYS' : 'PLAN_1_DAY';
              const fixedDay: Weekday = upgradeChoice === 'THU' ? 'THU' : 'TUE';
              requestUpgradeToShaleta(plan, fixedDay, upgradeMethod);
              setUpgradeSheetOpen(false);
            }}
            className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[13.5px] font-semibold shadow-warm active:scale-[0.98]"
          >
            Enviar solicitud de alta
          </button>
        </div>
      </BottomSheet>

      {/* Material Necesario Zoom Modal */}
      <BottomSheet
        open={materialZoomOpen}
        onClose={() => setMaterialZoomOpen(false)}
        title="Material Necesario"
        subtitle="Curso 2026–2027 · Shaleta"
        maxHeightClass="max-h-[92%]"
      >
        <div className="space-y-3">
          <img
            src={state.settings.materialImageUrl}
            alt="Material necesario Shaleta 2026-2027 ampliado"
            className="w-full rounded-2xl border border-sand object-contain bg-linen-canvas"
          />
          <a
            href={state.settings.materialPdfUrl}
            download="Material-Shaleta-2026-2027.pdf"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
          >
            <Download className="w-4 h-4" />
            <span>Descargar PDF de material</span>
          </a>
        </div>
      </BottomSheet>

      <PublicEventSheet
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onCheckout={onCheckout}
        isEnrolled={Boolean(
          selectedEvent?.participants.some(
            (p) =>
              p.userId === activeStudent.id &&
              p.rosterStatus !== 'CANCELLED' &&
              p.rosterStatus !== 'TRANSFERRED_OUT' &&
              p.rosterStatus !== 'INTERESTED'
          )
        )}
      />
    </div>
  );
};
