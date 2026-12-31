import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Banknote,
  Building2,
  Camera,
  ChevronLeft,
  ChevronRight,
  CloudRain,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Home,
  Link2,
  MapPin,
  MessageCircle,
  Plus,
  RotateCcw,
  Share2,
  Smartphone,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { calculateEventFinancials, formatEur } from '../../domain/financeMath';
import {
  formatHumanDate,
  formatHumanDateRange,
  formatMonthYearLabel,
  formatWeekdayLong,
  getSundaysInMonth,
  getUpcomingPollMonthKey,
  isSunday,
  nearestSunday,
  shiftYearMonth,
} from '../../domain/dateUtils';
import {
  downloadOrShareInstagramCard,
  generateInstagramCardDataUrl,
  getEventDeepLink,
} from '../../domain/instagramCard';
import { buildWhatsAppUrl } from '../../domain/quotaRules';
import type { EventExpense, PaymentMethod, RetreatHouse, StudioEvent } from '../../types/domain';
import { BottomSheet } from '../../components/shell/BottomSheet';

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  BIZUM_P2P: 'Bizum',
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia',
};

const INTOLERANCE_OPTIONS = [
  'Sin gluten',
  'Sin lactosa',
  'Vegana',
  'Vegetariana',
  'Frutos secos',
  'Fructosa',
];

function computeEventMethodTotals(evt: StudioEvent): Record<PaymentMethod, number> {
  const totals: Record<PaymentMethod, number> = {
    BIZUM_P2P: 0,
    CASH: 0,
    BANK_TRANSFER: 0,
  };
  for (const b of Object.values(evt.participantBilling)) {
    if (!b || b.transferredOut) continue;
    const netPaid = Math.max(0, b.depositPaidCents + b.balancePaidCents - b.refundedCents);
    if (netPaid <= 0) continue;
    const m = b.paymentMethod ?? 'BIZUM_P2P';
    totals[m] += netPaid;
  }
  return totals;
}

