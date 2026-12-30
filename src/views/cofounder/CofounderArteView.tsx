import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarDays,
  CheckCircle2,
  Copy,
  Download,
  Instagram,
  LogOut,
  MapPin,
  Palette,
  PieChart,
  Plus,
  Search,
  Share2,
  Smartphone,
  UserPlus,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { signOutUser } from '../../firebase/auth';
import { formatEur } from '../../domain/financeMath';
import { formatHumanDateRange } from '../../domain/dateUtils';
import {
  downloadOrShareInstagramCard,
  generateInstagramCardDataUrl,
  getEventDeepLink,
} from '../../domain/instagramCard';
import type { EventExpense, PaymentMethod, StudioEvent } from '../../types/domain';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { BottomSheet } from '../../components/shell/BottomSheet';

interface CofounderArteViewProps {
  onOpenAccess: () => void;
}

const INTOLERANCE_OPTIONS = ['Gluten', 'Lactosa', 'Frutos secos', 'Vegetariana', 'Vegana'];

const PAYMENT_METHOD_OPTIONS: {
  id: PaymentMethod;
  label: string;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'BIZUM_P2P', label: 'Bizum', icon: Smartphone },
  { id: 'CASH', label: 'Efectivo', icon: Banknote },
  { id: 'BANK_TRANSFER', label: 'Transferencia', icon: Building2 },
];

const EXPENSE_CATEGORIES: { id: EventExpense['category']; label: string }[] = [
  { id: 'MATERIALS', label: 'Materiales' },
  { id: 'ROOM_RENT', label: 'Espacio / Sala' },
  { id: 'FOOD', label: 'Catering / Infusiones' },
  { id: 'MARKETING', label: 'Difusión' },
  { id: 'OTHER', label: 'Otro' },
];

function getMethodLabel(method?: PaymentMethod): string {
  if (method === 'BIZUM_P2P') return 'Bizum';
  if (method === 'CASH') return 'Efectivo';
  if (method === 'BANK_TRANSFER') return 'Transferencia';
  return 'Sin indicar';
}

function getExpenseTotalCents(evt: StudioEvent, expense: EventExpense): number {
  if (expense.costMode === 'FIXED') return expense.estimatedAmountCents;
  const activeCount = evt.participants.filter(
    (p) =>
      p.rosterStatus === 'CONFIRMED' ||
      p.rosterStatus === 'PENDING_VERIFICATION' ||
      p.rosterStatus === 'ABSENCE_NO_REFUND'
  ).length;
  const pax = activeCount + (expense.includesOrganizers ? evt.organizersCount : 0);
  return expense.estimatedAmountCents * Math.max(0, pax);
}

/**
 * Cofounder workspace strictly scoped to shared Arte y Asana workshops.
 * ZERO access to Shaleta regular classes, Retreats, Sundays, or global studio finances.
 */
