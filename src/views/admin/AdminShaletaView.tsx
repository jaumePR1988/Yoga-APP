import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  EyeOff,
  MessageCircle,
  PackageCheck,
  Plus,
  Search,
  UserCheck,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../domain/financeMath';
import { formatWeekdayLong } from '../../domain/dateUtils';
import { buildWhatsAppUrl, filterVisibleRegularSessions } from '../../domain/quotaRules';
import type {
  PaymentMethod,
  RegularSession,
  ShaletaPlan,
  StudentRecord,
  Weekday,
} from '../../types/domain';
import { BottomSheet } from '../../components/shell/BottomSheet';

const MATERIAL_PRESETS = [
  'Rueda "Wheel"',
  '2 Bloques',
  'Cinta',
  'Manta / Bolster',
  'Pelota miofascial',
  'Calcetines',
];

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  BIZUM_P2P: 'Bizum',
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia',
};

const ROLE_BADGE_LABEL: Record<StudentRecord['role'], string> = {
  STUDENT: 'Miembro',
  COACH: 'Coach puntual',
  COFOUNDER: 'Cofundadora',
  ADMIN: 'Directora',
};

const ROLE_BADGE_STYLE: Record<StudentRecord['role'], string> = {
  STUDENT: 'bg-travertine text-ink-earth',
  COACH: 'bg-eucalyptus-soft text-eucalyptus-deep border border-eucalyptus/30',
  COFOUNDER: 'bg-terracotta-soft text-terracotta-dark border border-terracotta/30',
  ADMIN: 'bg-ink-obsidian text-linen-ivory',
};