export const AdminEventsView: React.FC = () => {
  const {
    state,
    upsertEvent,
    duplicateEvent,
    upsertRetreatHouse,
    deleteRetreatHouse,
    updateEventFinancialsConfig,
    upsertEventExpense,
    deleteEventExpense,
    toggleEventExpensePaid,
    assignParticipantRoom,
    markParticipantBalancePaid,
    addParticipantToEventAdmin,
    requestSundayMandatoryPayment,
    cancelSundayWithRefunds,
    createMonthlySundayPoll,
    setArteCofounderAccess,
    upsertScheduleItem,
    deleteScheduleItem,
    transferSundaySpotAdmin,
    cancelSundayEventAdmin,
    updateInquiryStatus,
    toast,
  } = useAppState();

  const [sub, setSub] = useState<'retreats' | 'sundays' | 'arte' | 'private'>('retreats');
  const [retreatView, setRetreatView] = useState<'list' | 'houses'>('list');
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'finance' | 'people' | 'schedule' | 'canva'>(
    'finance'
  );

  // Target headcount slider for break-even / suggested price
  const [simPax, setSimPax] = useState(10);

  // Inline payment method per participant id
  const [participantPayMethods, setParticipantPayMethods] = useState<Record<string, PaymentMethod>>(
    {}
  );

  // Add Participant Sheet state
  const [addPartEventId, setAddPartEventId] = useState<string | null>(null);
  const [apSource, setApSource] = useState<'REGISTERED' | 'NEW'>('REGISTERED');
  const [apStuQuery, setApStuQuery] = useState('');
  const [apStuId, setApStuId] = useState('');
  const [apName, setApName] = useState('');
  const [apPhone, setApPhone] = useState('+346');
  const [apIntolerances, setApIntolerances] = useState<string[]>([]);
  const [apInjuries, setApInjuries] = useState('');
  const [apMethod, setApMethod] = useState<PaymentMethod>('BIZUM_P2P');
  const [apMode, setApMode] = useState<'PAID' | 'DEPOSIT' | 'PENDING' | 'INTERESTED'>('PAID');
  const [apAmountEur, setApAmountEur] = useState('');

  // Instagram Share Card Sheet state
  const [igEventId, setIgEventId] = useState<string | null>(null);
  const [igFormat, setIgFormat] = useState<'story' | 'post'>('story');
  const [igPreviewUrl, setIgPreviewUrl] = useState<string>('');
  const [igLoading, setIgLoading] = useState(false);

  // Arte y Asana Cofounder local drafts
  const [cfEnabled, setCfEnabled] = useState(false);
  const [cfName, setCfName] = useState('');
  const [cfEmail, setCfEmail] = useState('');

  // Add expense form
  const [expLabel, setExpLabel] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expMode, setExpMode] = useState<'FIXED' | 'PER_PERSON'>('FIXED');
  const [expIncOrg, setExpIncOrg] = useState(false);

  // Add schedule item form
  const [scDay, setScDay] = useState('Sábado');
  const [scStart, setScStart] = useState('17:00');
  const [scTitle, setScTitle] = useState('');

  // House form
  const [houseSheetOpen, setHouseSheetOpen] = useState(false);
  const [hName, setHName] = useState('');
  const [hRegion, setHRegion] = useState('');
  const [hModel, setHModel] = useState<'WHOLE_HOUSE' | 'PER_PERSON'>('WHOLE_HOUSE');
  const [hTotal, setHTotal] = useState('1200');
  const [hPerPax, setHPerPax] = useState('75');
  const [hOrgPays, setHOrgPays] = useState(false);
  const [hCap, setHCap] = useState('14');

  // New event form (default to real upcoming Sunday)
  const [newEvtOpen, setNewEvtOpen] = useState(false);
  const [neKind, setNeKind] = useState<
    'RETREAT' | 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS' | 'ARTE_Y_ASANA'
  >('SUNDAY_INDOOR');
  const [neTitle, setNeTitle] = useState('');
  const [neDate, setNeDate] = useState(() => nearestSunday(new Date().toISOString().slice(0, 10)));
  const [nePrice, setNePrice] = useState('18');
  const [neDeposit, setNeDeposit] = useState('0');
  const [neLocation, setNeLocation] = useState('Espai Shaleta · Mollet del Vallès');
  const [neCoverUrl, setNeCoverUrl] = useState('');

  // Edit existing event fields
  const [edTitle, setEdTitle] = useState('');
  const [edStartDate, setEdStartDate] = useState('');
  const [edEndDate, setEdEndDate] = useState('');
  const [edStartTime, setEdStartTime] = useState('');
  const [edEndTime, setEdEndTime] = useState('');
  const [edLocationName, setEdLocationName] = useState('');
  const [edCoverUrl, setEdCoverUrl] = useState('');

  // Sunday cancel confirmation sheet
  const [sundayCancelTarget, setSundayCancelTarget] = useState<StudioEvent | null>(null);

  // Monthly Sunday poll manager & creator state
  const [pollAdminMonth, setPollAdminMonth] = useState<string>(() => getUpcomingPollMonthKey());
  const [pollSheetOpen, setPollSheetOpen] = useState(false);
  const [pollDraftMonth, setPollDraftMonth] = useState<string>(() => getUpcomingPollMonthKey());
  const [pollDraftRows, setPollDraftRows] = useState<
    { dateKey: string; enabled: boolean; kind: 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS' }[]
  >([]);
  const [pollNotifyStudents, setPollNotifyStudents] = useState(true);

  // Private inquiry quotes
  const [inquiryQuotes, setInquiryQuotes] = useState<Record<string, string>>({});

  // Transfer spot modal
  const [transferModal, setTransferModal] = useState<{
    eventId: string;
    pid: string;
    fromName: string;
  } | null>(null);
  const [trName, setTrName] = useState('');
  const [trPhone, setTrPhone] = useState('+346');

  // Canva edit state
  const [canvaTitle, setCanvaTitle] = useState('');
  const [canvaUrl, setCanvaUrl] = useState('');

  const compressEventPhoto = (file: File, onDone: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDone(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  const activeEvent = useMemo(
    () => state.events.find((e) => e.id === activeEventId) ?? null,
    [state.events, activeEventId]
  );

  const addPartEvent = useMemo(
    () => state.events.find((e) => e.id === addPartEventId) ?? null,
    [state.events, addPartEventId]
  );

  const igEvent = useMemo(
    () => state.events.find((e) => e.id === igEventId) ?? null,
    [state.events, igEventId]
  );

  const filteredRegisteredStudents = useMemo(() => {
    const q = apStuQuery.trim().toLowerCase();
    return state.students.filter((s) => {
      if (!q) return true;
      return (
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phoneE164.toLowerCase().includes(q)
      );
    });
  }, [state.students, apStuQuery]);

  // Generate Instagram canvas preview whenever modal opens or format changes
  useEffect(() => {
    if (!igEvent) {
      setIgPreviewUrl('');
      return;
    }
    let cancelled = false;
    setIgLoading(true);
    const maxCap = igEvent.maxParticipants ?? 20;
    const freeSpots = Math.max(0, maxCap - igEvent.confirmedCount);
    const spotsLabel =
      igEvent.maxParticipants === null
        ? `${igEvent.confirmedCount} plazas confirmadas`
        : freeSpots === 0
          ? 'Plazas completas'
          : `${freeSpots} ${freeSpots === 1 ? 'plaza libre' : 'plazas libres'}`;
    const subtitle =
      igEvent.kind === 'RETREAT'
        ? 'Retiro de Yoga · La Shaleta'
        : igEvent.kind === 'ARTE_Y_ASANA'
          ? 'Taller Arte y Asana'
          : igEvent.kind === 'SUNDAY_GALLECS'
            ? 'Domingo en Gallecs'
            : 'Domingo en Sala Shaleta';
    generateInstagramCardDataUrl({
      title: igEvent.title,
      subtitle,
      dateLabel: `${formatHumanDateRange(igEvent.startDate, igEvent.endDate)} · ${igEvent.startTime}`,
      locationLabel: igEvent.location.publicArea || igEvent.location.exactName,
      spotsLabel,
      priceLabel: formatEur(igEvent.priceCents),
      coverImageUrl: igEvent.coverImageUrl,
      format: igFormat,
    })
      .then((url) => {
        if (!cancelled) {
          setIgPreviewUrl(url);
          setIgLoading(false);
        }
      })
      .catch(() => {
        if (!cancelled) setIgLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [igEvent, igFormat]);

  const openDetail = (evt: StudioEvent) => {
    setActiveEventId(evt.id);
    setDetailTab('finance');
    setCanvaTitle(evt.canvaAsset?.title ?? '');
    setCanvaUrl(evt.canvaAsset?.url ?? '');
    setEdTitle(evt.title);
    setEdStartDate(evt.startDate);
    setEdEndDate(evt.endDate);
    setEdStartTime(evt.startTime);
    setEdEndTime(evt.endTime);
    setEdLocationName(evt.location.exactName);
    setEdCoverUrl(evt.coverImageUrl);
    setCfEnabled(Boolean(evt.cofounderAccessEnabled));
    setCfName(evt.cofounderName ?? '');
    setCfEmail(evt.cofounderEmail ?? state.settings.cofounderEmail ?? '');
    setSimPax(evt.maxParticipants ? Math.min(10, evt.maxParticipants) : 10);
  };

  const openAddParticipantSheet = (evt: StudioEvent) => {
    setAddPartEventId(evt.id);
    setApSource('REGISTERED');
    setApStuQuery('');
    setApStuId(state.students[0]?.id ?? '');
    setApName('');
    setApPhone('+346');
    setApIntolerances([]);
    setApInjuries('');
    setApMethod('BIZUM_P2P');
    setApMode('PAID');
    setApAmountEur(String(evt.priceCents / 100));
  };

  const openInstagramSheet = (evt: StudioEvent) => {
    setIgFormat('story');
    setIgEventId(evt.id);
  };

  const handleCopyDeepLink = async (evtId: string) => {
    const link = getEventDeepLink(evtId);
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(link);
      } else {
        const ta = document.createElement('textarea');
        ta.value = link;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      toast('Enlace directo copiado al portapapeles.', 'success');
    } catch {
      toast(`Enlace: ${link}`, 'calm');
    }
  };

  const handleSubmitAddParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!addPartEvent) return;
    const isSundayEvt =
      addPartEvent.kind === 'SUNDAY_INDOOR' || addPartEvent.kind === 'SUNDAY_GALLECS';
    const effectiveMode = !isSundayEvt && apMode === 'INTERESTED' ? 'PENDING' : apMode;
    const amountCents =
      effectiveMode === 'PAID' || effectiveMode === 'DEPOSIT'
        ? Math.max(0, Math.round((Number(apAmountEur.replace(',', '.')) || 0) * 100))
        : 0;

    if (apSource === 'REGISTERED') {
      const stu = state.students.find((s) => s.id === apStuId);
      if (!stu) return;
      addParticipantToEventAdmin(addPartEvent.id, {
        existingStudentId: stu.id,
        fullName: stu.fullName,
        phoneE164: stu.phoneE164,
        dietaryIntolerances: stu.dietaryIntolerances,
        dietaryNotes: stu.dietaryNotes,
        injuries: stu.injuries,
        paymentMethod: apMethod,
        paymentMode: effectiveMode,
        amountCents,
      });
    } else {
      if (!apName.trim()) return;
      addParticipantToEventAdmin(addPartEvent.id, {
        fullName: apName.trim(),
        phoneE164: apPhone.trim(),
        dietaryIntolerances: apIntolerances,
        injuries: apInjuries.trim(),
        paymentMethod: apMethod,
        paymentMode: effectiveMode,
        amountCents,
      });
    }
    setAddPartEventId(null);
  };

  const retreats = state.events.filter((e) => e.kind === 'RETREAT');
  const sundays = state.events
    .filter((e) => e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS')
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const artes = state.events.filter((e) => e.kind === 'ARTE_Y_ASANA');

  const activeSundayByDate = useMemo(() => {
    const map = new Map<string, StudioEvent>();
    for (const s of sundays) {
      if (s.status !== 'CANCELLED') {
        map.set(s.startDate, s);
      }
    }
    return map;
  }, [sundays]);

  const buildPollDraftForMonth = (ym: string) => {
    return getSundaysInMonth(ym).map((dateKey, idx) => {
      const existing = activeSundayByDate.get(dateKey);
      return {
        dateKey,
        enabled: !existing,
        kind: existing
          ? (existing.kind as 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS')
          : idx % 2 === 0
            ? ('SUNDAY_INDOOR' as const)
            : ('SUNDAY_GALLECS' as const),
      };
    });
  };

  const openPollCreatorSheet = () => {
    const currentMonthSundays = getSundaysInMonth(pollAdminMonth);
    const hasUnpublished = currentMonthSundays.some((d) => !activeSundayByDate.has(d));
    const targetMonth = hasUnpublished ? pollAdminMonth : shiftYearMonth(pollAdminMonth, 1);
    setPollDraftMonth(targetMonth);
    setPollDraftRows(buildPollDraftForMonth(targetMonth));
    setPollNotifyStudents(true);
    setPollSheetOpen(true);
  };

  const handleChangeDraftPollMonth = (nextYm: string) => {
    setPollDraftMonth(nextYm);
    setPollDraftRows(buildPollDraftForMonth(nextYm));
  };

  const handleSubmitMonthlyPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createMonthlySundayPoll({
      yearMonth: pollDraftMonth,
      sundayConfigs: pollDraftRows.map((row) => ({
        dateKey: row.dateKey,
        kind: row.kind,
        enabled: row.enabled && !activeSundayByDate.has(row.dateKey),
        priceCents: row.kind === 'SUNDAY_INDOOR' ? 2000 : 1500,
      })),
      notifyStudents: pollNotifyStudents,
    });
    setPollAdminMonth(pollDraftMonth);
    if (created >= 0) {
      setPollSheetOpen(false);
    }
  };

  const handleCopyWhatsAppPoll = async () => {
    const monthLabel = formatMonthYearLabel(pollAdminMonth, 'es');
    const monthSunEvents = sundays.filter(
      (s) => s.startDate.startsWith(pollAdminMonth) && s.status !== 'CANCELLED'
    );
    const lines = monthSunEvents.map((s) => {
      const paid = s.participants.filter(
        (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'PENDING_VERIFICATION'
      ).length;
      const enc = s.participants.filter((p) => p.rosterStatus === 'INTERESTED').length;
      const venue = s.kind === 'SUNDAY_INDOOR' ? 'Sala' : 'Gallecs';
      return `• ${formatHumanDate(s.startDate, 'es')} · ${venue} (${s.startTime}) — ${paid + enc}/${s.minParticipants}`;
    });
    const appLink = typeof window !== 'undefined' ? window.location.origin : '';
    const text = [
      `🌿 *Encuesta de Domingos · ${monthLabel} (Shaleta)*`,
      lines.length > 0 ? lines.join('\n') : 'Próximamente publicaremos las fechas.',
      '',
      'Vota los domingos que te van bien (mínimo 7 personas para confirmar).',
      appLink ? `👉 ${appLink}` : '',
    ]
      .filter(Boolean)
      .join('\n');

    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const ta = document.createElement('textarea');
        ta.value = text;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      toast('Texto de encuesta copiado para WhatsApp.', 'success');
    } catch {
      toast('No se pudo copiar automáticamente.', 'warning');
    }
  };

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!neTitle.trim()) return;
    const priceCents = Math.max(0, Math.round((Number(nePrice) || 0) * 100));
    const depositCents = Math.max(0, Math.round((Number(neDeposit) || 0) * 100));
    const coverByKind: Record<typeof neKind, string> = {
      RETREAT: '/images/retreat-masia.jpg',
      SUNDAY_INDOOR: '/images/sunday-sala.jpg',
      SUNDAY_GALLECS: '/images/gallecs-outdoor.jpg',
      ARTE_Y_ASANA: '/images/arte-y-asana.jpg',
    };
    const isSundayEvt = neKind === 'SUNDAY_INDOOR' || neKind === 'SUNDAY_GALLECS';
    const newEvt: StudioEvent = {
      id: `evt-${Date.now()}`,
      kind: neKind,
      title: neTitle.trim(),
      summary: `${neTitle.trim()} con Laura Griera.`,
      description: `Experiencia diseñada con calma en ${neLocation.trim() || 'Shaleta'}.`,
      coverImageUrl: neCoverUrl || coverByKind[neKind],
      startDate: neDate,
      endDate: neDate,
      accountingMonth: neDate.slice(0, 7),
      startTime: isSundayEvt ? '10:00' : '17:00',
      endTime: isSundayEvt ? '11:30' : '20:00',
      nights: neKind === 'RETREAT' ? 2 : 0,
      status: 'OPEN',
      isPublic: true,
      location: {
        publicArea: neLocation.trim() || 'Mollet del Vallès',
        exactName: neLocation.trim() || 'Espai Shaleta',
        address: neLocation.trim() || 'Mollet del Vallès',
        googleMapsUrl: `https://maps.google.com/?q=${encodeURIComponent(neLocation.trim() || 'Mollet del Vallès')}`,
        accessNotes: '',
      },
      locationVisibility: 'PUBLIC',
      minParticipants: isSundayEvt ? 7 : 6,
      maxParticipants: neKind === 'SUNDAY_GALLECS' ? 20 : 14,
      confirmedCount: 0,
      pendingVerificationCount: 0,
      occupiedCount: 0,
      cancellationPolicy: isSundayEvt ? 'NO_CANCELLATION' : 'NON_REFUNDABLE_DEPOSIT',
      rainAlertTriggered: false,
      priceCents,
      depositCents: neKind === 'RETREAT' || neKind === 'ARTE_Y_ASANA' ? depositCents : 0,
      targetMinProfitCents: neKind === 'RETREAT' ? 30000 : 15000,
      roomCostCents: neKind === 'SUNDAY_INDOOR' ? state.settings.hourlyRoomCostCents : 0,
      organizersCount: 1,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: neKind === 'ARTE_Y_ASANA' ? 'PERCENT' : 'NONE',
      collaboratorValue: neKind === 'ARTE_Y_ASANA' ? 50 : 0,
      expenses: [],
      rooms: [],
      scheduleItems: [],
      participants: [],
      participantBilling: {},
      assignedCoachIds: [],
      coachNames: ['Laura Griera'],
      createdAt: new Date().toISOString(),
    };
    upsertEvent(newEvt);
    setNeTitle('');
    setNewEvtOpen(false);
    setSub(neKind === 'RETREAT' ? 'retreats' : neKind === 'ARTE_Y_ASANA' ? 'arte' : 'sundays');
  };

  const handleSaveHouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hName.trim()) return;
    const house: RetreatHouse = {
      id: `house-${Date.now()}`,
      name: hName.trim(),
      region: hRegion.trim() || 'Catalunya',
      address: hRegion.trim() || 'Catalunya',
      googleMapsUrl: 'https://maps.google.com/?q=Catalunya',
      contactName: 'Contacto',
      contactPhoneE164: '+34600000000',
      pricingModel: hModel,
      wholeHouseTotalCents: hModel === 'WHOLE_HOUSE' ? Math.round(Number(hTotal) * 100) : 0,
      ratePerPersonCents: hModel === 'PER_PERSON' ? Math.round(Number(hPerPax) * 100) : 0,
      rateUnit: 'PER_NIGHT',
      organizersPayPerPerson: hOrgPays,
      maxCapacity: Number(hCap) || 12,
      rooms: [
        {
          roomId: `rm-${Date.now()}-1`,
          label: 'Hab. Principal',
          capacity: 4,
          bedConfig: '4 individuales',
          hasPrivateBath: true,
          supplementCents: 0,
        },
      ],
      notes: '',
      imageUrl: '/images/retreat-masia.jpg',
    };
    upsertRetreatHouse(house);
    setHName('');
    setHRegion('');
    setHouseSheetOpen(false);
  };

  const getParticipantPayMethod = (pid: string): PaymentMethod =>
    participantPayMethods[pid] ?? 'BIZUM_P2P';

  const renderMethodBreakdownCard = (evt: StudioEvent) => {
    const totals = computeEventMethodTotals(evt);
    const total = totals.BIZUM_P2P + totals.CASH + totals.BANK_TRANSFER;
    return (
      <div className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-2">
        <div className="flex items-center justify-between">
          <p className="text-[10px] uppercase tracking-wider font-semibold text-ink-stone">
            Cobros por método
          </p>
          <span className="text-[11px] font-bold text-eucalyptus-deep tabular-nums">
            {formatEur(total)}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-1.5 text-center">
          <div className="p-2 rounded-xl bg-terracotta-soft/55 border border-terracotta/25">
            <p className="text-[9px] font-semibold text-terracotta-dark inline-flex items-center gap-0.5">
              <Smartphone className="w-2.5 h-2.5" />
              <span>Bizum</span>
            </p>
            <p className="text-[12px] font-bold tabular-nums text-ink-obsidian mt-0.5">
              {formatEur(totals.BIZUM_P2P)}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-eucalyptus-soft/65 border border-eucalyptus/25">
            <p className="text-[9px] font-semibold text-eucalyptus-deep inline-flex items-center gap-0.5">
              <Banknote className="w-2.5 h-2.5" />
              <span>Efectivo</span>
            </p>
            <p className="text-[12px] font-bold tabular-nums text-ink-obsidian mt-0.5">
              {formatEur(totals.CASH)}
            </p>
          </div>
          <div className="p-2 rounded-xl bg-travertine border border-sand">
            <p className="text-[9px] font-semibold text-ink-earth inline-flex items-center gap-0.5">
              <Building2 className="w-2.5 h-2.5" />
              <span>Transf.</span>
            </p>
            <p className="text-[12px] font-bold tabular-nums text-ink-obsidian mt-0.5">
              {formatEur(totals.BANK_TRANSFER)}
            </p>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation pills + New Event CTA */}
      <div className="flex items-center gap-2">
        <div className="flex-1 flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {([
            ['retreats', 'Retiros'],
            ['sundays', 'Domingos'],
            ['arte', 'Arte y Asana'],
            ['private', `Privados (${state.inquiries.filter((i) => i.status === 'NEW').length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSub(id)}
              className={`shrink-0 px-3 py-2 rounded-full text-[11px] font-semibold border transition-colors ${
                sub === id
                  ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                  : 'bg-linen-ivory border-sand text-ink-earth'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setNewEvtOpen(true)}
          aria-label="Nuevo evento"
          className="shrink-0 w-9 h-9 rounded-full bg-terracotta text-linen-ivory flex items-center justify-center shadow-card active:scale-95"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {sub === 'retreats' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
            <button
              type="button"
              onClick={() => setRetreatView('list')}
              className={`py-2 rounded-xl text-[11px] font-semibold ${
                retreatView === 'list' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
              }`}
            >
              Mis Retiros
            </button>
            <button
              type="button"
              onClick={() => setRetreatView('houses')}
              className={`py-2 rounded-xl text-[11px] font-semibold ${
                retreatView === 'houses' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
              }`}
            >
              Catálogo Casas ({state.houses.length})
            </button>
          </div>

          {retreatView === 'list' ? (
            retreats.map((evt) => {
              const fin = calculateEventFinancials(evt);
              return (
                <div
                  key={evt.id}
                  className="bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card"
                >
                  <button
                    type="button"
                    onClick={() => openDetail(evt)}
                    className="w-full text-left active:scale-[0.99]"
                  >
                    <img
                      src={evt.coverImageUrl}
                      alt={evt.title}
                      className="w-full aspect-[16/8] object-cover"
                    />
                    <div className="p-4 pb-3 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="font-serif text-[21px] leading-tight text-ink-obsidian">
                          {evt.title}
                        </h3>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                            fin.health === 'GREEN'
                              ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                              : fin.health === 'AMBER'
                                ? 'bg-ochre-soft text-ochre-deep'
                                : 'bg-clay-soft text-clay'
                          }`}
                        >
                          {fin.health === 'GREEN' ? '≥300€ neto' : formatEur(fin.projectedOwnerProfitCents)}
                        </span>
                      </div>
                      <div className="grid grid-cols-3 gap-2 text-center pt-1">
                        <div className="p-2 rounded-xl bg-travertine">
                          <p className="text-[9px] uppercase text-ink-stone">Plazas</p>
                          <p className="text-[13px] font-bold tabular-nums">
                            {evt.participants.length}/{evt.maxParticipants}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-travertine">
                          <p className="text-[9px] uppercase text-ink-stone">Cubrir gastos</p>
                          <p className="text-[13px] font-bold tabular-nums">
                            {fin.breakEvenCostsPax ?? '∞'} px
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-travertine">
                          <p className="text-[9px] uppercase text-ink-stone">+300€ neto</p>
                          <p className="text-[13px] font-bold tabular-nums">
                            {fin.breakEvenMinProfitPax ?? '∞'} px
                          </p>
                        </div>
                      </div>
                    </div>
                  </button>
                  <div className="px-4 pb-3.5 flex gap-2">
                    <button
                      type="button"
                      onClick={() => openAddParticipantSheet(evt)}
                      className="flex-1 py-2 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <UserPlus className="w-3.5 h-3.5" />
                      <span>+ Participante</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openInstagramSheet(evt)}
                      className="px-3.5 py-2 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Instagram</span>
                    </button>
                  </div>
                </div>
              );
            })
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setHouseSheetOpen(true)}
                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir casa rural / masía</span>
              </button>
              {state.houses.map((h) => (
                <div
                  key={h.id}
                  className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                        <Home className="w-3.5 h-3.5 text-terracotta" />
                        <span>{h.name}</span>
                      </p>
                      <p className="text-[11px] text-ink-stone">
                        {h.region} · máx. {h.maxCapacity} px
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteRetreatHouse(h.id)}
                      aria-label="Eliminar casa"
                      className="p-1.5 text-ink-stone hover:text-clay"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[12px] pt-1 border-t border-sand/60">
                    <span className="px-2 py-0.5 rounded-full bg-travertine text-ink-earth text-[10px] font-semibold">
                      {h.pricingModel === 'WHOLE_HOUSE' ? 'Casa entera (fijo)' : 'Precio / persona'}
                    </span>
                    <span className="font-bold tabular-nums text-ink-obsidian">
                      {h.pricingModel === 'WHOLE_HOUSE'
                        ? formatEur(h.wholeHouseTotalCents)
                        : `${formatEur(h.ratePerPersonCents)}/px·noche`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sub === 'sundays' && (
        <div className="space-y-3">
          {/* Monthly Sunday Poll Overview & Creator Card */}
          <div className="p-4 rounded-3xl bg-gradient-to-br from-terracotta-soft/75 via-linen-ivory to-ochre-soft/50 border border-terracotta/30 shadow-card space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <span className="text-[10px] uppercase tracking-wider font-bold text-terracotta-dark">
                  Gestión de encuesta
                </span>
                <h2 className="font-serif text-[22px] leading-tight text-ink-obsidian">
                  Encuesta mensual de Domingos
                </h2>
              </div>
              <div className="flex items-center gap-1 shrink-0 pt-0.5">
                <button
                  type="button"
                  aria-label="Mes anterior encuesta"
                  onClick={() => setPollAdminMonth((m) => shiftYearMonth(m, -1))}
                  className="w-7 h-7 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-[11px] font-semibold text-ink-obsidian px-1 whitespace-nowrap">
                  {formatMonthYearLabel(pollAdminMonth, 'es')}
                </span>
                <button
                  type="button"
                  aria-label="Mes siguiente encuesta"
                  onClick={() => setPollAdminMonth((m) => shiftYearMonth(m, 1))}
                  className="w-7 h-7 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Compact tally of EVERY real Sunday in pollAdminMonth */}
            <div className="divide-y divide-sand/60 rounded-2xl bg-linen-ivory/90 border border-sand/80 overflow-hidden">
              {getSundaysInMonth(pollAdminMonth).map((dateKey) => {
                const evt = sundays.find((s) => s.startDate === dateKey);
                if (!evt) {
                  return (
                    <div
                      key={dateKey}
                      className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]"
                    >
                      <span className="font-medium text-ink-stone tabular-nums">
                        {formatHumanDate(dateKey, 'es')}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-travertine text-ink-stone text-[10px] font-semibold">
                        Sin publicar
                      </span>
                    </div>
                  );
                }
                const paid = evt.participants.filter(
                  (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'PENDING_VERIFICATION'
                ).length;
                const enc = evt.participants.filter((p) => p.rosterStatus === 'INTERESTED').length;
                const total = paid + enc;
                const ok = total >= evt.minParticipants || evt.status === 'QUORUM_MET';
                return (
                  <div
                    key={dateKey}
                    className="px-3 py-2 flex items-center justify-between gap-2 text-[11.5px]"
                  >
                    <div className="min-w-0 flex items-center gap-1.5">
                      <span className="font-semibold text-ink-obsidian tabular-nums shrink-0">
                        {formatHumanDate(dateKey, 'es')}
                      </span>
                      <span className="text-[10px] text-ink-stone truncate">
                        · {evt.kind === 'SUNDAY_INDOOR' ? 'Sala' : 'Gallecs'}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-[10.5px] text-ink-earth tabular-nums">
                        {paid} pag + {enc} enc / {evt.minParticipants}
                      </span>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                          evt.status === 'CANCELLED'
                            ? 'bg-clay-soft text-clay'
                            : ok
                              ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                              : 'bg-ochre-soft text-ochre-deep'
                        }`}
                      >
                        {evt.status === 'CANCELLED' ? 'Cancelado' : ok ? '≥7 ✓' : 'Abierta'}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="flex flex-col gap-2 sm:flex-row">
              <button
                type="button"
                onClick={openPollCreatorSheet}
                className="flex-1 py-2.5 px-3 rounded-full bg-terracotta text-linen-ivory text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 shadow-warm active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Crear / publicar encuesta del mes</span>
              </button>
              <button
                type="button"
                onClick={handleCopyWhatsAppPoll}
                className="py-2.5 px-3.5 rounded-full bg-linen-ivory border border-sand text-ink-obsidian text-[11.5px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <Copy className="w-3.5 h-3.5 text-eucalyptus-deep" />
                <span>Copiar texto para WhatsApp</span>
              </button>
            </div>
          </div>

          {sundays.map((evt) => {
            const fin = calculateEventFinancials(evt);
            const confirmedPaidCount = evt.participants.filter(
              (p) => p.rosterStatus === 'CONFIRMED'
            ).length;
            const interestedCount = evt.participants.filter(
              (p) => p.rosterStatus === 'INTERESTED'
            ).length;
            const totalPollAndConfirmed = confirmedPaidCount + interestedCount;
            const quorumReachedForPayment =
              totalPollAndConfirmed >= evt.minParticipants ||
              confirmedPaidCount >= evt.minParticipants;
            const progressPct = Math.min(
              100,
              Math.round((totalPollAndConfirmed / Math.max(1, evt.minParticipants)) * 100)
            );
            const refundPendingList = evt.participants.filter((p) => p.refundPending);

            return (
              <div
                key={evt.id}
                className="p-4 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                      {evt.kind === 'SUNDAY_INDOOR' ? 'Sala (7–14 px)' : 'Gallecs (mín. 7 px)'}
                    </span>
                    <h3 className="font-serif text-[21px] leading-tight text-ink-obsidian">
                      {evt.title}
                    </h3>
                    <p className="text-[11px] text-ink-stone tabular-nums">
                      {evt.startDate} · {evt.startTime}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openInstagramSheet(evt)}
                    className="px-2.5 py-1.5 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                  >
                    <Share2 className="w-3 h-3" />
                    <span>Instagram</span>
                  </button>
                </div>

                {/* Separate Confirmed Paid vs Poll Interested counts + progress toward 7 */}
                <div className="p-3 rounded-2xl bg-linen-canvas border border-sand/80 space-y-2">
                  <div className="grid grid-cols-2 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-eucalyptus-soft/75 border border-eucalyptus/30">
                      <p className="text-[9px] uppercase font-bold text-eucalyptus-deep">
                        Plazas confirmadas (con pago)
                      </p>
                      <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                        {confirmedPaidCount}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-ochre-soft/75 border border-ochre/30">
                      <p className="text-[9px] uppercase font-bold text-ochre-deep">
                        Encuesta (sin pagar)
                      </p>
                      <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                        {interestedCount}
                      </p>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10px] font-semibold">
                      <span className="text-ink-earth tabular-nums">
                        Progreso hacia mínimo {evt.minParticipants}: {totalPollAndConfirmed}/
                        {evt.minParticipants}
                      </span>
                      <span
                        className={
                          quorumReachedForPayment ? 'text-eucalyptus-deep' : 'text-ochre-deep'
                        }
                      >
                        {evt.status === 'CANCELLED'
                          ? 'Cancelado'
                          : quorumReachedForPayment
                            ? '≥7 alcanzado'
                            : `Faltan ${Math.max(0, evt.minParticipants - totalPollAndConfirmed)}`}
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-sand/70 overflow-hidden">
                      <div
                        className={`h-full rounded-full transition-all ${
                          quorumReachedForPayment ? 'bg-eucalyptus' : 'bg-ochre'
                        }`}
                        style={{ width: `${progressPct}%` }}
                      />
                    </div>
                  </div>
                </div>

                {evt.kind === 'SUNDAY_INDOOR' && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-travertine text-[12px]">
                    <span className="text-ink-earth">Coste sala (€)</span>
                    <input
                      type="number"
                      className="w-20 text-right font-bold tabular-nums bg-linen-ivory border border-sand rounded-lg px-2 py-1"
                      value={evt.roomCostCents / 100}
                      onChange={(e) =>
                        updateEventFinancialsConfig(evt.id, {
                          roomCostCents: Math.max(0, Math.round(Number(e.target.value) * 100)),
                        })
                      }
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Ingresos</p>
                    <p className="font-bold tabular-nums text-eucalyptus-deep">
                      {formatEur(fin.collectedRevenueCents)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Costes</p>
                    <p className="font-bold tabular-nums text-clay">
                      {formatEur(fin.projectedTotalCostCents)}
                    </p>
                  </div>
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Beneficio</p>
                    <p className="font-bold tabular-nums text-ink-obsidian">
                      {formatEur(fin.projectedOwnerProfitCents)}
                    </p>
                  </div>
                </div>

                {/* Refund Pending List (shown after cancelSundayWithRefunds) */}
                {refundPendingList.length > 0 && (
                  <div className="p-3 rounded-2xl bg-clay-soft/80 border border-clay/35 space-y-1.5">
                    <p className="text-[10px] uppercase tracking-wider font-bold text-clay inline-flex items-center gap-1">
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Reembolsos pendientes ({refundPendingList.length})</span>
                    </p>
                    {refundPendingList.map((rp) => {
                      const rb = evt.participantBilling[rp.id];
                      const refundAmt = rb ? rb.refundedCents || rb.depositPaidCents + rb.balancePaidCents : 0;
                      return (
                        <div
                          key={rp.id}
                          className="flex items-center justify-between text-[11px] text-ink-obsidian"
                        >
                          <span className="font-medium truncate">
                            {rp.fullName}{' '}
                            {rb?.paymentMethod ? `(${PAYMENT_METHOD_LABEL[rb.paymentMethod]})` : ''}
                          </span>
                          <span className="font-bold tabular-nums text-clay shrink-0">
                            {formatEur(refundAmt)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[11px] font-semibold text-ink-stone">
                      Asistentes ({evt.participants.length})
                    </p>
                    <button
                      type="button"
                      onClick={() => openAddParticipantSheet(evt)}
                      className="px-2.5 py-1 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <UserPlus className="w-3 h-3" />
                      <span>+ Añadir participante</span>
                    </button>
                  </div>

                  {evt.participants.map((p) => {
                    const b = evt.participantBilling[p.id];
                    const chosenM = getParticipantPayMethod(p.id);
                    return (
                      <div
                        key={p.id}
                        className="text-[12px] py-2 border-b border-sand/50 last:border-0 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="font-medium text-ink-obsidian truncate flex items-center gap-1.5 flex-wrap">
                              <span>{p.fullName}</span>
                              {p.rosterStatus === 'CONFIRMED' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[9px] font-bold">
                                  Pagado
                                </span>
                              )}
                              {p.rosterStatus === 'INTERESTED' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[9px] font-bold">
                                  Encuesta
                                </span>
                              )}
                              {p.rosterStatus === 'PENDING_VERIFICATION' && (
                                <span className="px-1.5 py-0.5 rounded-full bg-terracotta-soft text-terracotta-dark text-[9px] font-bold">
                                  Pte. verif.
                                </span>
                              )}
                              {p.refundPending && (
                                <span className="px-1.5 py-0.5 rounded-full bg-clay-soft text-clay text-[9px] font-bold">
                                  Reembolso pte.
                                </span>
                              )}
                              {p.rosterStatus === 'TRANSFERRED_OUT' && (
                                <span className="text-[10px] text-ink-stone">(cedida)</span>
                              )}
                            </p>
                            {p.transferredFromName && (
                              <p className="text-[10px] text-eucalyptus-deep">
                                Viene por cesión de {p.transferredFromName}
                              </p>
                            )}
                            {p.transferRequest && (
                              <p className="text-[10px] text-ochre-deep font-medium">
                                Solicita ceder a {p.transferRequest.friendName} (
                                {p.transferRequest.friendPhoneE164})
                              </p>
                            )}
                          </div>
                          {p.rosterStatus === 'CONFIRMED' && evt.status !== 'CANCELLED' && (
                            <button
                              type="button"
                              onClick={() => {
                                setTrName(p.transferRequest?.friendName ?? '');
                                setTrPhone(p.transferRequest?.friendPhoneE164 ?? '+346');
                                setTransferModal({ eventId: evt.id, pid: p.id, fromName: p.fullName });
                              }}
                              className="px-2.5 py-1 rounded-full bg-terracotta-soft text-terracotta-dark text-[10px] font-semibold shrink-0"
                            >
                              {p.transferRequest ? 'Aprobar cesión' : 'Ceder plaza'}
                            </button>
                          )}
                        </div>
                        {b && b.balanceDueCents > 0 && evt.status !== 'CANCELLED' && (
                          <div className="flex items-center gap-1.5">
                            <select
                              value={chosenM}
                              onChange={(e) =>
                                setParticipantPayMethods((prev) => ({
                                  ...prev,
                                  [p.id]: e.target.value as PaymentMethod,
                                }))
                              }
                              aria-label={`Método de pago para ${p.fullName}`}
                              className="rounded-lg bg-linen-canvas border border-sand px-2 py-1 text-[10px]"
                            >
                              <option value="BIZUM_P2P">Bizum</option>
                              <option value="CASH">Efectivo</option>
                              <option value="BANK_TRANSFER">Transferencia</option>
                            </select>
                            <button
                              type="button"
                              onClick={() => markParticipantBalancePaid(evt.id, p.id, chosenM)}
                              className="px-2.5 py-1 rounded-full bg-eucalyptus text-linen-ivory text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Confirmar pago ({formatEur(b.balanceDueCents)})</span>
                            </button>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {evt.status !== 'CANCELLED' && (
                  <div className="space-y-2 pt-1">
                    {quorumReachedForPayment && (
                      <button
                        type="button"
                        onClick={() => requestSundayMandatoryPayment(evt.id)}
                        className="w-full py-2.5 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                      >
                        <Users className="w-3.5 h-3.5" />
                        <span>Pedir pago obligatorio (≥{evt.minParticipants})</span>
                      </button>
                    )}

                    <div className="flex gap-2">
                      {evt.kind === 'SUNDAY_GALLECS' && (
                        <button
                          type="button"
                          onClick={() => {
                            const next = !evt.rainAlertTriggered;
                            updateEventFinancialsConfig(evt.id, { rainAlertTriggered: next });
                            toast(
                              next
                                ? 'Alerta de lluvia activada en Hoy.'
                                : 'Alerta de lluvia desactivada.',
                              next ? 'warning' : 'calm'
                            );
                          }}
                          className={`flex-1 py-2 rounded-full border text-[11px] font-semibold inline-flex items-center justify-center gap-1 ${
                            evt.rainAlertTriggered
                              ? 'border-clay/40 bg-clay text-linen-ivory'
                              : 'border-ochre/40 bg-ochre-soft text-ochre-deep'
                          }`}
                        >
                          <CloudRain className="w-3.5 h-3.5" />
                          <span>{evt.rainAlertTriggered ? 'Quitar lluvia' : 'Aviso lluvia'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => cancelSundayWithRefunds(evt.id)}
                        className="flex-1 py-2 rounded-full bg-clay text-linen-ivory text-[11px] font-semibold"
                      >
                        Anular por &lt;{evt.minParticipants} y devolver dinero
                      </button>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSundayCancelTarget(evt)}
                      className="w-full py-1.5 rounded-full border border-sand bg-travertine text-ink-earth text-[10px] font-semibold"
                    >
                      Más opciones (emitir bono próximo domingo…)
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {sub === 'arte' && (
        <div className="space-y-3">
          {artes.map((evt) => {
            const fin = calculateEventFinancials(evt);
            return (
              <div
                key={evt.id}
                className="bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card"
              >
                <button
                  type="button"
                  onClick={() => openDetail(evt)}
                  className="w-full text-left active:scale-[0.99]"
                >
                  <img
                    src={evt.coverImageUrl}
                    alt={evt.title}
                    className="w-full aspect-[16/8] object-cover"
                  />
                  <div className="p-4 pb-3 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-[21px] text-ink-obsidian">{evt.title}</h3>
                      {evt.cofounderAccessEnabled && (
                        <span className="px-2 py-0.5 rounded-full bg-terracotta-soft text-terracotta-dark text-[10px] font-bold shrink-0">
                          50/50 Cofundadora
                        </span>
                      )}
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">Break-even</p>
                        <p className="text-[13px] font-bold tabular-nums">
                          {fin.breakEvenCostsPax ?? '∞'} px
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">Cobrado</p>
                        <p className="text-[13px] font-bold tabular-nums text-eucalyptus-deep">
                          {formatEur(fin.collectedRevenueCents)}
                        </p>
                      </div>
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">Benef. Laura</p>
                        <p className="text-[13px] font-bold tabular-nums">
                          {formatEur(fin.projectedOwnerProfitCents)}
                        </p>
                      </div>
                    </div>
                  </div>
                </button>
                <div className="px-4 pb-3.5 flex gap-2">
                  <button
                    type="button"
                    onClick={() => openAddParticipantSheet(evt)}
                    className="flex-1 py-2 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>+ Participante</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openInstagramSheet(evt)}
                    className="px-3.5 py-2 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[11px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Instagram</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {sub === 'private' && (
        <div className="space-y-2.5">
          {state.inquiries.map((inq) => {
            const quoteStr =
              inquiryQuotes[inq.id] ?? String((inq.quotedAmountCents ?? 15000) / 100);
            const quoteCents = Math.max(0, Math.round((Number(quoteStr) || 0) * 100));
            return (
              <div
                key={inq.id}
                className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                      {inq.serviceType === 'PRIVATE_WORKSHOP' ? 'Taller privado' : 'Clase particular'}
                    </span>
                    <h3 className="text-[14px] font-semibold text-ink-obsidian">
                      {inq.requesterName}
                    </h3>
                    <p className="text-[11px] text-ink-stone">
                      {inq.preferredDates} · {inq.estimatedPax} px · {inq.locationPreference}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      inq.status === 'CONFIRMED'
                        ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                        : inq.status === 'ARCHIVED'
                          ? 'bg-travertine text-ink-stone'
                          : 'bg-ochre-soft text-ochre-deep'
                    }`}
                  >
                    {inq.status}
                  </span>
                </div>
                <p className="text-[12px] text-ink-earth leading-snug">{inq.message}</p>
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="text-[11px] text-ink-stone shrink-0">Presupuesto (€)</span>
                  <input
                    type="number"
                    min={0}
                    value={quoteStr}
                    onChange={(e) =>
                      setInquiryQuotes((prev) => ({ ...prev, [inq.id]: e.target.value }))
                    }
                    className="w-24 rounded-lg bg-linen-canvas border border-sand px-2.5 py-1 text-right font-semibold tabular-nums"
                  />
                  <a
                    href={buildWhatsAppUrl(
                      inq.phoneE164,
                      `Hola ${inq.requesterName.split(' ')[0]}! Sobre tu solicitud en Shaleta, el presupuesto estimado es de ${formatEur(quoteCents)}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto px-3 py-1.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WA</span>
                  </a>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'CONFIRMED', quoteCents)}
                    className="flex-1 py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                  >
                    Confirmar (+Finanzas)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'QUOTED', quoteCents)}
                    className="px-3 py-2 rounded-full bg-travertine border border-sand text-ink-earth text-[11px] font-semibold"
                  >
                    Presupuestar
                  </button>
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'ARCHIVED')}
                    className="px-2.5 py-2 rounded-full border border-sand text-ink-stone text-[11px]"
                  >
                    Archivar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Retreat / Arte y Asana Command Center Bottom Sheet */}
      <BottomSheet
        open={Boolean(activeEvent)}
        onClose={() => setActiveEventId(null)}
        title={activeEvent?.title}
        subtitle={
          activeEvent?.kind === 'RETREAT'
            ? 'Centro de control · Retiro'
            : 'Centro de control · Arte y Asana'
        }
        maxHeightClass="max-h-[92%]"
      >
        {activeEvent && (() => {
          const fin = calculateEventFinancials(activeEvent, { targetHeadcount: simPax });
          const isArte = activeEvent.kind === 'ARTE_Y_ASANA';
          const lauraHalf = Math.round(fin.projectedNetProfitCents / 2);
          const cofounderHalf = fin.projectedNetProfitCents - lauraHalf;
          return (
            <div className="space-y-4">
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => openInstagramSheet(activeEvent)}
                  className="flex-1 py-2 rounded-full bg-terracotta-soft border border-terracotta/30 text-terracotta-dark text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Tarjeta Instagram</span>
                </button>
                <button
                  type="button"
                  onClick={() => openAddParticipantSheet(activeEvent)}
                  className="flex-1 py-2 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center justify-center gap-1.5"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>+ Añadir participante</span>
                </button>
              </div>

              <div className="grid grid-cols-4 p-1 rounded-2xl bg-travertine border border-sand">
                {([
                  ['finance', 'Finanzas'],
                  ['people', 'Asistentes'],
                  ['schedule', 'Programa'],
                  ['canva', 'Config/Canva'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDetailTab(id)}
                    className={`py-2 rounded-xl text-[10px] font-semibold transition-all ${
                      detailTab === id ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {detailTab === 'finance' && (
                <div className="space-y-3.5">
                  {/* Live Break-Even & Target Profit Summary */}
                  <div className="p-4 rounded-2xl bg-linen-logo border border-sand space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <p className="text-[10px] uppercase text-ink-stone">Cubrir gastos</p>
                        <p className="font-serif text-[26px] leading-none tabular-nums text-ink-obsidian mt-0.5">
                          {fin.breakEvenCostsPax ?? '∞'} px
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-ink-stone">
                          Mín. +{formatEur(fin.targetMinProfitCents)} neto
                        </p>
                        <p className="font-serif text-[26px] leading-none tabular-nums text-eucalyptus-deep mt-0.5">
                          {fin.breakEvenMinProfitPax ?? '∞'} px
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-sand/80 flex items-center justify-between text-[12px]">
                      <span className="text-ink-earth">Precio sugerido ({simPax} px):</span>
                      <span className="font-bold tabular-nums text-terracotta-dark">
                        {formatEur(fin.suggestedPriceRoundedCents)} / px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={20}
                      value={simPax}
                      onChange={(e) => setSimPax(Number(e.target.value))}
                      aria-label="Personas estimadas"
                      className="w-full shaleta-range"
                    />
                  </div>

                  {/* Arte y Asana 50/50 split & Payment Method Breakdown */}
                  {isArte && (
                    <div className="space-y-2.5">
                      <div className="p-3.5 rounded-2xl bg-terracotta-soft/50 border border-terracotta/30 space-y-2">
                        <p className="text-[10px] uppercase tracking-wider font-bold text-terracotta-dark">
                          Reparto beneficio neto (50 % Laura / 50 % Cofundadora)
                        </p>
                        <div className="grid grid-cols-2 gap-2 text-center">
                          <div className="p-2.5 rounded-xl bg-linen-ivory border border-sand">
                            <p className="text-[9px] uppercase text-ink-stone">50 % Laura</p>
                            <p className="font-serif text-[22px] leading-none tabular-nums text-ink-obsidian mt-1">
                              {formatEur(lauraHalf)}
                            </p>
                          </div>
                          <div className="p-2.5 rounded-xl bg-linen-ivory border border-sand">
                            <p className="text-[9px] uppercase text-ink-stone">
                              50 % {activeEvent.cofounderName || 'Cofundadora'}
                            </p>
                            <p className="font-serif text-[22px] leading-none tabular-nums text-terracotta-dark mt-1">
                              {formatEur(cofounderHalf)}
                            </p>
                          </div>
                        </div>
                      </div>
                      {renderMethodBreakdownCard(activeEvent)}
                    </div>
                  )}

                  {/* Key Financial Numbers */}
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    <div className="p-3 rounded-xl bg-linen-ivory border border-sand">
                      <p className="text-[10px] text-ink-stone uppercase">Costes totales</p>
                      <p className="font-bold tabular-nums text-clay text-[15px]">
                        {formatEur(fin.projectedTotalCostCents)}
                      </p>
                      <p className="text-[10px] text-ink-stone tabular-nums">
                        Pagados: {formatEur(fin.expensesPaidCents)}
                      </p>
                    </div>
                    <div className="p-3 rounded-xl bg-linen-ivory border border-sand">
                      <p className="text-[10px] text-ink-stone uppercase">Ingresos cobrados</p>
                      <p className="font-bold tabular-nums text-eucalyptus-deep text-[15px]">
                        {formatEur(fin.collectedRevenueCents)}
                      </p>
                      <p className="text-[10px] text-ink-stone tabular-nums">
                        Resto pte: {formatEur(fin.pendingBalanceCents)}
                      </p>
                    </div>
                  </div>

                  {/* Editable Price, Profit Target, IVA/Fee Toggle, House Switch */}
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5 text-[12px]">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Precio (€/px)</span>
                        <input
                          type="number"
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 tabular-nums font-semibold"
                          value={activeEvent.priceCents / 100}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              priceCents: Math.max(0, Math.round(Number(e.target.value) * 100)),
                            })
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Beneficio mín. (€)</span>
                        <input
                          type="number"
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 tabular-nums font-semibold"
                          value={activeEvent.targetMinProfitCents / 100}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              targetMinProfitCents: Math.max(
                                0,
                                Math.round(Number(e.target.value) * 100)
                              ),
                            })
                          }
                        />
                      </label>
                    </div>

                    <label className="flex items-center justify-between pt-1">
                      <span className="text-ink-earth">Descontar 21% IVA y comisión pasarela</span>
                      <input
                        type="checkbox"
                        checked={activeEvent.includeTaxAndFees}
                        onChange={(e) =>
                          updateEventFinancialsConfig(activeEvent.id, {
                            includeTaxAndFees: e.target.checked,
                          })
                        }
                        className="accent-[#B86B52] w-4 h-4"
                      />
                    </label>

                    {activeEvent.kind === 'RETREAT' && (
                      <label className="block pt-1">
                        <span className="text-[10px] text-ink-stone">Casa seleccionada</span>
                        <select
                          value={activeEvent.houseId ?? ''}
                          onChange={(e) => {
                            const h = state.houses.find((x) => x.id === e.target.value);
                            if (h) {
                              updateEventFinancialsConfig(activeEvent.id, {
                                houseId: h.id,
                                houseSnapshot: h,
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2"
                        >
                          {state.houses.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} (
                              {h.pricingModel === 'WHOLE_HOUSE'
                                ? `Entera ${formatEur(h.wholeHouseTotalCents)}`
                                : `${formatEur(h.ratePerPersonCents)}/px`}
                              )
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {isArte && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <select
                          value={activeEvent.collaboratorMode}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              collaboratorMode: e.target.value as StudioEvent['collaboratorMode'],
                            })
                          }
                          className="rounded-xl bg-linen-canvas border border-sand px-2 py-1.5"
                        >
                          <option value="NONE">Sin colaborador</option>
                          <option value="FIXED">Artista fijo (€)</option>
                          <option value="PERCENT">Artista % benef.</option>
                        </select>
                        <input
                          type="number"
                          className="rounded-xl bg-linen-canvas border border-sand px-2 py-1.5 tabular-nums"
                          value={
                            activeEvent.collaboratorMode === 'FIXED'
                              ? activeEvent.collaboratorValue / 100
                              : activeEvent.collaboratorValue
                          }
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              collaboratorValue:
                                activeEvent.collaboratorMode === 'FIXED'
                                  ? Math.round(Number(e.target.value) * 100)
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </div>
                    )}
                  </div>

                  {/* Expenses CRUD */}
                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold text-ink-obsidian">
                      Gastos ({activeEvent.expenses.length})
                    </p>
                    {activeEvent.expenses.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-2.5 rounded-xl bg-linen-ivory border border-sand flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ink-obsidian truncate">{ex.label}</p>
                          <p className="text-[10px] text-ink-stone tabular-nums">
                            {formatEur(ex.estimatedAmountCents)}{' '}
                            {ex.costMode === 'PER_PERSON' ? '/px' : 'fijo'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleEventExpensePaid(activeEvent.id, ex.id)}
                            className={`px-2 py-1 rounded-full text-[10px] font-semibold ${
                              ex.paymentStatus === 'PAID'
                                ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                                : 'bg-ochre-soft text-ochre-deep'
                            }`}
                          >
                            {ex.paymentStatus === 'PAID' ? 'Pagado' : 'Pend.'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEventExpense(activeEvent.id, ex.id)}
                            aria-label="Borrar gasto"
                            className="p-1 text-ink-stone hover:text-clay"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="p-3 rounded-xl bg-travertine border border-sand space-y-2">
                      <input
                        type="text"
                        value={expLabel}
                        onChange={(e) => setExpLabel(e.target.value)}
                        placeholder="Nuevo gasto…"
                        className="w-full rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={expAmt}
                          onChange={(e) => setExpAmt(e.target.value)}
                          placeholder="Importe (€)"
                          className="rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                        <select
                          value={expMode}
                          onChange={(e) => setExpMode(e.target.value as 'FIXED' | 'PER_PERSON')}
                          className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]"
                        >
                          <option value="FIXED">Fijo</option>
                          <option value="PER_PERSON">/ persona</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-ink-earth">
                        <input
                          type="checkbox"
                          checked={expIncOrg}
                          onChange={(e) => setExpIncOrg(e.target.checked)}
                        />
                        <span>Incluye equipo organizador</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!expLabel.trim() || !Number(expAmt)) return;
                          const exp: EventExpense = {
                            id: `ex-${Date.now()}`,
                            label: expLabel.trim(),
                            category: 'OTHER',
                            costMode: expMode,
                            includesOrganizers: expIncOrg,
                            estimatedAmountCents: Math.round(Number(expAmt) * 100),
                            paidAmountCents: 0,
                            paymentStatus: 'PENDING',
                          };
                          upsertEventExpense(activeEvent.id, exp);
                          setExpLabel('');
                          setExpAmt('');
                        }}
                        className="w-full py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                      >
                        Añadir gasto
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'people' && (
                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => openAddParticipantSheet(activeEvent)}
                    className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <UserPlus className="w-4 h-4" />
                    <span>+ Añadir participante</span>
                  </button>

                  {/* Intolerance summary pills */}
                  <div className="p-3 rounded-2xl bg-ochre-soft/75 border border-ochre/30">
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-ochre-deep flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Resumen intolerancias
                    </p>
                    <p className="text-[12px] text-ink-obsidian mt-1">
                      {Array.from(
                        new Set(activeEvent.participants.flatMap((p) => p.dietaryIntolerances))
                      ).join(' · ') || 'Sin intolerancias registradas'}
                    </p>
                  </div>

                  {activeEvent.participants.map((p) => {
                    const b = activeEvent.participantBilling[p.id];
                    const chosenMethod = getParticipantPayMethod(p.id);
                    return (
                      <div
                        key={p.id}
                        className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[13px] font-semibold text-ink-obsidian">
                              {p.fullName}
                            </p>
                            <p className="text-[10px] text-ink-stone tabular-nums">
                              Señal: {formatEur(b?.depositPaidCents ?? 0)} · Resto:{' '}
                              <strong
                                className={
                                  b && b.balanceDueCents > 0
                                    ? 'text-ochre-deep'
                                    : 'text-eucalyptus-deep'
                                }
                              >
                                {formatEur(b?.balanceDueCents ?? 0)}
                              </strong>
                              {b?.paymentMethod ? ` · ${PAYMENT_METHOD_LABEL[b.paymentMethod]}` : ''}
                            </p>
                          </div>
                          <a
                            href={buildWhatsAppUrl(
                              p.phoneE164,
                              `Hola ${p.fullName.split(' ')[0]}! Recordatorio sobre "${activeEvent.title}": resto pendiente ${formatEur(b?.balanceDueCents ?? 0)}.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="WhatsApp recordatorio"
                            className="p-2 rounded-full bg-eucalyptus-soft text-eucalyptus-deep"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </div>

                        {p.dietaryIntolerances.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {p.dietaryIntolerances.map((d) => (
                              <span
                                key={d}
                                className="px-2 py-0.5 rounded-full bg-travertine text-[10px] text-ink-earth"
                              >
                                {d}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="space-y-1.5">
                          {activeEvent.rooms.length > 0 && (
                            <select
                              value={p.roomId ?? ''}
                              onChange={(e) =>
                                assignParticipantRoom(activeEvent.id, p.id, e.target.value)
                              }
                              className="w-full rounded-lg bg-linen-canvas border border-sand px-2 py-1.5 text-[11px]"
                            >
                              <option value="">Sin habitación</option>
                              {activeEvent.rooms.map((r) => (
                                <option key={r.roomId} value={r.roomId}>
                                  {r.label} ({r.assignedParticipantIds.length}/{r.capacity})
                                </option>
                              ))}
                            </select>
                          )}
                          {b && b.balanceDueCents > 0 && (
                            <div className="flex items-center gap-1.5">
                              <select
                                value={chosenMethod}
                                onChange={(e) =>
                                  setParticipantPayMethods((prev) => ({
                                    ...prev,
                                    [p.id]: e.target.value as PaymentMethod,
                                  }))
                                }
                                aria-label={`Método de pago para ${p.fullName}`}
                                className="flex-1 rounded-lg bg-linen-canvas border border-sand px-2 py-1.5 text-[11px]"
                              >
                                <option value="BIZUM_P2P">Bizum</option>
                                <option value="CASH">Efectivo</option>
                                <option value="BANK_TRANSFER">Transferencia</option>
                              </select>
                              <button
                                type="button"
                                onClick={() =>
                                  markParticipantBalancePaid(activeEvent.id, p.id, chosenMethod)
                                }
                                className="px-3 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                              >
                                <UserCheck className="w-3 h-3" />
                                <span>Pagado</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailTab === 'schedule' && (
                <div className="space-y-3">
                  {activeEvent.scheduleItems.map((it) => (
                    <div
                      key={it.id}
                      className="p-3 rounded-xl bg-linen-ivory border border-sand flex items-start justify-between gap-2"
                    >
                      <div>
                        <p className="text-[11px] font-semibold text-terracotta tabular-nums">
                          {it.dayLabel} · {it.startTime}
                        </p>
                        <p className="text-[13px] font-semibold text-ink-obsidian">{it.title}</p>
                        <p className="text-[11px] text-ink-earth">{it.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteScheduleItem(activeEvent.id, it.id)}
                        aria-label="Eliminar actividad"
                        className="p-1 text-ink-stone hover:text-clay"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="p-3 rounded-xl bg-travertine border border-sand space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={scDay}
                        onChange={(e) => setScDay(e.target.value)}
                        className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]"
                      >
                        <option>Viernes</option>
                        <option>Sábado</option>
                        <option>Domingo</option>
                      </select>
                      <input
                        type="time"
                        value={scStart}
                        onChange={(e) => setScStart(e.target.value)}
                        className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]"
                      />
                    </div>
                    <input
                      type="text"
                      value={scTitle}
                      onChange={(e) => setScTitle(e.target.value)}
                      placeholder="Título de la actividad…"
                      className="w-full rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!scTitle.trim()) return;
                        upsertScheduleItem(activeEvent.id, {
                          id: `sc-${Date.now()}`,
                          dayIndex: scDay === 'Viernes' ? 1 : scDay === 'Sábado' ? 2 : 3,
                          dayLabel: scDay,
                          startTime: scStart,
                          endTime: scStart,
                          title: scTitle.trim(),
                          description: '',
                          category: 'YOGA',
                        });
                        setScTitle('');
                      }}
                      className="w-full py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                    >
                      Añadir actividad
                    </button>
                  </div>
                </div>
              )}

              {detailTab === 'canva' && (
                <div className="space-y-3">
                  {/* Arte y Asana Cofounder Shared Access & 50/50 split */}
                  {isArte && (
                    <div className="p-3.5 rounded-2xl bg-terracotta-soft/45 border border-terracotta/30 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <p className="text-[12px] font-bold text-ink-obsidian">
                            Acceso compartido Cofundadora (50 %)
                          </p>
                          <p className="text-[10px] text-ink-earth">
                            Podrá ver asistentes, gastos, reparto 50/50 y cobros de este taller
                          </p>
                        </div>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={cfEnabled}
                          onClick={() => {
                            const next = !cfEnabled;
                            setCfEnabled(next);
                            setArteCofounderAccess(
                              activeEvent.id,
                              next,
                              cfEmail.trim(),
                              cfName.trim()
                            );
                          }}
                          className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                            cfEnabled ? 'bg-terracotta' : 'bg-sand'
                          }`}
                        >
                          <span
                            className={`block w-5 h-5 rounded-full bg-linen-ivory shadow-sm transition-transform ${
                              cfEnabled ? 'translate-x-5' : 'translate-x-0'
                            }`}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-1 gap-2">
                        <input
                          type="text"
                          value={cfName}
                          onChange={(e) => setCfName(e.target.value)}
                          placeholder="Nombre cofundadora (ej. Clàudia Artista)"
                          className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                        />
                        <input
                          type="email"
                          value={cfEmail}
                          onChange={(e) => setCfEmail(e.target.value)}
                          placeholder="Email acceso cofundadora"
                          className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setArteCofounderAccess(
                              activeEvent.id,
                              cfEnabled,
                              cfEmail.trim(),
                              cfName.trim()
                            )
                          }
                          className="w-full py-2 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold"
                        >
                          Guardar acceso cofundadora
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2 text-center pt-1">
                        <div className="p-2 rounded-xl bg-linen-ivory border border-sand">
                          <p className="text-[9px] uppercase text-ink-stone">50 % Laura</p>
                          <p className="text-[14px] font-bold tabular-nums text-ink-obsidian">
                            {formatEur(lauraHalf)}
                          </p>
                        </div>
                        <div className="p-2 rounded-xl bg-linen-ivory border border-sand">
                          <p className="text-[9px] uppercase text-ink-stone">50 % Cofundadora</p>
                          <p className="text-[14px] font-bold tabular-nums text-terracotta-dark">
                            {formatEur(cofounderHalf)}
                          </p>
                        </div>
                      </div>

                      {renderMethodBreakdownCard(activeEvent)}
                    </div>
                  )}

                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                    <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-terracotta" />
                      Dossier Canva
                    </p>
                    <input
                      type="text"
                      value={canvaTitle}
                      onChange={(e) => setCanvaTitle(e.target.value)}
                      placeholder="Título (ej. Planning Retiro)"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <input
                      type="url"
                      value={canvaUrl}
                      onChange={(e) => setCanvaUrl(e.target.value)}
                      placeholder="https://www.canva.com/design/..."
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateEventFinancialsConfig(activeEvent.id, {
                          canvaAsset: {
                            type: 'IMAGE',
                            title: canvaTitle.trim() || 'Dossier Canva',
                            url: canvaUrl.trim() || 'https://www.canva.com',
                            previewImageUrl: activeEvent.coverImageUrl,
                          },
                        });
                        toast('Dossier Canva actualizado.', 'success');
                      }}
                      className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold"
                    >
                      Guardar Canva
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                    <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-terracotta" />
                      Visibilidad de ubicación
                    </p>
                    <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
                      {(['PUBLIC', 'ENROLLED_ONLY'] as const).map((vis) => (
                        <button
                          key={vis}
                          type="button"
                          onClick={() => {
                            updateEventFinancialsConfig(activeEvent.id, { locationVisibility: vis });
                            toast(
                              vis === 'PUBLIC'
                                ? 'Ubicación exacta visible para todo el mundo.'
                                : 'Ubicación exacta visible solo para asistentes.',
                              'success'
                            );
                          }}
                          className={`py-2 rounded-lg text-[11px] font-semibold ${
                            activeEvent.locationVisibility === vis
                              ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                              : 'text-ink-stone'
                          }`}
                        >
                          {vis === 'PUBLIC' ? 'Pública' : 'Solo asistentes'}
                        </button>
                      ))}
                    </div>
                    <a
                      href={activeEvent.location.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-terracotta-dark font-semibold"
                    >
                      <span>Abrir ubicación en Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {/* Full Event Details & Real-Calendar Dates Editor */}
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                    <p className="text-[12px] font-semibold text-ink-obsidian">
                      Editar datos y fechas del evento
                    </p>
                    <input
                      type="text"
                      value={edTitle}
                      onChange={(e) => setEdTitle(e.target.value)}
                      placeholder="Título"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">
                          Inicio ({formatWeekdayLong(edStartDate)})
                        </span>
                        <input
                          type="date"
                          value={edStartDate}
                          onChange={(e) => {
                            setEdStartDate(e.target.value);
                            if (edEndDate < e.target.value || activeEvent.kind !== 'RETREAT') {
                              setEdEndDate(e.target.value);
                            }
                          }}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">
                          Fin ({formatWeekdayLong(edEndDate)})
                        </span>
                        <input
                          type="date"
                          value={edEndDate}
                          onChange={(e) => setEdEndDate(e.target.value)}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                      </label>
                    </div>
                    {(activeEvent.kind === 'SUNDAY_INDOOR' ||
                      activeEvent.kind === 'SUNDAY_GALLECS') &&
                      edStartDate &&
                      !isSunday(edStartDate) && (
                        <div className="p-2.5 rounded-xl bg-ochre-soft border border-ochre/35 flex items-center justify-between gap-2">
                          <span className="text-[10.5px] text-ochre-deep font-medium">
                            El {formatHumanDateRange(edStartDate)} es{' '}
                            {formatWeekdayLong(edStartDate)}, no domingo.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const sun = nearestSunday(edStartDate);
                              setEdStartDate(sun);
                              setEdEndDate(sun);
                            }}
                            className="px-2.5 py-1 rounded-full bg-ochre text-linen-ivory text-[10px] font-semibold shrink-0"
                          >
                            Ajustar a domingo
                          </button>
                        </div>
                      )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={edStartTime}
                        onChange={(e) => setEdStartTime(e.target.value)}
                        className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                      />
                      <input
                        type="time"
                        value={edEndTime}
                        onChange={(e) => setEdEndTime(e.target.value)}
                        className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                      />
                    </div>
                    <input
                      type="text"
                      value={edLocationName}
                      onChange={(e) => setEdLocationName(e.target.value)}
                      placeholder="Ubicación exacta"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <div className="flex items-center gap-2.5">
                      <img
                        src={edCoverUrl || activeEvent.coverImageUrl}
                        alt="Portada"
                        className="w-16 h-11 rounded-xl object-cover border border-sand shrink-0"
                      />
                      <label className="flex-1 py-2 px-3 rounded-xl bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
                        <Camera className="w-3.5 h-3.5 text-terracotta" />
                        <span>Cambiar foto (galería móvil)</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            if (f) compressEventPhoto(f, setEdCoverUrl);
                          }}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        upsertEvent({
                          ...activeEvent,
                          title: edTitle.trim() || activeEvent.title,
                          coverImageUrl: edCoverUrl || activeEvent.coverImageUrl,
                          startDate: edStartDate || activeEvent.startDate,
                          endDate: edEndDate || edStartDate || activeEvent.endDate,
                          startTime: edStartTime || activeEvent.startTime,
                          endTime: edEndTime || activeEvent.endTime,
                          accountingMonth: (edStartDate || activeEvent.startDate).slice(0, 7),
                          location: {
                            ...activeEvent.location,
                            exactName: edLocationName.trim() || activeEvent.location.exactName,
                          },
                        });
                        toast('Datos, foto y fechas del evento actualizados.', 'success');
                      }}
                      className="w-full py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                    >
                      Guardar cambios del evento
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      duplicateEvent(activeEvent.id);
                      setActiveEventId(null);
                    }}
                    className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    <Copy className="w-3.5 h-3.5 text-terracotta" />
                    <span>Duplicar como nueva edición</span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      {/* Add Participant Sheet (Retiros, Domingos, Arte y Asana) */}
      <BottomSheet
        open={Boolean(addPartEvent)}
        onClose={() => setAddPartEventId(null)}
        title="Añadir participante"
        subtitle={addPartEvent?.title}
      >
        {addPartEvent && (() => {
          const isSundayEvt =
            addPartEvent.kind === 'SUNDAY_INDOOR' || addPartEvent.kind === 'SUNDAY_GALLECS';
          return (
            <form onSubmit={handleSubmitAddParticipant} className="space-y-3">
              <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
                {([
                  ['REGISTERED', 'Persona registrada'],
                  ['NEW', 'Persona nueva'],
                ] as const).map(([src, label]) => (
                  <button
                    key={src}
                    type="button"
                    onClick={() => setApSource(src)}
                    className={`py-2 rounded-xl text-[11px] font-semibold ${
                      apSource === src
                        ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                        : 'text-ink-stone'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {apSource === 'REGISTERED' ? (
                <div className="space-y-2">
                  <input
                    type="search"
                    value={apStuQuery}
                    onChange={(e) => setApStuQuery(e.target.value)}
                    placeholder="Buscar persona…"
                    className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                  />
                  <select
                    required
                    value={apStuId}
                    onChange={(e) => setApStuId(e.target.value)}
                    className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[12px]"
                  >
                    {filteredRegisteredStudents.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.fullName} ({s.phoneE164})
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <div className="space-y-2">
                  <input
                    required
                    type="text"
                    value={apName}
                    onChange={(e) => setApName(e.target.value)}
                    placeholder="Nombre y apellidos"
                    className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px]"
                  />
                  <input
                    type="tel"
                    value={apPhone}
                    onChange={(e) => setApPhone(e.target.value)}
                    placeholder="WhatsApp (+34...)"
                    className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px]"
                  />
                  <div className="space-y-1">
                    <span className="text-[11px] font-semibold text-ink-stone">
                      Intolerancias alimentarias
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {INTOLERANCE_OPTIONS.map((opt) => {
                        const active = apIntolerances.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setApIntolerances((prev) =>
                                prev.includes(opt) ? prev.filter((x) => x !== opt) : [...prev, opt]
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border ${
                              active
                                ? 'bg-ochre text-linen-ivory border-ochre'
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
                    value={apInjuries}
                    onChange={(e) => setApInjuries(e.target.value)}
                    placeholder="Lesiones / avisos (opcional)"
                    className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                  />
                </div>
              )}

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-ink-stone">Método de pago</span>
                <div className="grid grid-cols-3 p-1 rounded-xl bg-travertine border border-sand">
                  {(['BIZUM_P2P', 'CASH', 'BANK_TRANSFER'] as PaymentMethod[]).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setApMethod(m)}
                      className={`py-1.5 rounded-lg text-[10px] font-semibold ${
                        apMethod === m
                          ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                          : 'text-ink-stone'
                      }`}
                    >
                      {PAYMENT_METHOD_LABEL[m]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-ink-stone">Estado del pago</span>
                <div
                  className={`grid p-1 rounded-xl bg-travertine border border-sand ${
                    isSundayEvt ? 'grid-cols-4' : 'grid-cols-3'
                  }`}
                >
                  {([
                    ['PAID', 'Pagado'],
                    ['DEPOSIT', 'Señal'],
                    ['PENDING', 'Pendiente'],
                    ...(isSundayEvt ? ([['INTERESTED', 'Encuesta']] as const) : []),
                  ] as const).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => {
                        setApMode(mode);
                        if (mode === 'DEPOSIT' && addPartEvent.depositCents > 0) {
                          setApAmountEur(String(addPartEvent.depositCents / 100));
                        } else if (mode === 'PAID') {
                          setApAmountEur(String(addPartEvent.priceCents / 100));
                        }
                      }}
                      className={`py-1.5 rounded-lg text-[10px] font-semibold ${
                        apMode === mode
                          ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                          : 'text-ink-stone'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {(apMode === 'PAID' || apMode === 'DEPOSIT') && (
                <label className="block">
                  <span className="text-[11px] font-semibold text-ink-stone">
                    Importe cobrado (€)
                  </span>
                  <input
                    type="number"
                    min={0}
                    step="0.01"
                    value={apAmountEur}
                    onChange={(e) => setApAmountEur(e.target.value)}
                    className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] tabular-nums"
                  />
                </label>
              )}

              <button
                type="submit"
                className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
              >
                Guardar participante
              </button>
            </form>
          );
        })()}
      </BottomSheet>

      {/* Instagram Story / Post Share Card Sheet */}
      <BottomSheet
        open={Boolean(igEvent)}
        onClose={() => setIgEventId(null)}
        title="Tarjeta para Instagram"
        subtitle={igEvent?.title}
        maxHeightClass="max-h-[92%]"
      >
        {igEvent && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
              {([
                ['story', 'Story (9:16)'],
                ['post', 'Post (1:1)'],
              ] as const).map(([fmt, label]) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => setIgFormat(fmt)}
                  className={`py-2 rounded-xl text-[11px] font-semibold ${
                    igFormat === fmt
                      ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                      : 'text-ink-stone'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="rounded-2xl bg-linen-logo border border-sand p-2 flex items-center justify-center min-h-[260px]">
              {igLoading ? (
                <p className="text-[12px] text-ink-stone animate-pulse">
                  Generando diseño Shaleta…
                </p>
              ) : igPreviewUrl ? (
                <img
                  src={igPreviewUrl}
                  alt={`Tarjeta Instagram ${igEvent.title}`}
                  className={`rounded-xl shadow-card object-contain ${
                    igFormat === 'story' ? 'max-h-[380px] w-auto' : 'w-full max-w-[300px]'
                  }`}
                />
              ) : (
                <p className="text-[12px] text-ink-stone">No se pudo previsualizar la imagen.</p>
              )}
            </div>

            <button
              type="button"
              disabled={!igPreviewUrl || igLoading}
              onClick={async () => {
                const deepLink = getEventDeepLink(igEvent.id);
                const result = await downloadOrShareInstagramCard(
                  igPreviewUrl,
                  `shaleta-${igEvent.id}-${igFormat}.png`,
                  `${igEvent.title} · ${formatHumanDateRange(igEvent.startDate, igEvent.endDate)} — Reserva tu plaza en Shaleta:`,
                  deepLink
                );
                toast(
                  result === 'shared'
                    ? 'Tarjeta lista para compartir en Instagram.'
                    : 'PNG descargado y enlace copiado al portapapeles.',
                  'success'
                );
              }}
              className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-45"
            >
              <Download className="w-4 h-4" />
              <span>Descargar / Compartir PNG</span>
            </button>

            <button
              type="button"
              onClick={() => handleCopyDeepLink(igEvent.id)}
              className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[12px] font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Link2 className="w-4 h-4 text-terracotta" />
              <span>Copiar enlace directo</span>
            </button>

            <p className="text-[10px] font-mono text-ink-stone text-center break-all px-1">
              {getEventDeepLink(igEvent.id)}
            </p>
          </div>
        )}
      </BottomSheet>

      {/* New Event Creation Sheet */}
      <BottomSheet
        open={newEvtOpen}
        onClose={() => setNewEvtOpen(false)}
        title="Nuevo evento o retiro"
        subtitle="Se publicará en la agenda y podrás configurar gastos y Canva"
      >
        <form onSubmit={handleCreateEvent} className="space-y-3">
          <select
            value={neKind}
            onChange={(e) => {
              const k = e.target.value as typeof neKind;
              setNeKind(k);
              setNePrice(
                k === 'RETREAT' ? '260' : k === 'ARTE_Y_ASANA' ? '45' : k === 'SUNDAY_GALLECS' ? '15' : '18'
              );
              setNeDeposit(k === 'RETREAT' ? '80' : k === 'ARTE_Y_ASANA' ? '15' : '0');
              if (k === 'SUNDAY_INDOOR' || k === 'SUNDAY_GALLECS') {
                setNeDate((d) => nearestSunday(d));
              }
            }}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          >
            <option value="SUNDAY_INDOOR">Domingo en Sala (7–14 px)</option>
            <option value="SUNDAY_GALLECS">Domingo en Gallecs (mín. 7 px)</option>
            <option value="RETREAT">Retiro de Yoga</option>
            <option value="ARTE_Y_ASANA">Taller Arte y Asana</option>
          </select>
          <input
            required
            type="text"
            value={neTitle}
            onChange={(e) => setNeTitle(e.target.value)}
            placeholder="Título del evento"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-ink-stone">
                Fecha ({formatWeekdayLong(neDate)})
              </span>
              <input
                type="date"
                value={neDate}
                onChange={(e) => setNeDate(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-ink-stone">Precio (€)</span>
              <input
                type="number"
                min={0}
                value={nePrice}
                onChange={(e) => setNePrice(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
          </div>
          {(neKind === 'SUNDAY_INDOOR' || neKind === 'SUNDAY_GALLECS') &&
            neDate &&
            !isSunday(neDate) && (
              <div className="p-2.5 rounded-xl bg-ochre-soft border border-ochre/35 flex items-center justify-between gap-2">
                <span className="text-[10.5px] text-ochre-deep font-medium">
                  Esta fecha cae en {formatWeekdayLong(neDate)}, no en domingo.
                </span>
                <button
                  type="button"
                  onClick={() => setNeDate(nearestSunday(neDate))}
                  className="px-2.5 py-1 rounded-full bg-ochre text-linen-ivory text-[10px] font-semibold shrink-0"
                >
                  Ajustar a domingo
                </button>
              </div>
            )}
          {(neKind === 'RETREAT' || neKind === 'ARTE_Y_ASANA') && (
            <label className="block">
              <span className="text-[10px] text-ink-stone">Paga y señal (€)</span>
              <input
                type="number"
                min={0}
                value={neDeposit}
                onChange={(e) => setNeDeposit(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
          )}
          <input
            type="text"
            value={neLocation}
            onChange={(e) => setNeLocation(e.target.value)}
            placeholder="Ubicación (ej. Espai Shaleta / Gallecs / Masía)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="flex items-center gap-2.5">
            {neCoverUrl ? (
              <img
                src={neCoverUrl}
                alt="Vista previa"
                className="w-16 h-11 rounded-xl object-cover border border-sand shrink-0"
              />
            ) : (
              <div className="w-16 h-11 rounded-xl bg-travertine border border-sand flex items-center justify-center text-[10px] text-ink-stone shrink-0">
                Auto
              </div>
            )}
            <label className="flex-1 py-2.5 px-3 rounded-xl bg-linen-ivory border border-sand text-[12px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
              <Camera className="w-4 h-4 text-terracotta" />
              <span>
                {neCoverUrl ? 'Cambiar foto elegida' : 'Subir foto propia (casa / evento)'}
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) compressEventPhoto(f, setNeCoverUrl);
                }}
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Crear evento
          </button>
        </form>
      </BottomSheet>

      {/* Publish Monthly Sunday Poll Sheet */}
      <BottomSheet
        open={pollSheetOpen}
        onClose={() => setPollSheetOpen(false)}
        title="Publicar encuesta mensual de Domingos"
        subtitle="Genera todos los domingos reales del mes en un toque"
      >
        <form onSubmit={handleSubmitMonthlyPoll} className="space-y-3.5">
          {/* Month selector */}
          <div className="flex items-center justify-between p-2.5 rounded-2xl bg-travertine border border-sand">
            <button
              type="button"
              aria-label="Mes anterior borrador"
              onClick={() => handleChangeDraftPollMonth(shiftYearMonth(pollDraftMonth, -1))}
              className="w-8 h-8 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="font-serif text-[20px] text-ink-obsidian">
              {formatMonthYearLabel(pollDraftMonth, 'es')}
            </span>
            <button
              type="button"
              aria-label="Mes siguiente borrador"
              onClick={() => handleChangeDraftPollMonth(shiftYearMonth(pollDraftMonth, 1))}
              className="w-8 h-8 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-2">
            {pollDraftRows.map((row, idx) => {
              const alreadyPublished = activeSundayByDate.has(row.dateKey);
              return (
                <div
                  key={row.dateKey}
                  className={`p-3 rounded-2xl border flex items-center justify-between gap-2 ${
                    alreadyPublished
                      ? 'bg-travertine/60 border-sand/70 opacity-75'
                      : row.enabled
                        ? 'bg-linen-ivory border-terracotta/35'
                        : 'bg-linen-canvas border-sand/70 opacity-70'
                  }`}
                >
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      disabled={alreadyPublished}
                      checked={alreadyPublished ? false : row.enabled}
                      onChange={(e) => {
                        const checked = e.target.checked;
                        setPollDraftRows((curr) =>
                          curr.map((r, i) => (i === idx ? { ...r, enabled: checked } : r))
                        );
                      }}
                    />
                    <div className="min-w-0">
                      <p className="text-[12.5px] font-semibold text-ink-obsidian tabular-nums">
                        {formatHumanDate(row.dateKey, 'es')}
                      </p>
                      {alreadyPublished && (
                        <span className="inline-block text-[10px] font-semibold text-eucalyptus-deep">
                          Ya publicado
                        </span>
                      )}
                    </div>
                  </label>

                  {!alreadyPublished && (
                    <div className="inline-flex p-0.5 rounded-full bg-travertine border border-sand shrink-0">
                      {(
                        [
                          ['SUNDAY_INDOOR', 'Sala (20 €)'],
                          ['SUNDAY_GALLECS', 'Gallecs (15 €)'],
                        ] as const
                      ).map(([kind, label]) => (
                        <button
                          key={kind}
                          type="button"
                          onClick={() =>
                            setPollDraftRows((curr) =>
                              curr.map((r, i) => (i === idx ? { ...r, kind } : r))
                            )
                          }
                          className={`px-2 py-1 rounded-full text-[10px] font-semibold transition-colors ${
                            row.kind === kind
                              ? 'bg-ink-obsidian text-linen-ivory'
                              : 'text-ink-stone'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <label className="flex items-center gap-2 text-[12px] text-ink-earth px-1">
            <input
              type="checkbox"
              checked={pollNotifyStudents}
              onChange={(e) => setPollNotifyStudents(e.target.checked)}
            />
            <span>Enviar aviso a todo el alumnado</span>
          </label>

          {(() => {
            const countToCreate = pollDraftRows.filter(
              (r) => r.enabled && !activeSundayByDate.has(r.dateKey)
            ).length;
            return (
              <button
                type="submit"
                disabled={countToCreate === 0}
                className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
              >
                {countToCreate === 0
                  ? 'Todos los domingos ya publicados'
                  : `Publicar encuesta (${countToCreate} ${countToCreate === 1 ? 'domingo' : 'domingos'})`}
              </button>
            );
          })()}
        </form>
      </BottomSheet>

      {/* Sunday Cancel Confirmation Sheet */}
      <BottomSheet
        open={Boolean(sundayCancelTarget)}
        onClose={() => setSundayCancelTarget(null)}
        title="Cancelar sesión de domingo"
        subtitle={sundayCancelTarget?.title}
      >
        <div className="space-y-3">
          <p className="text-[12px] text-ink-earth leading-relaxed">
            Elige cómo resolver las plazas ya abonadas por lluvia o falta de quórum mínimo (7 px):
          </p>
          <button
            type="button"
            onClick={() => {
              if (sundayCancelTarget) cancelSundayEventAdmin(sundayCancelTarget.id, 'VOUCHER');
              setSundayCancelTarget(null);
            }}
            className="w-full py-3 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y emitir bono próximo domingo
          </button>
          <button
            type="button"
            onClick={() => {
              if (sundayCancelTarget) cancelSundayWithRefunds(sundayCancelTarget.id);
              setSundayCancelTarget(null);
            }}
            className="w-full py-3 rounded-full bg-clay text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y devolver dinero (reembolsos pendientes)
          </button>
        </div>
      </BottomSheet>

      {/* New Retreat House Sheet */}
      <BottomSheet
        open={houseSheetOpen}
        onClose={() => setHouseSheetOpen(false)}
        title="Nueva casa rural"
      >
        <form onSubmit={handleSaveHouse} className="space-y-3">
          <input
            required
            type="text"
            value={hName}
            onChange={(e) => setHName(e.target.value)}
            placeholder="Nombre de la masía / casa"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="text"
            value={hRegion}
            onChange={(e) => setHRegion(e.target.value)}
            placeholder="Comarca / población"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            {(['WHOLE_HOUSE', 'PER_PERSON'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setHModel(m)}
                className={`py-2 rounded-lg text-[11px] font-semibold ${
                  hModel === m ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                }`}
              >
                {m === 'WHOLE_HOUSE' ? 'Casa entera' : 'Por persona'}
              </button>
            ))}
          </div>
          {hModel === 'WHOLE_HOUSE' ? (
            <input
              type="number"
              value={hTotal}
              onChange={(e) => setHTotal(e.target.value)}
              placeholder="Precio casa entera (€)"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums"
            />
          ) : (
            <div className="space-y-2">
              <input
                type="number"
                value={hPerPax}
                onChange={(e) => setHPerPax(e.target.value)}
                placeholder="Precio / persona / noche (€)"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums"
              />
              <label className="flex items-center gap-2 text-[12px] text-ink-earth">
                <input
                  type="checkbox"
                  checked={hOrgPays}
                  onChange={(e) => setHOrgPays(e.target.checked)}
                />
                <span>El equipo organizador también paga por persona</span>
              </label>
            </div>
          )}
          <input
            type="number"
            value={hCap}
            onChange={(e) => setHCap(e.target.value)}
            placeholder="Capacidad máxima"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
          >
            Guardar en catálogo
          </button>
        </form>
      </BottomSheet>

      {/* Transfer Sunday Spot Modal */}
      <BottomSheet
        open={Boolean(transferModal)}
        onClose={() => setTransferModal(null)}
        title="Ceder plaza pagada"
        subtitle={`De ${transferModal?.fromName ?? ''} a otra persona (sin doble cobro)`}
      >
        <div className="space-y-3">
          <input
            type="text"
            value={trName}
            onChange={(e) => setTrName(e.target.value)}
            placeholder="Nombre de la nueva persona asistente"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="tel"
            value={trPhone}
            onChange={(e) => setTrPhone(e.target.value)}
            placeholder="Teléfono (+34...)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <button
            type="button"
            disabled={!trName.trim()}
            onClick={() => {
              if (transferModal) {
                transferSundaySpotAdmin(
                  transferModal.eventId,
                  transferModal.pid,
                  trName.trim(),
                  trPhone.trim()
                );
              }
              setTrName('');
              setTransferModal(null);
            }}
            className="w-full py-3 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold disabled:opacity-40"
          >
            Confirmar cesión
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