export const CofounderArteView: React.FC<CofounderArteViewProps> = ({ onOpenAccess }) => {
  const { lang } = useI18n();
  const {
    state,
    authUser,
    toggleEventCheckIn,
    addParticipantToEventAdmin,
    markParticipantBalancePaid,
    upsertEventExpense,
    toggleEventExpensePaid,
    toast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'events' | 'finance'>('events');
  const [selectedEventId, setSelectedEventId] = useState<string | null>(null);

  // Add Participant sheet state
  const [addPartOpen, setAddPartOpen] = useState(false);
  const [partMode, setPartMode] = useState<'existing' | 'new'>('new');
  const [partSearch, setPartSearch] = useState('');
  const [pickedStudentId, setPickedStudentId] = useState('');
  const [partName, setPartName] = useState('');
  const [partPhone, setPartPhone] = useState('');
  const [partIntolerances, setPartIntolerances] = useState<string[]>([]);
  const [partInjuries, setPartInjuries] = useState('');
  const [partMethod, setPartMethod] = useState<PaymentMethod>('BIZUM_P2P');
  const [partPayMode, setPartPayMode] = useState<'PAID' | 'DEPOSIT' | 'PENDING'>('PAID');
  const [partAmountEur, setPartAmountEur] = useState('');

  // Confirm payment inline method state
  const [confirmingPid, setConfirmingPid] = useState<string | null>(null);
  const [confirmMethod, setConfirmMethod] = useState<PaymentMethod>('BIZUM_P2P');

  // Add Expense sheet state
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [expLabel, setExpLabel] = useState('');
  const [expCategory, setExpCategory] = useState<EventExpense['category']>('MATERIALS');
  const [expCostMode, setExpCostMode] = useState<'FIXED' | 'PER_PERSON'>('FIXED');
  const [expAmountEur, setExpAmountEur] = useState('');
  const [expStatus, setExpStatus] = useState<'PAID' | 'PENDING'>('PAID');

  // Instagram generator sheet state
  const [igEventId, setIgEventId] = useState<string | null>(null);
  const [igFormat, setIgFormat] = useState<'story' | 'post'>('story');
  const [igDataUrl, setIgDataUrl] = useState<string | null>(null);
  const [igLoading, setIgLoading] = useState(false);
  const [igSharing, setIgSharing] = useState(false);

  const mainRef = useRef<HTMLElement>(null);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Strictly scoped to shared Arte y Asana events ONLY
  const sharedEvents = useMemo(
    () =>
      state.events.filter(
        (e) => e.kind === 'ARTE_Y_ASANA' && e.cofounderAccessEnabled !== false
      ),
    [state.events]
  );

  const liveEvent = useMemo(
    () => (selectedEventId ? sharedEvents.find((e) => e.id === selectedEventId) ?? null : null),
    [sharedEvents, selectedEventId]
  );

  const igEvent = useMemo(
    () => (igEventId ? sharedEvents.find((e) => e.id === igEventId) ?? null : null),
    [sharedEvents, igEventId]
  );

  const cofounderName =
    sharedEvents.find((e) => e.cofounderName)?.cofounderName || 'Clàudia Artista';

  // Generate Instagram preview when sheet opens or format toggles
  useEffect(() => {
    if (!igEvent) {
      setIgDataUrl(null);
      return;
    }
    let cancelled = false;
    setIgLoading(true);
    const maxCap = igEvent.maxParticipants;
    const spotsLeft =
      maxCap !== null ? Math.max(0, maxCap - igEvent.occupiedCount) : null;
    const spotsLabel =
      spotsLeft !== null
        ? spotsLeft === 0
          ? 'Plazas completas'
          : `${spotsLeft} plazas disponibles`
        : 'Plazas abiertas';

    generateInstagramCardDataUrl({
      title: igEvent.title,
      subtitle: 'Arte y Asana · Taller compartido',
      dateLabel: `${formatHumanDateRange(igEvent.startDate, igEvent.endDate, lang)} · ${igEvent.startTime}–${igEvent.endTime}`,
      locationLabel: igEvent.location.publicArea,
      spotsLabel,
      priceLabel: igEvent.priceCents > 0 ? formatEur(igEvent.priceCents) : undefined,
      coverImageUrl: igEvent.coverImageUrl,
      format: igFormat,
    })
      .then((url) => {
        if (!cancelled) setIgDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) toast('No se pudo generar la imagen de Instagram.', 'warning');
      })
      .finally(() => {
        if (!cancelled) setIgLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [igEvent, igFormat, lang, toast]);

  // 50/50 financial aggregation strictly from sharedEvents (never global financeEntries)
  const financeSummary = useMemo(() => {
    let bizumCents = 0;
    let cashCents = 0;
    let transferCents = 0;
    let totalIncomeCents = 0;
    let pendingBalanceCents = 0;
    let paidExpensesCents = 0;
    let pendingExpensesCents = 0;

    const perEvent = sharedEvents.map((evt) => {
      let evBizum = 0;
      let evCash = 0;
      let evTransfer = 0;
      let evIncome = 0;
      let evPending = 0;

      for (const p of evt.participants) {
        const b = evt.participantBilling[p.id];
        if (!b || b.transferredOut || b.paymentStatus === 'COVERED_BY_TRANSFER') continue;
        const collected = Math.max(
          0,
          b.depositPaidCents + b.balancePaidCents - b.refundedCents
        );
        evIncome += collected;
        if (b.paymentMethod === 'BIZUM_P2P') evBizum += collected;
        else if (b.paymentMethod === 'CASH') evCash += collected;
        else if (b.paymentMethod === 'BANK_TRANSFER') evTransfer += collected;

        if (
          p.rosterStatus === 'CONFIRMED' ||
          p.rosterStatus === 'PENDING_VERIFICATION' ||
          p.rosterStatus === 'ABSENCE_NO_REFUND'
        ) {
          evPending += Math.max(0, b.balanceDueCents);
        }
      }

      let evExpPaid = 0;
      let evExpPending = 0;
      for (const ex of evt.expenses) {
        const total = getExpenseTotalCents(evt, ex);
        const paid =
          ex.paymentStatus === 'PAID'
            ? ex.paidAmountCents > 0
              ? ex.paidAmountCents
              : total
            : Math.min(total, ex.paidAmountCents || 0);
        evExpPaid += paid;
        evExpPending += Math.max(0, total - paid);
      }

      bizumCents += evBizum;
      cashCents += evCash;
      transferCents += evTransfer;
      totalIncomeCents += evIncome;
      pendingBalanceCents += evPending;
      paidExpensesCents += evExpPaid;
      pendingExpensesCents += evExpPending;

      const evTotalExp = evExpPaid + evExpPending;
      const evNet = evIncome - evTotalExp;
      const evHalf = Math.round(evNet / 2);

      return {
        evt,
        incomeCents: evIncome,
        pendingCents: evPending,
        expensesPaidCents: evExpPaid,
        expensesPendingCents: evExpPending,
        netCents: evNet,
        cofounderShareCents: evHalf,
        lauraShareCents: evNet - evHalf,
      };
    });

    const totalExpensesCents = paidExpensesCents + pendingExpensesCents;
    const netProfitCents = totalIncomeCents - totalExpensesCents;
    const cofounderShareCents = Math.round(netProfitCents / 2);
    const lauraShareCents = netProfitCents - cofounderShareCents;

    return {
      bizumCents,
      cashCents,
      transferCents,
      totalIncomeCents,
      pendingBalanceCents,
      paidExpensesCents,
      pendingExpensesCents,
      totalExpensesCents,
      netProfitCents,
      cofounderShareCents,
      lauraShareCents,
      perEvent,
    };
  }, [sharedEvents]);

  // Search existing people by name only (no Shaleta plan/tariff/billing exposure)
  const searchableDirectory = useMemo(() => {
    const q = partSearch.trim().toLowerCase();
    return state.students
      .filter((s) => s.role === 'STUDENT' && s.active)
      .filter((s) => !q || s.fullName.toLowerCase().includes(q))
      .slice(0, 8);
  }, [state.students, partSearch]);

  const tabs = [
    { id: 'events', label: 'Arte y Asana', icon: Palette },
    { id: 'finance', label: 'Finanzas 50/50', icon: PieChart },
  ];

  const handleSwitchProfile = async () => {
    if (authUser) await signOutUser();
    onOpenAccess();
  };

  const resetParticipantForm = () => {
    setPartMode('new');
    setPartSearch('');
    setPickedStudentId('');
    setPartName('');
    setPartPhone('');
    setPartIntolerances([]);
    setPartInjuries('');
    setPartMethod('BIZUM_P2P');
    setPartPayMode('PAID');
    setPartAmountEur('');
  };

  const handleAddParticipantSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveEvent) return;

    const linked =
      partMode === 'existing'
        ? state.students.find((s) => s.id === pickedStudentId)
        : undefined;

    if (partMode === 'existing' && !linked) {
      toast('Selecciona una persona de la lista.', 'warning');
      return;
    }
    if (partMode === 'new' && (!partName.trim() || !partPhone.trim())) {
      toast('Introduce nombre y WhatsApp de la participante.', 'warning');
      return;
    }

    const parsedEur = partAmountEur.trim() ? Number(partAmountEur.replace(',', '.')) : NaN;
    const customAmountCents =
      Number.isFinite(parsedEur) && parsedEur >= 0 ? Math.round(parsedEur * 100) : undefined;

    addParticipantToEventAdmin(liveEvent.id, {
      existingStudentId: linked?.id,
      fullName: linked ? linked.fullName : partName.trim(),
      phoneE164: linked ? linked.phoneE164 : partPhone.trim(),
      dietaryIntolerances:
        partMode === 'new' ? partIntolerances : linked?.dietaryIntolerances,
      injuries: partMode === 'new' ? partInjuries.trim() : linked?.injuries,
      paymentMethod: partMethod,
      paymentMode: partPayMode,
      amountCents: customAmountCents,
    });

    resetParticipantForm();
    setAddPartOpen(false);
  };

  const handleAddExpenseSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveEvent || !expLabel.trim()) return;
    const numericEur = Number(expAmountEur.replace(',', '.'));
    if (!Number.isFinite(numericEur) || numericEur <= 0) {
      toast('Introduce un importe válido mayor que 0.', 'warning');
      return;
    }
    const cents = Math.round(numericEur * 100);
    const expense: EventExpense = {
      id: `exp-cof-${Date.now()}`,
      label: expLabel.trim(),
      category: expCategory,
      costMode: expCostMode,
      includesOrganizers: false,
      estimatedAmountCents: cents,
      paidAmountCents: expStatus === 'PAID' ? cents : 0,
      paymentStatus: expStatus,
    };
    upsertEventExpense(liveEvent.id, expense);
    setExpLabel('');
    setExpAmountEur('');
    setExpStatus('PAID');
    setExpenseOpen(false);
  };

  const handleDownloadIg = async () => {
    if (!igEvent || !igDataUrl) return;
    setIgSharing(true);
    try {
      const deepLink = getEventDeepLink(igEvent.id);
      const result = await downloadOrShareInstagramCard(
        igDataUrl,
        `shaleta-${igEvent.id}-${igFormat}.png`,
        `${igEvent.title} · Arte y Asana en Shaleta`,
        deepLink
      );
      toast(
        result === 'shared'
          ? 'Tarjeta lista para compartir en Instagram.'
          : 'Imagen descargada y enlace directo copiado.',
        'success'
      );
    } finally {
      setIgSharing(false);
    }
  };

  const handleCopyDeepLink = () => {
    if (!igEvent) return;
    const link = getEventDeepLink(igEvent.id);
    navigator.clipboard?.writeText(link).catch(() => {});
    toast('Enlace directo copiado para tus stories.', 'success');
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      <header className="shrink-0 ios-glass border-b border-sand/60 px-4 pt-3 pb-2.5 flex items-center justify-between gap-2 safe-top z-20">
        <div className="min-w-0">
          <p className="text-[10px] uppercase tracking-[0.16em] text-terracotta-dark font-semibold">
            Cofundadora · Arte y Asana
          </p>
          <p className="font-serif text-[21px] leading-tight text-ink-obsidian truncate">
            {cofounderName}
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <AudioPillButton />
          <button
            type="button"
            onClick={handleSwitchProfile}
            aria-label="Cambiar perfil o cerrar sesión"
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
            className="space-y-4"
          >
            {activeTab === 'events' && (
              <>
                <div className="p-3.5 rounded-2xl bg-terracotta-soft/65 border border-terracotta/25 text-[12px] text-ink-obsidian leading-snug">
                  Espacio compartido exclusivamente para talleres <strong>Arte y Asana</strong>: participantes, cobros, gastos y balance 50/50 con Laura.
                </div>

                {sharedEvents.length === 0 ? (
                  <div className="p-6 rounded-3xl bg-linen-ivory border border-sand text-center space-y-1.5">
                    <p className="font-serif text-[21px] text-ink-obsidian">
                      Sin talleres compartidos
                    </p>
                    <p className="text-[12px] text-ink-stone">
                      Cuando Laura habilite tu acceso en un taller de Arte y Asana aparecerá aquí.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {sharedEvents.map((evt) => {
                      const activeParticipants = evt.participants.filter(
                        (p) => p.rosterStatus !== 'CANCELLED' && p.rosterStatus !== 'TRANSFERRED_OUT'
                      );
                      const checkedInCount = activeParticipants.filter((p) => p.checkedIn).length;
                      const evFin = financeSummary.perEvent.find((x) => x.evt.id === evt.id);

                      return (
                        <article
                          key={evt.id}
                          className="bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card"
                        >
                          <div className="relative aspect-[16/8.5]">
                            <img
                              src={evt.coverImageUrl}
                              alt={evt.title}
                              className="w-full h-full object-cover"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-ink-obsidian/70 via-transparent to-transparent" />
                            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-linen-ivory/90 backdrop-blur text-[10px] font-semibold text-terracotta-dark uppercase tracking-wide">
                              Arte y Asana · 50/50
                            </span>
                            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-ink-obsidian/80 text-linen-ivory text-[11px] font-semibold tabular-nums">
                              {formatEur(evt.priceCents)}
                            </span>
                            <div className="absolute bottom-3 left-3 right-20 text-linen-ivory">
                              <h2 className="font-serif text-[22px] leading-tight line-clamp-1">
                                {evt.title}
                              </h2>
                              <p className="text-[11px] text-linen-logo/90 flex items-center gap-1 tabular-nums">
                                <CalendarDays className="w-3 h-3 shrink-0" />
                                <span>
                                  {formatHumanDateRange(evt.startDate, evt.endDate, lang)} · {evt.startTime}–{evt.endTime}
                                </span>
                              </p>
                            </div>
                          </div>

                          <div className="p-4 space-y-3">
                            <div className="flex items-center justify-between text-[11px] text-ink-stone">
                              <span className="inline-flex items-center gap-1">
                                <MapPin className="w-3.5 h-3.5 text-terracotta shrink-0" />
                                <span className="truncate max-w-[170px]">{evt.location.exactName}</span>
                              </span>
                              <span className="tabular-nums font-semibold text-ink-obsidian">
                                {activeParticipants.length}
                                {evt.maxParticipants ? `/${evt.maxParticipants}` : ''} pax · {checkedInCount} check-in
                              </span>
                            </div>

                            {evFin && (
                              <div className="grid grid-cols-3 gap-2 p-2.5 rounded-2xl bg-linen-canvas border border-sand/70 text-center tabular-nums">
                                <div>
                                  <p className="text-[9.5px] uppercase text-ink-stone">Cobrado</p>
                                  <p className="text-[13px] font-bold text-eucalyptus-deep">
                                    {formatEur(evFin.incomeCents)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[9.5px] uppercase text-ink-stone">Gastos</p>
                                  <p className="text-[13px] font-bold text-ink-obsidian">
                                    {formatEur(evFin.expensesPaidCents + evFin.expensesPendingCents)}
                                  </p>
                                </div>
                                <div>
                                  <p className="text-[9.5px] uppercase text-terracotta-dark">Tu 50%</p>
                                  <p className="text-[13px] font-bold text-terracotta-dark">
                                    {formatEur(evFin.cofounderShareCents)}
                                  </p>
                                </div>
                              </div>
                            )}

                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setSelectedEventId(evt.id)}
                                className="flex-1 py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                              >
                                Participantes y gastos
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setIgFormat('story');
                                  setIgEventId(evt.id);
                                }}
                                aria-label="Generar tarjeta para Instagram"
                                className="px-3.5 py-2.5 rounded-full bg-terracotta-soft border border-terracotta/35 text-terracotta-dark text-[12px] font-semibold inline-flex items-center gap-1.5 active:scale-95"
                              >
                                <Instagram className="w-4 h-4" />
                                <span>IG</span>
                              </button>
                            </div>
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}
              </>
            )}

            {activeTab === 'finance' && (
              <>
                <div>
                  <h1 className="font-serif text-[28px] leading-tight text-ink-obsidian">
                    Finanzas 50/50
                  </h1>
                  <p className="text-[12px] text-ink-stone mt-0.5">
                    Exclusivamente talleres compartidos de Arte y Asana.
                  </p>
                </div>

                {/* Prominent 50/50 Split Cards */}
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="p-4 rounded-3xl bg-terracotta text-linen-ivory shadow-warm space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-linen-ivory/80 font-semibold">
                      50 % Cofundadora
                    </p>
                    <p className="font-serif text-[30px] leading-none tabular-nums">
                      {formatEur(financeSummary.cofounderShareCents)}
                    </p>
                    <p className="text-[11px] text-linen-ivory/85 truncate">{cofounderName}</p>
                  </div>
                  <div className="p-4 rounded-3xl bg-ink-obsidian text-linen-ivory shadow-card space-y-1">
                    <p className="text-[10px] uppercase tracking-[0.14em] text-linen-ivory/75 font-semibold">
                      50 % Laura
                    </p>
                    <p className="font-serif text-[30px] leading-none tabular-nums">
                      {formatEur(financeSummary.lauraShareCents)}
                    </p>
                    <p className="text-[11px] text-linen-ivory/80">Laura Griera</p>
                  </div>
                </div>

                {/* Net Profit Total */}
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between">
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                      Beneficio neto total
                    </p>
                    <p className="text-[11px] text-ink-earth mt-0.5">
                      Ingresos cobrados − gastos totales
                    </p>
                  </div>
                  <p
                    className={`font-serif text-[28px] leading-none tabular-nums ${
                      financeSummary.netProfitCents >= 0 ? 'text-eucalyptus-deep' : 'text-clay'
                    }`}
                  >
                    {formatEur(financeSummary.netProfitCents)}
                  </p>
                </div>

                {/* Income by Payment Method */}
                <section className="space-y-2">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-serif text-[21px] text-ink-obsidian">
                      Ingresos por método
                    </h2>
                    <span className="text-[12px] font-semibold tabular-nums text-eucalyptus-deep">
                      Total: {formatEur(financeSummary.totalIncomeCents)}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-stone uppercase">
                        <Smartphone className="w-3 h-3 text-eucalyptus-deep" />
                        Bizum
                      </span>
                      <p className="text-[17px] font-bold text-ink-obsidian tabular-nums">
                        {formatEur(financeSummary.bizumCents)}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-stone uppercase">
                        <Banknote className="w-3 h-3 text-ochre-deep" />
                        Efectivo
                      </span>
                      <p className="text-[17px] font-bold text-ink-obsidian tabular-nums">
                        {formatEur(financeSummary.cashCents)}
                      </p>
                    </div>
                    <div className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-1">
                      <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-stone uppercase">
                        <Building2 className="w-3 h-3 text-terracotta-dark" />
                        Transf.
                      </span>
                      <p className="text-[17px] font-bold text-ink-obsidian tabular-nums">
                        {formatEur(financeSummary.transferCents)}
                      </p>
                    </div>
                  </div>
                  {financeSummary.pendingBalanceCents > 0 && (
                    <p className="text-[11px] text-ochre-deep bg-ochre-soft/70 border border-ochre/30 rounded-xl px-3 py-2 tabular-nums">
                      Pendiente de cobro de participantes:{' '}
                      <strong>{formatEur(financeSummary.pendingBalanceCents)}</strong>
                    </p>
                  )}
                </section>

                {/* Expenses Paid / Pending */}
                <section className="space-y-2">
                  <h2 className="font-serif text-[21px] text-ink-obsidian">Gastos de talleres</h2>
                  <div className="grid grid-cols-2 gap-2.5">
                    <div className="p-3.5 rounded-2xl bg-eucalyptus-soft/70 border border-eucalyptus/30">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-eucalyptus-deep">
                        Gastos pagados
                      </p>
                      <p className="font-serif text-[24px] text-eucalyptus-deep tabular-nums mt-0.5">
                        {formatEur(financeSummary.paidExpensesCents)}
                      </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-ochre-soft/75 border border-ochre/30">
                      <p className="text-[10px] uppercase tracking-wider font-semibold text-ochre-deep">
                        Gastos pendientes
                      </p>
                      <p className="font-serif text-[24px] text-ochre-deep tabular-nums mt-0.5">
                        {formatEur(financeSummary.pendingExpensesCents)}
                      </p>
                    </div>
                  </div>
                </section>

                {/* Per-event breakdown */}
                <section className="space-y-2">
                  <h2 className="font-serif text-[21px] text-ink-obsidian">Desglose por taller</h2>
                  {financeSummary.perEvent.map((row) => (
                    <button
                      key={row.evt.id}
                      type="button"
                      onClick={() => {
                        setSelectedEventId(row.evt.id);
                        setActiveTab('events');
                      }}
                      className="w-full text-left p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2 active:scale-[0.98]"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                            {row.evt.title}
                          </p>
                          <p className="text-[11px] text-ink-stone tabular-nums">
                            {formatHumanDateRange(row.evt.startDate, row.evt.endDate, lang)}
                          </p>
                        </div>
                        <span className="px-2.5 py-0.5 rounded-full bg-terracotta-soft text-terracotta-dark text-[11px] font-semibold tabular-nums shrink-0">
                          50%: {formatEur(row.cofounderShareCents)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-ink-earth border-t border-sand/60 pt-2 tabular-nums">
                        <span>Ingresos: {formatEur(row.incomeCents)}</span>
                        <span>Gastos: {formatEur(row.expensesPaidCents + row.expensesPendingCents)}</span>
                        <span className="font-semibold text-ink-obsidian">
                          Neto: {formatEur(row.netCents)}
                        </span>
                      </div>
                    </button>
                  ))}
                </section>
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

      {/* Event Management BottomSheet (Participants + Check-in + Payments + Expenses) */}
      <BottomSheet
        open={Boolean(liveEvent)}
        onClose={() => {
          setConfirmingPid(null);
          setSelectedEventId(null);
        }}
        title={liveEvent?.title}
        subtitle={
          liveEvent
            ? `${formatHumanDateRange(liveEvent.startDate, liveEvent.endDate, lang)} · Arte y Asana`
            : undefined
        }
        maxHeightClass="max-h-[92%]"
      >
        {liveEvent && (
          <div className="space-y-5">
            {/* Participants Header */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-[21px] text-ink-obsidian">
                  Participantes ({liveEvent.participants.length})
                </h3>
                <button
                  type="button"
                  onClick={() => {
                    resetParticipantForm();
                    setPartAmountEur(String(Math.round(liveEvent.priceCents / 100)));
                    setAddPartOpen(true);
                  }}
                  className="px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>+ Añadir participante</span>
                </button>
              </div>

              <div className="space-y-2">
                {liveEvent.participants.length === 0 ? (
                  <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
                    Todavía no hay participantes inscritas.
                  </p>
                ) : (
                  liveEvent.participants.map((p) => {
                    const bill = liveEvent.participantBilling[p.id];
                    const needsPayment =
                      (bill && bill.balanceDueCents > 0) ||
                      p.rosterStatus === 'PENDING_VERIFICATION';
                    const isConfirming = confirmingPid === p.id;

                    return (
                      <div
                        key={p.id}
                        className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                              {p.fullName}
                            </p>
                            <div className="flex flex-wrap gap-1 mt-1">
                              {bill && (
                                <span
                                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold tabular-nums ${
                                    bill.paymentStatus === 'PAID' && bill.balanceDueCents === 0
                                      ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                                      : bill.paymentStatus === 'PARTIAL'
                                        ? 'bg-ochre-soft text-ochre-deep'
                                        : 'bg-clay-soft text-clay'
                                  }`}
                                >
                                  {bill.paymentStatus === 'PAID' && bill.balanceDueCents === 0
                                    ? `Pagado (${getMethodLabel(bill.paymentMethod)})`
                                    : bill.paymentStatus === 'PARTIAL'
                                      ? `Señal ${formatEur(bill.depositPaidCents)} · Resto ${formatEur(bill.balanceDueCents)}`
                                      : `Pendiente ${formatEur(bill.balanceDueCents)}`}
                                </span>
                              )}
                              {p.hasInjuryAlert && p.injurySafetyNote && (
                                <span className="inline-flex items-center gap-0.5 px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[10px] font-medium">
                                  <AlertTriangle className="w-2.5 h-2.5" />
                                  {p.injurySafetyNote}
                                </span>
                              )}
                              {p.dietaryIntolerances.map((d) => (
                                <span
                                  key={d}
                                  className="px-2 py-0.5 rounded-full bg-travertine border border-sand text-ink-earth text-[10px]"
                                >
                                  {d}
                                </span>
                              ))}
                              {p.dietaryNotes && (
                                <span className="text-[10px] text-ink-stone italic">
                                  {p.dietaryNotes}
                                </span>
                              )}
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => toggleEventCheckIn(liveEvent.id, p.id)}
                            className={`px-2.5 py-1.5 rounded-full text-[10.5px] font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95 ${
                              p.checkedIn
                                ? 'bg-eucalyptus text-linen-ivory'
                                : 'bg-travertine border border-sand text-ink-earth'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{p.checkedIn ? 'Presente' : 'Check-in'}</span>
                          </button>
                        </div>

                        {needsPayment && !isConfirming && (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmingPid(p.id);
                              setConfirmMethod(bill?.paymentMethod ?? 'BIZUM_P2P');
                            }}
                            className="w-full py-1.5 rounded-full bg-terracotta-soft border border-terracotta/35 text-terracotta-dark text-[11px] font-semibold"
                          >
                            Confirmar pago ({formatEur(bill?.balanceDueCents || liveEvent.priceCents)})
                          </button>
                        )}

                        {isConfirming && (
                          <div className="p-2.5 rounded-xl bg-travertine border border-sand space-y-2">
                            <p className="text-[10.5px] font-semibold text-ink-earth">
                              ¿Cómo ha pagado?
                            </p>
                            <div className="grid grid-cols-3 gap-1.5">
                              {PAYMENT_METHOD_OPTIONS.map((opt) => (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setConfirmMethod(opt.id)}
                                  className={`py-1.5 rounded-lg text-[10.5px] font-semibold border ${
                                    confirmMethod === opt.id
                                      ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                                      : 'bg-linen-ivory text-ink-earth border-sand'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              ))}
                            </div>
                            <div className="flex gap-2">
                              <button
                                type="button"
                                onClick={() => setConfirmingPid(null)}
                                className="flex-1 py-1.5 rounded-full border border-sand bg-linen-ivory text-[11px] font-medium"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  markParticipantBalancePaid(liveEvent.id, p.id, confirmMethod);
                                  setConfirmingPid(null);
                                }}
                                className="flex-1 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold"
                              >
                                Confirmar cobro
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            {/* Expenses Section */}
            <div className="space-y-2.5 pt-2 border-t border-sand/70">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-serif text-[21px] text-ink-obsidian">
                  Gastos del taller
                </h3>
                <button
                  type="button"
                  onClick={() => setExpenseOpen(true)}
                  className="px-3 py-1.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Añadir gasto</span>
                </button>
              </div>
              {liveEvent.expenses.length === 0 ? (
                <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
                  Sin gastos registrados todavía.
                </p>
              ) : (
                <div className="space-y-2">
                  {liveEvent.expenses.map((ex) => {
                    const total = getExpenseTotalCents(liveEvent, ex);
                    const isPaid = ex.paymentStatus === 'PAID';
                    return (
                      <div
                        key={ex.id}
                        className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="text-[12.5px] font-semibold text-ink-obsidian truncate">
                            {ex.label}
                          </p>
                          <p className="text-[11px] text-ink-stone tabular-nums">
                            {formatEur(total)} · {ex.costMode === 'PER_PERSON' ? 'por persona' : 'fijo'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => toggleEventExpensePaid(liveEvent.id, ex.id)}
                          className={`px-3 py-1.5 rounded-full text-[10.5px] font-semibold shrink-0 active:scale-95 ${
                            isPaid
                              ? 'bg-eucalyptus-soft text-eucalyptus-deep border border-eucalyptus/30'
                              : 'bg-ochre-soft text-ochre-deep border border-ochre/35'
                          }`}
                        >
                          {isPaid ? 'Pagado ✓' : 'Marcar pagado'}
                        </button>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Instagram Card Button */}
            <button
              type="button"
              onClick={() => {
                setIgFormat('story');
                setIgEventId(liveEvent.id);
              }}
              className="w-full py-3 rounded-full bg-terracotta-soft border border-terracotta/40 text-terracotta-dark text-[12.5px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
            >
              <Instagram className="w-4 h-4" />
              <span>Generar tarjeta Story / Post para Instagram</span>
            </button>
          </div>
        )}
      </BottomSheet>

      {/* Add Participant Sheet */}
      <BottomSheet
        open={addPartOpen && Boolean(liveEvent)}
        onClose={() => setAddPartOpen(false)}
        title="Añadir participante"
        subtitle={liveEvent?.title}
      >
        <form onSubmit={handleAddParticipantSubmit} className="space-y-3">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            <button
              type="button"
              onClick={() => setPartMode('new')}
              className={`py-2 rounded-lg text-[11px] font-semibold ${
                partMode === 'new' ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
              }`}
            >
              Persona nueva
            </button>
            <button
              type="button"
              onClick={() => setPartMode('existing')}
              className={`py-2 rounded-lg text-[11px] font-semibold ${
                partMode === 'existing' ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
              }`}
            >
              Alumna existente
            </button>
          </div>

          {partMode === 'existing' ? (
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-ink-stone absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={partSearch}
                  onChange={(e) => setPartSearch(e.target.value)}
                  placeholder="Buscar por nombre…"
                  className="w-full rounded-xl bg-linen-ivory border border-sand pl-8 pr-3 py-2 text-[12.5px]"
                />
              </div>
              <div className="max-h-36 overflow-y-auto space-y-1">
                {searchableDirectory.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setPickedStudentId(s.id)}
                    className={`w-full text-left px-3 py-2 rounded-xl border text-[12px] ${
                      pickedStudentId === s.id
                        ? 'bg-terracotta-soft border-terracotta/50 text-ink-obsidian font-semibold'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    {s.fullName}
                  </button>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <input
                required
                type="text"
                value={partName}
                onChange={(e) => setPartName(e.target.value)}
                placeholder="Nombre completo *"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
              <input
                required
                type="tel"
                value={partPhone}
                onChange={(e) => setPartPhone(e.target.value)}
                placeholder="WhatsApp (+34...) *"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
              <div className="space-y-1">
                <p className="text-[11px] font-medium text-ink-stone">Intolerancias</p>
                <div className="flex flex-wrap gap-1.5">
                  {INTOLERANCE_OPTIONS.map((opt) => {
                    const active = partIntolerances.includes(opt);
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setPartIntolerances((curr) =>
                            active ? curr.filter((x) => x !== opt) : [...curr, opt]
                          )
                        }
                        className={`px-2.5 py-1 rounded-full text-[11px] border ${
                          active
                            ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark font-semibold'
                            : 'bg-linen-ivory border-sand text-ink-earth'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>
              <input
                type="text"
                value={partInjuries}
                onChange={(e) => setPartInjuries(e.target.value)}
                placeholder="Lesiones o adaptaciones (opcional)"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px]"
              />
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <p className="text-[11px] font-medium text-ink-stone">Estado del pago</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['PAID', 'Pagado'],
                ['DEPOSIT', 'Señal'],
                ['PENDING', 'Pendiente'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setPartPayMode(id);
                    if (liveEvent) {
                      if (id === 'PAID') {
                        setPartAmountEur(String(Math.round(liveEvent.priceCents / 100)));
                      } else if (id === 'DEPOSIT') {
                        setPartAmountEur(
                          String(
                            Math.round(
                              (liveEvent.depositCents > 0
                                ? liveEvent.depositCents
                                : liveEvent.priceCents / 2) / 100
                            )
                          )
                        );
                      } else {
                        setPartAmountEur('');
                      }
                    }
                  }}
                  className={`py-2 rounded-xl text-[11px] font-semibold border ${
                    partPayMode === id
                      ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                      : 'bg-linen-ivory border-sand text-ink-earth'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-medium text-ink-stone">Método de pago</p>
            <div className="grid grid-cols-3 gap-1.5">
              {PAYMENT_METHOD_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setPartMethod(opt.id)}
                    className={`py-2 rounded-xl text-[11px] font-semibold border flex items-center justify-center gap-1 ${
                      partMethod === opt.id
                        ? 'bg-terracotta-soft border-terracotta text-terracotta-dark'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {partPayMode !== 'PENDING' && (
            <label className="block">
              <span className="text-[11px] font-medium text-ink-stone">
                Importe cobrado (€)
              </span>
              <input
                type="number"
                min={0}
                step="0.5"
                value={partAmountEur}
                onChange={(e) => setPartAmountEur(e.target.value)}
                placeholder="Ej. 45"
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] tabular-nums"
              />
            </label>
          )}

          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Guardar participante
          </button>
        </form>
      </BottomSheet>

      {/* Add Expense Sheet */}
      <BottomSheet
        open={expenseOpen && Boolean(liveEvent)}
        onClose={() => setExpenseOpen(false)}
        title="Añadir gasto"
        subtitle={liveEvent?.title}
      >
        <form onSubmit={handleAddExpenseSubmit} className="space-y-3">
          <input
            required
            type="text"
            value={expLabel}
            onChange={(e) => setExpLabel(e.target.value)}
            placeholder="Concepto (ej. Arcilla y esmaltes) *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={expCategory}
              onChange={(e) => setExpCategory(e.target.value as EventExpense['category'])}
              className="rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[12.5px]"
            >
              {EXPENSE_CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
            <select
              value={expCostMode}
              onChange={(e) => setExpCostMode(e.target.value as 'FIXED' | 'PER_PERSON')}
              className="rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[12.5px]"
            >
              <option value="FIXED">Coste fijo</option>
              <option value="PER_PERSON">Por persona</option>
            </select>
          </div>
          <input
            required
            type="number"
            min={0.5}
            step="0.5"
            value={expAmountEur}
            onChange={(e) => setExpAmountEur(e.target.value)}
            placeholder="Importe (€) *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums"
          />
          <div className="grid grid-cols-2 gap-2">
            {([
              ['PAID', 'Ya pagado'],
              ['PENDING', 'Pendiente'],
            ] as const).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => setExpStatus(st)}
                className={`py-2 rounded-xl text-[11.5px] font-semibold border ${
                  expStatus === st
                    ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                    : 'bg-linen-ivory border-sand text-ink-earth'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Guardar gasto
          </button>
        </form>
      </BottomSheet>

      {/* Instagram Story / Post Sheet */}
      <BottomSheet
        open={Boolean(igEvent)}
        onClose={() => setIgEventId(null)}
        title="Tarjeta para Instagram"
        subtitle={igEvent?.title}
        maxHeightClass="max-h-[92%]"
      >
        {igEvent && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
              {([
                ['story', 'Story (9:16)'],
                ['post', 'Post (1:1)'],
              ] as const).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setIgFormat(fmt)}
                  className={`py-2 rounded-lg text-[11.5px] font-semibold ${
                    igFormat === fmt
                      ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                      : 'text-ink-stone'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-linen-canvas border border-sand p-2 flex items-center justify-center min-h-[240px]">
              {igLoading || !igDataUrl ? (
                <div className="w-7 h-7 rounded-full border-2 border-sand border-t-terracotta animate-spin" />
              ) : (
                <img
                  src={igDataUrl}
                  alt={`Vista previa ${igFormat}`}
                  className={`rounded-xl shadow-card object-contain ${
                    igFormat === 'story' ? 'max-h-[360px]' : 'max-h-[300px]'
                  }`}
                />
              )}
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                disabled={!igDataUrl || igSharing}
                onClick={handleDownloadIg}
                className="flex-1 py-3 rounded-full bg-terracotta text-linen-ivory text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45 active:scale-[0.98]"
              >
                {igSharing ? (
                  <span>Preparando…</span>
                ) : (
                  <>
                    <Share2 className="w-4 h-4" />
                    <Download className="w-3.5 h-3.5" />
                    <span>Descargar / Compartir</span>
                  </>
                )}
              </button>
            </div>

            <button
              type="button"
              onClick={handleCopyDeepLink}
              className="w-full py-2.5 rounded-full bg-linen-ivory border border-sand text-ink-obsidian text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <Copy className="w-3.5 h-3.5 text-terracotta" />
              <span>Copiar enlace directo para sticker de enlace</span>
            </button>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