export const AdminShaletaView: React.FC = () => {
  const { pick } = useI18n();
  const {
    state,
    toggleSessionCheckIn,
    markAllSessionPresent,
    generateNextMonthSessions,
    addExtraRegularSession,
    updateSessionLogistics,
    rescheduleRegularSession,
    cancelRegularSession,
    addDropInToSession,
    addStudent,
    updateStudentAdmin,
    markStudentPaidAdmin,
    setUserRoleAdmin,
  } = useAppState();

  const [seg, setSeg] = useState<'sessions' | 'students' | 'stats'>('sessions');
  const [stuFilter, setStuFilter] = useState<
    'ALL' | 'PLAN_2_DAYS' | 'PLAN_1_DAY' | 'DROP_IN' | 'NONE' | 'INJURY' | 'UNPAID'
  >('ALL');
  const [stuQuery, setStuQuery] = useState('');
  const [openSession, setOpenSession] = useState<RegularSession | null>(null);
  const [openStudent, setOpenStudent] = useState<StudentRecord | null>(null);
  const [dropName, setDropName] = useState('');
  const [dropPhone, setDropPhone] = useState('');
  const [dropInjury, setDropInjury] = useState('');
  const [dropMethod, setDropMethod] = useState<PaymentMethod>('CASH');
  const [newStuOpen, setNewStuOpen] = useState(false);

  // Add extra regular session sheet
  const [extraSessOpen, setExtraSessOpen] = useState(false);
  const [exDate, setExDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exStart, setExStart] = useState('19:00');
  const [exEnd, setExEnd] = useState('20:00');
  const [exCoachId, setExCoachId] = useState('admin-laura');

  // Session logistics (coach & extra material)
  const [editCoachId, setEditCoachId] = useState('admin-laura');
  const [editMaterial, setEditMaterial] = useState<string[]>([]);
  const [customMaterial, setCustomMaterial] = useState('');
  const [notifyLogistics, setNotifyLogistics] = useState(true);

  // Session reschedule / cancel drafts
  const [editSessDate, setEditSessDate] = useState('');
  const [editSessStart, setEditSessStart] = useState('20:00');
  const [editSessEnd, setEditSessEnd] = useState('21:00');
  const [editSessNotes, setEditSessNotes] = useState('');
  const [notifyAllOnEdit, setNotifyAllOnEdit] = useState(true);

  // Student detail local drafts
  const [editInjuries, setEditInjuries] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');
  const [stuPayMethod, setStuPayMethod] = useState<PaymentMethod>('CASH');

  // New student form
  const [nName, setNName] = useState('');
  const [nPhone, setNPhone] = useState('+346');
  const [nEmail, setNEmail] = useState('');
  const [nPlan, setNPlan] = useState<ShaletaPlan>('PLAN_1_DAY');
  const [nDays, setNDays] = useState<Weekday[]>(['TUE']);
  const [nInjury, setNInjury] = useState('');

  const availableCoaches = useMemo(() => {
    const coachUsers = state.students.filter((s) => s.role === 'COACH');
    return [
      { id: 'admin-laura', name: state.settings.founderName || 'Laura Griera' },
      ...coachUsers.map((c) => ({ id: c.id, name: c.fullName })),
    ];
  }, [state.students, state.settings.founderName]);

  const filteredStudents = state.students.filter((s) => {
    if (stuQuery.trim()) {
      const q = stuQuery.trim().toLowerCase();
      if (
        !s.fullName.toLowerCase().includes(q) &&
        !s.phoneE164.toLowerCase().includes(q) &&
        !s.injuries.toLowerCase().includes(q)
      ) {
        return false;
      }
    }
    if (stuFilter === 'PLAN_2_DAYS') return s.plan === 'PLAN_2_DAYS';
    if (stuFilter === 'PLAN_1_DAY') return s.plan === 'PLAN_1_DAY';
    if (stuFilter === 'DROP_IN') return s.plan === 'DROP_IN';
    if (stuFilter === 'NONE') return s.plan === 'NONE';
    if (stuFilter === 'INJURY') return Boolean(s.injuries);
    if (stuFilter === 'UNPAID') {
      return (
        (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS') &&
        s.monthlyPaymentStatus !== 'PAID'
      );
    }
    return true;
  });

  const liveSession = openSession
    ? state.sessions.find((s) => s.id === openSession.id) ?? openSession
    : null;
  const liveStudent = openStudent
    ? state.students.find((s) => s.id === openStudent.id) ?? openStudent
    : null;

  useEffect(() => {
    if (liveSession) {
      setEditSessDate(liveSession.dateKey);
      setEditSessStart(liveSession.startTime);
      setEditSessEnd(liveSession.endTime);
      setEditSessNotes(liveSession.notes);
      setNotifyAllOnEdit(true);
      setEditCoachId(liveSession.coachId || 'admin-laura');
      setEditMaterial(liveSession.extraMaterial ? [...liveSession.extraMaterial] : []);
      setCustomMaterial('');
      setNotifyLogistics(true);
    }
  }, [liveSession?.id]);

  useEffect(() => {
    if (liveStudent) {
      setEditInjuries(liveStudent.injuries);
      setEditAdminNotes(liveStudent.adminNotes);
      setStuPayMethod('CASH');
    }
  }, [liveStudent?.id]);

  const statsData = useMemo(() => {
    const tue = state.sessions.filter((s) => s.dayOfWeek === 'TUE');
    const thu = state.sessions.filter((s) => s.dayOfWeek === 'THU');
    const avg = (arr: RegularSession[]) =>
      arr.length === 0
        ? 0
        : Math.round(arr.reduce((sum, s) => sum + s.occupiedCount, 0) / arr.length);
    return [
      { day: 'Martes', media: avg(tue), max: 14 },
      { day: 'Jueves', media: avg(thu), max: 14 },
    ];
  }, [state.sessions]);

  const capacityBreakdown = useMemo(() => {
    const activeStudents = state.students.filter((s) => s.active && s.role === 'STUDENT');
    const twoDays = activeStudents.filter((s) => s.plan === 'PLAN_2_DAYS').length;
    const alternate = activeStudents.filter(
      (s) => s.plan === 'PLAN_1_DAY' && Boolean(s.isAlternate)
    ).length;
    const fixedTue = activeStudents.filter(
      (s) => s.plan === 'PLAN_1_DAY' && !s.isAlternate && s.assignedDays.includes('TUE')
    ).length;
    const fixedThu = activeStudents.filter(
      (s) => s.plan === 'PLAN_1_DAY' && !s.isAlternate && s.assignedDays.includes('THU')
    ).length;
    const eventsOnly = activeStudents.filter((s) => s.plan === 'NONE').length;
    return { twoDays, alternate, fixedTue, fixedThu, eventsOnly, capacity: 14 };
  }, [state.students]);

  const upcomingSessions = useMemo(
    () => filterVisibleRegularSessions(state.sessions).upcoming,
    [state.sessions]
  );

  const priceForPlan = (plan: ShaletaPlan) =>
    plan === 'PLAN_2_DAYS'
      ? state.settings.pricing.plan2DaysCents
      : plan === 'PLAN_1_DAY'
        ? state.settings.pricing.plan1DayCents
        : plan === 'DROP_IN'
          ? state.settings.pricing.dropInCents
          : 0;

  const toggleMaterialChip = (item: string) => {
    setEditMaterial((prev) =>
      prev.includes(item) ? prev.filter((x) => x !== item) : [...prev, item]
    );
  };

  const handleAddCustomMaterial = () => {
    const clean = customMaterial.trim();
    if (!clean) return;
    if (!editMaterial.includes(clean)) {
      setEditMaterial((prev) => [...prev, clean]);
    }
    setCustomMaterial('');
  };

  const handleCreateExtraSession = (e: React.FormEvent) => {
    e.preventDefault();
    if (!exDate) return;
    addExtraRegularSession(exDate, exStart || '19:00', exEnd || '20:00', exCoachId);
    setExtraSessOpen(false);
  };

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nName.trim()) return;
    const price = priceForPlan(nPlan);
    addStudent({
      fullName: nName.trim(),
      email: nEmail.trim() || 'miembro@shaleta.es',
      phoneE164: nPhone.trim(),
      role: 'STUDENT',
      plan: nPlan,
      assignedDays:
        nPlan === 'PLAN_2_DAYS' ? ['TUE', 'THU'] : nPlan === 'PLAN_1_DAY' ? nDays : [],
      monthlyPriceCents: price,
      monthlyPaymentStatus: 'UPCOMING',
      monthlyPaymentMonth: nPlan === 'NONE' ? '' : new Date().toISOString().slice(0, 7),
      injuries: nInjury.trim(),
      medicalNotes: '',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: '',
      active: true,
    });
    setNName('');
    setNEmail('');
    setNInjury('');
    setNewStuOpen(false);
  };

  const renderStudentPlanBadge = (st: StudentRecord) => {
    if (st.plan === 'PLAN_2_DAYS') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[10px] font-bold">
          2 días (M y J)
        </span>
      );
    }
    if (st.plan === 'PLAN_1_DAY' && st.isAlternate) {
      return (
        <span className="px-2 py-0.5 rounded-full bg-ochre-soft border border-ochre/40 text-ochre-deep text-[10px] font-bold">
          Flexible (M/J)
        </span>
      );
    }
    if (st.plan === 'PLAN_1_DAY') {
      const isThu = st.assignedDays.includes('THU') && !st.assignedDays.includes('TUE');
      return (
        <span className="px-2 py-0.5 rounded-full bg-travertine border border-sand text-ink-earth text-[10px] font-semibold">
          {isThu ? '1 día · Jueves' : '1 día · Martes'}
        </span>
      );
    }
    if (st.plan === 'DROP_IN') {
      return (
        <span className="px-2 py-0.5 rounded-full bg-travertine text-ink-stone text-[10px] font-semibold">
          Clase suelta
        </span>
      );
    }
    return (
      <span className="px-2 py-0.5 rounded-full bg-linen-logo border border-sand text-ink-stone text-[10px] font-semibold">
        Solo Eventos
      </span>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-travertine border border-sand">
        {([
          ['sessions', 'Sesiones'],
          ['students', 'Alumnado'],
          ['stats', 'Stats & Norma'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSeg(id)}
            className={`py-2 rounded-xl text-[11px] font-semibold transition-all ${
              seg === id ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {seg === 'sessions' && (() => {
        const { upcoming, recentCompleted } = filterVisibleRegularSessions(state.sessions);
        const renderSessCard = (sess: RegularSession, isPast = false) => {
          const injuries = sess.bookings.filter((b) => b.hasInjuryAlert).length;
          const isCancelled =
            sess.status === 'CANCELLED_STUDIO' || sess.status === 'CANCELLED_HOLIDAY';
          const dayLabel = formatWeekdayLong(sess.dateKey);
          const capDayLabel = dayLabel
            ? dayLabel.charAt(0).toUpperCase() + dayLabel.slice(1)
            : sess.dayOfWeek === 'TUE'
              ? 'Martes'
              : 'Jueves';
          const freeSpots = Math.max(0, sess.capacity - sess.occupiedCount);

          return (
            <button
              key={sess.id}
              type="button"
              onClick={() => setOpenSession(sess)}
              className={`w-full text-left p-3.5 rounded-2xl border shadow-card space-y-2 active:scale-[0.98] ${
                isCancelled
                  ? 'bg-clay-soft/45 border-clay/40 border-dashed opacity-85'
                  : isPast
                    ? 'bg-linen-ivory/75 border-sand/70'
                    : 'bg-linen-ivory border-sand'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                    {capDayLabel} · {sess.startTime}–{sess.endTime}
                    {sess.coachName && sess.coachId !== 'admin-laura'
                      ? ` · Coach: ${sess.coachName}`
                      : ''}
                    {sess.status === 'CANCELLED_HOLIDAY'
                      ? ' · Festivo'
                      : sess.status === 'CANCELLED_STUDIO'
                        ? ' · Anulada'
                        : isPast
                          ? ' · Realizada'
                          : ''}
                  </p>
                  <p
                    className={`text-[14px] font-semibold tabular-nums ${
                      isCancelled ? 'line-through text-ink-stone' : 'text-ink-obsidian'
                    }`}
                  >
                    {sess.dateKey}
                  </p>
                  {sess.notes && <p className="text-[11px] text-ink-stone">{sess.notes}</p>}
                </div>
                {isCancelled ? (
                  <span className="px-2.5 py-1 rounded-full bg-clay-soft text-clay text-[10px] font-bold shrink-0">
                    {sess.status === 'CANCELLED_HOLIDAY' ? 'Festivo' : 'Anulada'}
                  </span>
                ) : (
                  <div className="text-right shrink-0">
                    <span
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums inline-block ${
                        freeSpots === 0
                          ? 'bg-terracotta-soft text-terracotta-dark'
                          : 'bg-eucalyptus-soft text-eucalyptus-deep'
                      }`}
                    >
                      {sess.occupiedCount}/{sess.capacity}
                    </span>
                  </div>
                )}
              </div>

              {sess.extraMaterial && sess.extraMaterial.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {sess.extraMaterial.map((mat) => (
                    <span
                      key={mat}
                      className="px-2 py-0.5 rounded-full bg-ochre-soft/85 border border-ochre/30 text-ochre-deep text-[10px] font-semibold inline-flex items-center gap-1"
                    >
                      <PackageCheck className="w-3 h-3" />
                      <span>{mat}</span>
                    </span>
                  ))}
                </div>
              )}

              {injuries > 0 && (
                <p className="text-[11px] text-ochre-deep inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{injuries} {injuries === 1 ? 'persona' : 'personas'} con lesión</span>
                </p>
              )}
            </button>
          );
        };
        return (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setExDate(new Date().toISOString().slice(0, 10));
                  setExStart('19:00');
                  setExEnd('20:00');
                  setExCoachId('admin-laura');
                  setExtraSessOpen(true);
                }}
                className="py-2.5 px-3 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Añadir clase extra</span>
              </button>
              <button
                type="button"
                onClick={generateNextMonthSessions}
                className="py-2.5 px-3 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
              >
                <CalendarPlus className="w-3.5 h-3.5 text-terracotta" />
                <span>Generar mes sig.</span>
              </button>
            </div>
            <div className="space-y-2.5">{upcoming.map((s) => renderSessCard(s, false))}</div>
            {recentCompleted.length > 0 && (
              <div className="space-y-2">
                <p className="text-[10px] uppercase tracking-[0.16em] text-ink-stone font-semibold px-1">
                  Realizadas recientes (semana en curso · máx. 3)
                </p>
                {[...recentCompleted].reverse().map((s) => renderSessCard(s, true))}
              </div>
            )}
          </div>
        );
      })()}

      {seg === 'students' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[12px] text-ink-stone tabular-nums">
              {filteredStudents.length} personas
            </span>
            <button
              type="button"
              onClick={() => setNewStuOpen(true)}
              className="px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Añadir persona</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-stone absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={stuQuery}
              onChange={(e) => setStuQuery(e.target.value)}
              placeholder="Buscar persona por nombre, teléfono o lesión…"
              className="w-full rounded-full bg-linen-ivory border border-sand pl-8 pr-3 py-2 text-[12px] focus:outline-none focus:border-terracotta"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
            {([
              ['ALL', 'Todas'],
              ['PLAN_2_DAYS', `2d · ${formatEur(state.settings.pricing.plan2DaysCents)}`],
              ['PLAN_1_DAY', `1d · ${formatEur(state.settings.pricing.plan1DayCents)}`],
              ['NONE', 'Solo Eventos'],
              ['DROP_IN', `Suelta · ${formatEur(state.settings.pricing.dropInCents)}`],
              ['INJURY', 'Lesiones'],
              ['UNPAID', 'Pend. pago'],
            ] as const).map(([id, label]) => (
              <button
                key={id}
                type="button"
                onClick={() => setStuFilter(id)}
                className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border ${
                  stuFilter === id
                    ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                    : 'bg-linen-ivory border-sand text-ink-earth'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="space-y-2">
            {filteredStudents.map((st) => (
              <div
                key={st.id}
                className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => setOpenStudent(st)}
                  className="min-w-0 flex-1 text-left space-y-1"
                >
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                      {st.fullName}
                    </p>
                    {st.injuries && (
                      <span
                        className="w-2 h-2 rounded-full bg-ochre shrink-0"
                        title={st.injuries}
                      />
                    )}
                    {(st.role === 'COACH' || st.role === 'COFOUNDER' || st.role === 'ADMIN') && (
                      <span
                        className={`px-2 py-0.5 rounded-full text-[9px] font-bold ${ROLE_BADGE_STYLE[st.role]}`}
                      >
                        {ROLE_BADGE_LABEL[st.role]}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {renderStudentPlanBadge(st)}
                    {(st.plan === 'PLAN_1_DAY' || st.plan === 'PLAN_2_DAYS') && (
                      <span
                        className={`text-[10px] font-semibold tabular-nums ${
                          st.monthlyPaymentStatus === 'PAID'
                            ? 'text-eucalyptus-deep'
                            : 'text-ochre-deep'
                        }`}
                      >
                        {formatEur(st.monthlyPriceCents)} ·{' '}
                        {st.monthlyPaymentStatus === 'PAID' ? 'Pagado' : 'Pendiente'}
                      </span>
                    )}
                    {st.plan === 'NONE' && st.requestedPlan && (
                      <span className="text-[10px] text-terracotta-dark font-semibold">
                        Solicita {st.requestedPlan === 'PLAN_2_DAYS' ? '2d' : '1d'}
                      </span>
                    )}
                  </div>
                </button>
                <a
                  href={buildWhatsAppUrl(st.phoneE164, `Hola ${st.fullName.split(' ')[0]}!`)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`WhatsApp a ${st.fullName}`}
                  className="w-9 h-9 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep flex items-center justify-center shrink-0"
                >
                  <MessageCircle className="w-4 h-4" />
                </a>
              </div>
            ))}
          </div>
        </div>
      )}

      {seg === 'stats' && (
        <div className="space-y-4">
          {/* Plazas libres en tiempo real */}
          <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="font-serif text-[20px] text-ink-obsidian">
                Plazas libres en tiempo real
              </h3>
              <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-travertine text-ink-earth tabular-nums">
                Aforo máx. {capacityBreakdown.capacity}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="p-3 rounded-xl bg-linen-canvas border border-sand/80">
                <p className="text-[10px] text-ink-stone uppercase">Fijas Martes</p>
                <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                  {capacityBreakdown.fixedTue}
                </p>
                <p className="text-[10px] text-ink-earth mt-0.5 tabular-nums">
                  Con 2d: {capacityBreakdown.fixedTue + capacityBreakdown.twoDays}/
                  {capacityBreakdown.capacity}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-linen-canvas border border-sand/80">
                <p className="text-[10px] text-ink-stone uppercase">Fijas Jueves</p>
                <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                  {capacityBreakdown.fixedThu}
                </p>
                <p className="text-[10px] text-ink-earth mt-0.5 tabular-nums">
                  Con 2d: {capacityBreakdown.fixedThu + capacityBreakdown.twoDays}/
                  {capacityBreakdown.capacity}
                </p>
              </div>
              <div className="p-3 rounded-xl bg-eucalyptus-soft/60 border border-eucalyptus/30">
                <p className="text-[10px] text-eucalyptus-deep uppercase font-semibold">
                  2 días (M y J)
                </p>
                <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                  {capacityBreakdown.twoDays}
                </p>
                <p className="text-[10px] text-eucalyptus-deep mt-0.5">Fijas ambos días</p>
              </div>
              <div className="p-3 rounded-xl bg-ochre-soft/75 border border-ochre/35">
                <p className="text-[10px] text-ochre-deep uppercase font-semibold">
                  Flexibles (M/J)
                </p>
                <p className="font-serif text-[24px] leading-none tabular-nums text-ink-obsidian mt-1">
                  {capacityBreakdown.alternate}
                </p>
                <p className="text-[10px] text-ochre-deep mt-0.5">Solo visible para Laura</p>
              </div>
            </div>

            <div className="space-y-1.5 pt-1">
              <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                Próximas sesiones ({upcomingSessions.length})
              </p>
              {upcomingSessions.slice(0, 8).map((sess) => {
                const free = Math.max(0, sess.capacity - sess.occupiedCount);
                const isCancelled =
                  sess.status === 'CANCELLED_HOLIDAY' || sess.status === 'CANCELLED_STUDIO';
                return (
                  <div
                    key={sess.id}
                    className="p-2.5 rounded-xl bg-linen-canvas border border-sand/70 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[12px] font-semibold text-ink-obsidian tabular-nums">
                        {formatWeekdayLong(sess.dateKey)} · {sess.dateKey}
                      </p>
                      <p className="text-[10px] text-ink-stone tabular-nums">
                        {sess.startTime}–{sess.endTime} · {sess.occupiedCount}/{sess.capacity}
                      </p>
                    </div>
                    {isCancelled ? (
                      <span className="px-2.5 py-1 rounded-full bg-clay-soft text-clay text-[10px] font-bold shrink-0">
                        {sess.status === 'CANCELLED_HOLIDAY' ? 'Festivo' : 'Anulada'}
                      </span>
                    ) : free === 0 ? (
                      <span className="px-2.5 py-1 rounded-full bg-terracotta-soft text-terracotta-dark text-[10px] font-bold shrink-0">
                        Completo
                      </span>
                    ) : (
                      <span className="px-2.5 py-1 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[10px] font-bold tabular-nums shrink-0">
                        {free} {free === 1 ? 'plaza libre ahora' : 'plazas libres ahora'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2">
            <h3 className="font-serif text-[20px] text-ink-obsidian">
              Ocupación media (máx. 14 px)
            </h3>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statsData}>
                  <XAxis
                    dataKey="day"
                    tick={{ fontSize: 11, fill: '#5B544C' }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <YAxis
                    domain={[0, 14]}
                    tick={{ fontSize: 11, fill: '#6F685E' }}
                    axisLine={false}
                    tickLine={false}
                    width={24}
                  />
                  <Tooltip />
                  <Bar dataKey="media" name="Media asistentes" fill="#6E8268" radius={[8, 8, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: '2 días', count: state.students.filter((s) => s.plan === 'PLAN_2_DAYS').length },
              { label: '1 día', count: state.students.filter((s) => s.plan === 'PLAN_1_DAY').length },
              { label: 'Con lesión', count: state.students.filter((s) => Boolean(s.injuries)).length },
            ].map((k) => (
              <div key={k.label} className="p-3 rounded-2xl bg-linen-ivory border border-sand">
                <p className="font-serif text-[26px] leading-none tabular-nums text-ink-obsidian">
                  {k.count}
                </p>
                <p className="text-[10px] text-ink-stone mt-1">{k.label}</p>
              </div>
            ))}
          </div>

          <div className="space-y-2">
            <h3 className="font-serif text-[20px] text-ink-obsidian">Normativa publicada</h3>
            {state.settings.normativaSections.map((sec) => (
              <div key={sec.id} className="p-3 rounded-2xl bg-linen-ivory border border-sand">
                <p className="text-[12px] font-semibold text-ink-obsidian">{pick(sec.title)}</p>
                <p className="text-[11px] text-ink-earth mt-0.5">{pick(sec.body)}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Extra Regular Session Sheet */}
      <BottomSheet
        open={extraSessOpen}
        onClose={() => setExtraSessOpen(false)}
        title="Añadir clase extra"
        subtitle={`Recalcula automáticamente la sala (${formatEur(state.settings.hourlyRoomCostCents)}/h)`}
      >
        <form onSubmit={handleCreateExtraSession} className="space-y-3">
          <label className="block">
            <span className="text-[11px] font-semibold text-ink-stone">
              Fecha ({formatWeekdayLong(exDate)})
            </span>
            <input
              required
              type="date"
              value={exDate}
              onChange={(e) => setExDate(e.target.value)}
              className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] tabular-nums"
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">Hora inicio</span>
              <input
                required
                type="time"
                value={exStart}
                onChange={(e) => setExStart(e.target.value)}
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">Hora fin</span>
              <input
                required
                type="time"
                value={exEnd}
                onChange={(e) => setExEnd(e.target.value)}
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] tabular-nums"
              />
            </label>
          </div>
          <label className="block">
            <span className="text-[11px] font-semibold text-ink-stone">Coach de la sesión</span>
            <select
              value={exCoachId}
              onChange={(e) => setExCoachId(e.target.value)}
              className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[12px]"
            >
              {availableCoaches.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
          >
            Crear clase extra y actualizar costes
          </button>
        </form>
      </BottomSheet>

      {/* Session Roster, Logistics & Reschedule Sheet */}
      <BottomSheet
        open={Boolean(liveSession)}
        onClose={() => setOpenSession(null)}
        title={`Sesión ${liveSession?.dateKey ?? ''}`}
        subtitle={`Aforo ${liveSession?.occupiedCount ?? 0} / ${liveSession?.capacity ?? 14}`}
      >
        {liveSession && (
          <div className="space-y-4">
            <button
              type="button"
              onClick={() => markAllSessionPresent(liveSession.id)}
              className="w-full py-2 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95"
            >
              <CheckCheck className="w-3.5 h-3.5" />
              <span>Marcar asistencia grupal</span>
            </button>

            {/* Logistics: Coach puntual + Extra material */}
            <div className="p-3.5 rounded-2xl bg-linen-logo/65 border border-sand space-y-3">
              <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-terracotta" />
                <span>Logística de la clase (Coach y Material)</span>
              </p>

              <label className="block">
                <span className="text-[11px] font-semibold text-ink-stone">
                  Asignar Coach puntual
                </span>
                <select
                  value={editCoachId}
                  onChange={(e) => setEditCoachId(e.target.value)}
                  className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                >
                  {availableCoaches.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </label>

              <div className="space-y-2">
                <span className="text-[11px] font-semibold text-ink-stone block">
                  Material extra para esta clase
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {Array.from(new Set([...MATERIAL_PRESETS, ...editMaterial])).map((mat) => {
                    const active = editMaterial.includes(mat);
                    return (
                      <button
                        key={mat}
                        type="button"
                        onClick={() => toggleMaterialChip(mat)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold border transition-colors ${
                          active
                            ? 'bg-terracotta text-linen-ivory border-terracotta'
                            : 'bg-linen-ivory border-sand text-ink-earth'
                        }`}
                      >
                        {mat}
                      </button>
                    );
                  })}
                </div>
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    value={customMaterial}
                    onChange={(e) => setCustomMaterial(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddCustomMaterial();
                      }
                    }}
                    placeholder="Otro material (ej. Aceite esencial)…"
                    className="flex-1 rounded-xl bg-linen-ivory border border-sand px-2.5 py-1.5 text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={handleAddCustomMaterial}
                    className="px-3 py-1.5 rounded-xl bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                  >
                    Añadir
                  </button>
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-ink-earth">
                <input
                  type="checkbox"
                  checked={notifyLogistics}
                  onChange={(e) => setNotifyLogistics(e.target.checked)}
                  className="accent-[#B86B52] w-4 h-4"
                />
                <span>Avisar a quienes asisten</span>
              </label>

              <button
                type="button"
                onClick={() => {
                  const chosenCoach = availableCoaches.find((c) => c.id === editCoachId);
                  updateSessionLogistics(liveSession.id, {
                    coachId: editCoachId,
                    coachName: chosenCoach?.name,
                    extraMaterial: editMaterial,
                    notifyAttendees: notifyLogistics,
                  });
                }}
                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold active:scale-[0.98]"
              >
                Guardar coach y material
              </button>
            </div>

            <div className="space-y-2">
              {liveSession.bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                      {b.studentName}
                    </p>
                    {b.hasInjuryAlert && (
                      <p className="text-[11px] text-ochre-deep">{b.injurySafetyNote}</p>
                    )}
                    {b.isFifthWeekDropIn && (
                      <span className="text-[10px] text-terracotta font-semibold">
                        Clase suelta ({formatEur(state.settings.pricing.dropInCents)})
                      </span>
                    )}
                  </div>
                  {b.status === 'ABSENCE_NOTIFIED' ? (
                    <span className="px-2.5 py-1 rounded-full bg-clay-soft text-clay text-[10px] font-semibold shrink-0">
                      Ausencia avisada
                    </span>
                  ) : (
                    <button
                      type="button"
                      onClick={() => toggleSessionCheckIn(liveSession.id, b.id)}
                      className={`px-3 py-1.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 ${
                        b.status === 'ATTENDED'
                          ? 'bg-eucalyptus text-linen-ivory'
                          : 'bg-travertine border border-sand text-ink-earth'
                      }`}
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>{b.status === 'ATTENDED' ? 'Asistida' : 'Pasar lista'}</span>
                    </button>
                  )}
                </div>
              ))}
            </div>

            <div className="p-3.5 rounded-2xl bg-travertine border border-sand space-y-2.5">
              <p className="text-[12px] font-semibold text-ink-obsidian">
                + Añadir clase suelta ({formatEur(state.settings.pricing.dropInCents)})
              </p>
              <input
                type="text"
                value={dropName}
                onChange={(e) => setDropName(e.target.value)}
                placeholder="Nombre"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="tel"
                  value={dropPhone}
                  onChange={(e) => setDropPhone(e.target.value)}
                  placeholder="Teléfono"
                  className="rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                />
                <input
                  type="text"
                  value={dropInjury}
                  onChange={(e) => setDropInjury(e.target.value)}
                  placeholder="Lesión (opcional)"
                  className="rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                />
              </div>
              <div className="grid grid-cols-3 p-0.5 rounded-xl bg-linen-ivory border border-sand">
                {(['CASH', 'BANK_TRANSFER', 'BIZUM_P2P'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setDropMethod(m)}
                    className={`py-1 rounded-lg text-[10px] font-semibold ${
                      dropMethod === m
                        ? 'bg-ink-obsidian text-linen-ivory'
                        : 'text-ink-stone'
                    }`}
                  >
                    {m === 'BANK_TRANSFER' ? 'Transf.' : PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
              <button
                type="button"
                disabled={!dropName.trim() || liveSession.occupiedCount >= liveSession.capacity}
                onClick={() => {
                  addDropInToSession(
                    liveSession.id,
                    dropName.trim(),
                    dropPhone.trim(),
                    dropInjury.trim(),
                    dropMethod
                  );
                  setDropName('');
                  setDropPhone('');
                  setDropInjury('');
                }}
                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold disabled:opacity-40"
              >
                Añadir plaza suelta ({formatEur(state.settings.pricing.dropInCents)})
              </button>
            </div>

            {/* Reschedule or Cancel Individual Session + Auto Notify All Students */}
            <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[12px] font-semibold text-ink-obsidian">
                  Cambiar fecha/hora o anular sesión
                </p>
                {liveSession.status === 'CANCELLED_STUDIO' && (
                  <span className="px-2 py-0.5 rounded-full bg-clay-soft text-clay text-[10px] font-semibold">
                    Anulada
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <input
                  type="date"
                  value={editSessDate}
                  onChange={(e) => setEditSessDate(e.target.value)}
                  className="col-span-2 rounded-xl bg-linen-canvas border border-sand px-2.5 py-2 text-[12px] tabular-nums"
                />
                <input
                  type="time"
                  value={editSessStart}
                  onChange={(e) => setEditSessStart(e.target.value)}
                  className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                />
                <input
                  type="time"
                  value={editSessEnd}
                  onChange={(e) => setEditSessEnd(e.target.value)}
                  className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                />
              </div>
              <input
                type="text"
                value={editSessNotes}
                onChange={(e) => setEditSessNotes(e.target.value)}
                placeholder="Motivo o nota para el alumnado…"
                className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
              />
              <label className="flex items-center gap-2 text-[11px] text-ink-earth">
                <input
                  type="checkbox"
                  checked={notifyAllOnEdit}
                  onChange={(e) => setNotifyAllOnEdit(e.target.checked)}
                  className="accent-[#B86B52] w-4 h-4"
                />
                <span>Enviar aviso automático al alumnado en la app</span>
              </label>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() =>
                    rescheduleRegularSession(liveSession.id, {
                      dateKey: editSessDate || liveSession.dateKey,
                      startTime: editSessStart || liveSession.startTime,
                      endTime: editSessEnd || liveSession.endTime,
                      notes: editSessNotes.trim(),
                      notifyAll: notifyAllOnEdit,
                    })
                  }
                  className="flex-1 py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold active:scale-[0.98]"
                >
                  Guardar cambio
                </button>
                <button
                  type="button"
                  onClick={() =>
                    cancelRegularSession(liveSession.id, editSessNotes.trim(), notifyAllOnEdit)
                  }
                  className={`px-3.5 py-2.5 rounded-full text-[11px] font-semibold active:scale-[0.98] ${
                    liveSession.status === 'CANCELLED_STUDIO'
                      ? 'bg-eucalyptus text-linen-ivory'
                      : 'bg-clay-soft text-clay border border-clay/30'
                  }`}
                >
                  {liveSession.status === 'CANCELLED_STUDIO' ? 'Reactivar' : 'Anular sesión'}
                </button>
              </div>
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  liveSession.status === 'CANCELLED_STUDIO'
                    ? `¡Hola! Aviso de Shaleta: la clase del ${liveSession.dateKey} (${liveSession.startTime}–${liveSession.endTime}) queda anulada. ${editSessNotes.trim() || 'Disculpad las molestias!'}`
                    : `¡Hola! Aviso de Shaleta: la clase del ${liveSession.dateKey} pasa al ${editSessDate} (${editSessStart}–${editSessEnd}). ${editSessNotes.trim()}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-2 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>Difundir también por WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </BottomSheet>

      {/* Student Detail Sheet */}
      <BottomSheet
        open={Boolean(liveStudent)}
        onClose={() => setOpenStudent(null)}
        title={liveStudent?.fullName}
        subtitle={liveStudent?.phoneE164}
      >
        {liveStudent && (
          <div className="space-y-3.5">
            {/* Confirm Monthly Payment with inline Method Selector */}
            <div className="p-3.5 rounded-2xl bg-linen-logo/65 border border-sand space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-ink-obsidian">
                  Confirmar cuota pagada
                </span>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    liveStudent.monthlyPaymentStatus === 'PAID'
                      ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                      : 'bg-ochre-soft text-ochre-deep'
                  }`}
                >
                  {liveStudent.monthlyPaymentStatus === 'PAID' ? 'Pagado ✓' : 'Pendiente'}
                </span>
              </div>

              <div className="grid grid-cols-3 p-0.5 rounded-xl bg-linen-ivory border border-sand">
                {(['CASH', 'BANK_TRANSFER', 'BIZUM_P2P'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setStuPayMethod(m)}
                    className={`py-1.5 rounded-lg text-[10px] font-semibold ${
                      stuPayMethod === m
                        ? 'bg-ink-obsidian text-linen-ivory'
                        : 'text-ink-stone'
                    }`}
                  >
                    {PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => markStudentPaidAdmin(liveStudent.id, stuPayMethod)}
                  className="flex-1 py-2.5 rounded-full bg-eucalyptus text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                >
                  Registrar pago ({PAYMENT_METHOD_LABEL[stuPayMethod]})
                </button>
                <a
                  href={buildWhatsAppUrl(
                    liveStudent.phoneE164,
                    `Hola ${liveStudent.fullName.split(' ')[0]}!`
                  )}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-3.5 py-2.5 rounded-full bg-linen-ivory border border-sand text-[12px] font-semibold inline-flex items-center gap-1"
                >
                  <MessageCircle className="w-4 h-4 text-eucalyptus-deep" />
                  <span>WA</span>
                </a>
              </div>
              {liveStudent.monthlyPaymentStatus === 'PAID' && (
                <button
                  type="button"
                  onClick={() =>
                    updateStudentAdmin(liveStudent.id, { monthlyPaymentStatus: 'REMINDER_SENT' })
                  }
                  className="w-full py-1.5 rounded-full border border-sand text-[10px] font-semibold text-ink-stone"
                >
                  Volver a marcar como pendiente
                </button>
              )}
            </div>

            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">Tarifa</span>
              <select
                value={liveStudent.plan}
                onChange={(e) => {
                  const p = e.target.value as ShaletaPlan;
                  updateStudentAdmin(liveStudent.id, {
                    plan: p,
                    monthlyPriceCents: priceForPlan(p),
                    isAlternate: p === 'PLAN_1_DAY' ? liveStudent.isAlternate : false,
                    assignedDays:
                      p === 'PLAN_2_DAYS'
                        ? ['TUE', 'THU']
                        : p === 'PLAN_1_DAY'
                          ? [liveStudent.assignedDays[0] ?? 'TUE']
                          : [],
                  });
                }}
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
              >
                <option value="PLAN_2_DAYS">
                  2 días / semana ({formatEur(state.settings.pricing.plan2DaysCents)})
                </option>
                <option value="PLAN_1_DAY">
                  1 día / semana ({formatEur(state.settings.pricing.plan1DayCents)})
                </option>
                <option value="DROP_IN">
                  Clase suelta ({formatEur(state.settings.pricing.dropInCents)})
                </option>
                <option value="NONE">Solo Eventos (sin cuota Shaleta)</option>
              </select>
            </label>

            {liveStudent.plan === 'PLAN_1_DAY' && (
              <div className="space-y-2.5">
                <div className="space-y-1">
                  <span className="text-[11px] font-semibold text-ink-stone">Día asignado</span>
                  <div className="flex gap-2">
                    {(['TUE', 'THU'] as Weekday[]).map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => updateStudentAdmin(liveStudent.id, { assignedDays: [d] })}
                        className={`flex-1 py-2 rounded-xl border text-[12px] font-semibold ${
                          liveStudent.assignedDays.includes(d)
                            ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark'
                            : 'bg-linen-ivory border-sand text-ink-earth'
                        }`}
                      >
                        {d === 'TUE' ? 'Martes' : 'Jueves'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Laura-exclusive Alterna toggle */}
                <div className="p-3 rounded-2xl bg-ochre-soft/65 border border-ochre/35 flex items-start justify-between gap-3">
                  <div className="space-y-0.5">
                    <p className="text-[12px] font-semibold text-ink-obsidian leading-snug">
                      Permitir alternar Martes o Jueves indistintamente
                    </p>
                    <p className="text-[10px] text-ochre-deep font-medium inline-flex items-center gap-1">
                      <EyeOff className="w-3 h-3" />
                      <span>Invisible para el alumnado</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(liveStudent.isAlternate)}
                    onClick={() =>
                      updateStudentAdmin(liveStudent.id, {
                        isAlternate: !liveStudent.isAlternate,
                      })
                    }
                    className={`w-11 h-6 rounded-full transition-colors p-0.5 shrink-0 ${
                      liveStudent.isAlternate ? 'bg-terracotta' : 'bg-sand'
                    }`}
                  >
                    <span
                      className={`block w-5 h-5 rounded-full bg-linen-ivory shadow-sm transition-transform ${
                        liveStudent.isAlternate ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>
              </div>
            )}

            {/* App Role selector */}
            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">Rol en la app</span>
              <select
                value={liveStudent.role}
                onChange={(e) =>
                  setUserRoleAdmin(liveStudent.id, e.target.value as StudentRecord['role'])
                }
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
              >
                <option value="STUDENT">Miembro</option>
                <option value="COACH">Coach puntual</option>
                <option value="COFOUNDER">Cofundadora Arte y Asana</option>
                <option value="ADMIN">Directora</option>
              </select>
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">Lesiones</span>
              <input
                type="text"
                value={editInjuries}
                onChange={(e) => setEditInjuries(e.target.value)}
                placeholder="Ej. molestia lumbar, rodilla…"
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
              />
            </label>

            <label className="block">
              <span className="text-[11px] font-semibold text-ink-stone">
                Notas privadas de Laura
              </span>
              <textarea
                rows={2}
                value={editAdminNotes}
                onChange={(e) => setEditAdminNotes(e.target.value)}
                placeholder="Observaciones internas…"
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
              />
            </label>

            <button
              type="button"
              onClick={() =>
                updateStudentAdmin(liveStudent.id, {
                  injuries: editInjuries.trim(),
                  adminNotes: editAdminNotes.trim(),
                })
              }
              className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
            >
              Guardar ficha
            </button>
          </div>
        )}
      </BottomSheet>

      {/* New Student Sheet */}
      <BottomSheet
        open={newStuOpen}
        onClose={() => setNewStuOpen(false)}
        title="Alta en Shaleta"
      >
        <form onSubmit={handleCreateStudent} className="space-y-3">
          <input
            required
            type="text"
            value={nName}
            onChange={(e) => setNName(e.target.value)}
            placeholder="Nombre completo"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="tel"
            value={nPhone}
            onChange={(e) => setNPhone(e.target.value)}
            placeholder="Teléfono (+34...)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="email"
            value={nEmail}
            onChange={(e) => setNEmail(e.target.value)}
            placeholder="Email"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <select
            value={nPlan}
            onChange={(e) => setNPlan(e.target.value as ShaletaPlan)}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          >
            <option value="PLAN_1_DAY">
              1 día / semana ({formatEur(state.settings.pricing.plan1DayCents)})
            </option>
            <option value="PLAN_2_DAYS">
              2 días / semana ({formatEur(state.settings.pricing.plan2DaysCents)})
            </option>
            <option value="DROP_IN">
              Clase suelta ({formatEur(state.settings.pricing.dropInCents)})
            </option>
            <option value="NONE">Solo Eventos (sin cuota Shaleta)</option>
          </select>
          {nPlan === 'PLAN_1_DAY' && (
            <div className="flex gap-2">
              {(['TUE', 'THU'] as Weekday[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setNDays([d])}
                  className={`flex-1 py-2 rounded-xl border text-[12px] font-semibold ${
                    nDays.includes(d)
                      ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark'
                      : 'bg-linen-ivory border-sand'
                  }`}
                >
                  {d === 'TUE' ? 'Martes' : 'Jueves'}
                </button>
              ))}
            </div>
          )}
          <input
            type="text"
            value={nInjury}
            onChange={(e) => setNInjury(e.target.value)}
            placeholder="Lesiones / avisos (opcional)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
          >
            Guardar persona ({nPlan === 'NONE' ? 'Solo Eventos' : formatEur(priceForPlan(nPlan))})
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
