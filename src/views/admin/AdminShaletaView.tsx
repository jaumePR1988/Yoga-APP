import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  CalendarPlus,
  CheckCheck,
  CheckCircle2,
  MessageCircle,
  Plus,
  Search,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../domain/financeMath';
import { buildWhatsAppUrl, filterVisibleRegularSessions } from '../../domain/quotaRules';
import type { RegularSession, ShaletaPlan, StudentRecord, Weekday } from '../../types/domain';
import { BottomSheet } from '../../components/shell/BottomSheet';

export const AdminShaletaView: React.FC = () => {
  const { pick } = useI18n();
  const {
    state,
    toggleSessionCheckIn,
    markAllSessionPresent,
    generateNextMonthSessions,
    rescheduleRegularSession,
    cancelRegularSession,
    addDropInToSession,
    addStudent,
    updateStudentAdmin,
  } = useAppState();

  const [seg, setSeg] = useState<'sessions' | 'students' | 'stats'>('sessions');
  const [stuFilter, setStuFilter] = useState<'ALL' | 'PLAN_2_DAYS' | 'PLAN_1_DAY' | 'DROP_IN' | 'INJURY' | 'UNPAID'>('ALL');
  const [stuQuery, setStuQuery] = useState('');
  const [openSession, setOpenSession] = useState<RegularSession | null>(null);
  const [openStudent, setOpenStudent] = useState<StudentRecord | null>(null);
  const [dropName, setDropName] = useState('');
  const [dropPhone, setDropPhone] = useState('');
  const [dropInjury, setDropInjury] = useState('');
  const [newStuOpen, setNewStuOpen] = useState(false);

  // Session reschedule / cancel drafts
  const [editSessDate, setEditSessDate] = useState('');
  const [editSessStart, setEditSessStart] = useState('20:00');
  const [editSessEnd, setEditSessEnd] = useState('21:00');
  const [editSessNotes, setEditSessNotes] = useState('');
  const [notifyAllOnEdit, setNotifyAllOnEdit] = useState(true);

  // Student detail local drafts (prevents toast spam on every keystroke)
  const [editInjuries, setEditInjuries] = useState('');
  const [editAdminNotes, setEditAdminNotes] = useState('');

  // New student form
  const [nName, setNName] = useState('');
  const [nPhone, setNPhone] = useState('+346');
  const [nEmail, setNEmail] = useState('');
  const [nPlan, setNPlan] = useState<ShaletaPlan>('PLAN_1_DAY');
  const [nDays, setNDays] = useState<Weekday[]>(['TUE']);
  const [nInjury, setNInjury] = useState('');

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
    if (stuFilter === 'INJURY') return Boolean(s.injuries);
    if (stuFilter === 'UNPAID') return s.monthlyPaymentStatus !== 'PAID';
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
    }
  }, [liveSession?.id]);

  useEffect(() => {
    if (liveStudent) {
      setEditInjuries(liveStudent.injuries);
      setEditAdminNotes(liveStudent.adminNotes);
    }
  }, [liveStudent?.id]);

  const statsData = useMemo(() => {
    const tue = state.sessions.filter((s) => s.dayOfWeek === 'TUE');
    const thu = state.sessions.filter((s) => s.dayOfWeek === 'THU');
    const avg = (arr: RegularSession[]) =>
      arr.length === 0 ? 0 : Math.round(arr.reduce((sum, s) => sum + s.occupiedCount, 0) / arr.length);
    return [
      { day: 'Martes', media: avg(tue), max: 14 },
      { day: 'Jueves', media: avg(thu), max: 14 },
    ];
  }, [state.sessions]);

  const priceForPlan = (plan: ShaletaPlan) =>
    plan === 'PLAN_2_DAYS'
      ? state.settings.pricing.plan2DaysCents
      : plan === 'PLAN_1_DAY'
        ? state.settings.pricing.plan1DayCents
        : state.settings.pricing.dropInCents;

  const handleCreateStudent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!nName.trim()) return;
    const price = priceForPlan(nPlan);
    addStudent({
      fullName: nName.trim(),
      email: nEmail.trim() || 'alumna@shaleta.es',
      phoneE164: nPhone.trim(),
      role: 'STUDENT',
      plan: nPlan,
      assignedDays: nPlan === 'PLAN_2_DAYS' ? ['TUE', 'THU'] : nPlan === 'DROP_IN' ? [] : nDays,
      monthlyPriceCents: price,
      monthlyPaymentStatus: 'UPCOMING',
      monthlyPaymentMonth: new Date().toISOString().slice(0, 7),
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

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-travertine border border-sand">
        {([
          ['sessions', 'Sesiones'],
          ['students', 'Alumnas'],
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
          const isCancelled = sess.status === 'CANCELLED_STUDIO';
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
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                    {sess.dayOfWeek === 'TUE' ? 'Martes' : 'Jueves'} · {sess.startTime}–{sess.endTime}
                    {isCancelled ? ' · Anulada (toca para reactivar)' : isPast ? ' · Realizada' : ''}
                  </p>
                  <p className={`text-[14px] font-semibold tabular-nums ${isCancelled ? 'line-through text-ink-stone' : 'text-ink-obsidian'}`}>
                    {sess.dateKey}
                  </p>
                  <p className="text-[11px] text-ink-stone">{sess.notes}</p>
                </div>
                {isCancelled ? (
                  <span className="px-2.5 py-1 rounded-full bg-clay-soft text-clay text-[10px] font-bold">
                    Anulada
                  </span>
                ) : (
                  <span className="px-2.5 py-1 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[11px] font-bold tabular-nums">
                    {sess.occupiedCount}/{sess.capacity}
                  </span>
                )}
              </div>
              {injuries > 0 && (
                <p className="text-[11px] text-ochre-deep inline-flex items-center gap-1">
                  <AlertTriangle className="w-3.5 h-3.5" />
                  <span>{injuries} alumnas con lesión</span>
                </p>
              )}
            </button>
          );
        };
        return (
          <div className="space-y-4">
            <button
              type="button"
              onClick={generateNextMonthSessions}
              className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
            >
              <CalendarPlus className="w-3.5 h-3.5 text-terracotta" />
              <span>Generar sesiones M/J del mes siguiente</span>
            </button>
            <div className="space-y-2.5">
              {upcoming.map((s) => renderSessCard(s, false))}
            </div>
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
              {filteredStudents.length} alumnas
            </span>
            <button
              type="button"
              onClick={() => setNewStuOpen(true)}
              className="px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Nueva alumna</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-ink-stone absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={stuQuery}
              onChange={(e) => setStuQuery(e.target.value)}
              placeholder="Buscar alumna por nombre, teléfono o lesión…"
              className="w-full rounded-full bg-linen-ivory border border-sand pl-8 pr-3 py-2 text-[12px] focus:outline-none focus:border-terracotta"
            />
          </div>
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
            {([
              ['ALL', 'Todas'],
              ['PLAN_2_DAYS', `2d · ${formatEur(state.settings.pricing.plan2DaysCents)}`],
              ['PLAN_1_DAY', `1d · ${formatEur(state.settings.pricing.plan1DayCents)}`],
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
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex items-center gap-1.5">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">{st.fullName}</p>
                    {st.injuries && <span className="w-2 h-2 rounded-full bg-ochre shrink-0" title={st.injuries} />}
                  </div>
                  <p className="text-[11px] text-ink-stone tabular-nums">
                    {st.plan === 'PLAN_2_DAYS'
                      ? `2d · ${formatEur(st.monthlyPriceCents)}`
                      : st.plan === 'PLAN_1_DAY'
                        ? `1d · ${formatEur(st.monthlyPriceCents)}`
                        : `Suelta · ${formatEur(state.settings.pricing.dropInCents)}`}{' '}
                    ·{' '}
                    <span className={st.monthlyPaymentStatus === 'PAID' ? 'text-eucalyptus-deep' : 'text-ochre-deep'}>
                      {st.monthlyPaymentStatus === 'PAID' ? 'Pagada' : 'Pendiente'}
                    </span>
                  </p>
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
          <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2">
            <h3 className="font-serif text-[20px] text-ink-obsidian">Ocupación media (máx. 14 px)</h3>
            <div className="h-44 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={statsData}>
                  <XAxis dataKey="day" tick={{ fontSize: 11, fill: '#5B544C' }} axisLine={false} tickLine={false} />
                  <YAxis domain={[0, 14]} tick={{ fontSize: 11, fill: '#6F685E' }} axisLine={false} tickLine={false} width={24} />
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
                <p className="font-serif text-[26px] leading-none tabular-nums text-ink-obsidian">{k.count}</p>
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

      {/* Session Roster & Add Drop-in Sheet */}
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
              <span>Marcar todas presentes</span>
            </button>
            <div className="space-y-2">
              {liveSession.bookings.map((b) => (
                <div
                  key={b.id}
                  className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">{b.studentName}</p>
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
              <button
                type="button"
                disabled={!dropName.trim() || liveSession.occupiedCount >= liveSession.capacity}
                onClick={() => {
                  addDropInToSession(liveSession.id, dropName.trim(), dropPhone.trim(), dropInjury.trim());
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
                placeholder="Motivo o nota para las alumnas…"
                className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
              />
              <label className="flex items-center gap-2 text-[11px] text-ink-earth">
                <input
                  type="checkbox"
                  checked={notifyAllOnEdit}
                  onChange={(e) => setNotifyAllOnEdit(e.target.checked)}
                  className="accent-[#B86B52] w-4 h-4"
                />
                <span>Enviar aviso automático a todas las alumnas en la app</span>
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
                    ? `Hola chicas! Aviso de Shaleta: la clase del ${liveSession.dateKey} (${liveSession.startTime}–${liveSession.endTime}) queda anulada. ${editSessNotes.trim() || 'Disculpad las molestias!'}`
                    : `Hola chicas! Aviso de Shaleta: la clase del ${liveSession.dateKey} pasa al ${editSessDate} (${editSessStart}–${editSessEnd}). ${editSessNotes.trim()}`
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
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() =>
                  updateStudentAdmin(liveStudent.id, {
                    monthlyPaymentStatus:
                      liveStudent.monthlyPaymentStatus === 'PAID' ? 'REMINDER_SENT' : 'PAID',
                  })
                }
                className={`flex-1 py-2.5 rounded-full text-[12px] font-semibold ${
                  liveStudent.monthlyPaymentStatus === 'PAID'
                    ? 'bg-eucalyptus-soft text-eucalyptus-deep border border-eucalyptus/40'
                    : 'bg-eucalyptus text-linen-ivory'
                }`}
              >
                {liveStudent.monthlyPaymentStatus === 'PAID' ? 'Cuota pagada ✓' : 'Marcar cuota pagada'}
              </button>
              <a
                href={buildWhatsAppUrl(liveStudent.phoneE164, `Hola ${liveStudent.fullName.split(' ')[0]}!`)}
                target="_blank"
                rel="noopener noreferrer"
                className="px-4 py-2.5 rounded-full bg-travertine border border-sand text-[12px] font-semibold inline-flex items-center gap-1"
              >
                <MessageCircle className="w-4 h-4 text-eucalyptus-deep" />
                <span>WA</span>
              </a>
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
                <option value="PLAN_2_DAYS">2 días / semana ({formatEur(state.settings.pricing.plan2DaysCents)})</option>
                <option value="PLAN_1_DAY">1 día / semana ({formatEur(state.settings.pricing.plan1DayCents)})</option>
                <option value="DROP_IN">Clase suelta ({formatEur(state.settings.pricing.dropInCents)})</option>
              </select>
            </label>

            {liveStudent.plan === 'PLAN_1_DAY' && (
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
            )}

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
              <span className="text-[11px] font-semibold text-ink-stone">Notas privadas de Laura</span>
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
      <BottomSheet open={newStuOpen} onClose={() => setNewStuOpen(false)} title="Nueva alumna Shaleta">
        <form onSubmit={handleCreateStudent} className="space-y-3">
          <input required type="text" value={nName} onChange={(e) => setNName(e.target.value)} placeholder="Nombre completo" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <input type="tel" value={nPhone} onChange={(e) => setNPhone(e.target.value)} placeholder="Teléfono (+34...)" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <input type="email" value={nEmail} onChange={(e) => setNEmail(e.target.value)} placeholder="Email" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <select value={nPlan} onChange={(e) => setNPlan(e.target.value as ShaletaPlan)} className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]">
            <option value="PLAN_1_DAY">1 día / semana ({formatEur(state.settings.pricing.plan1DayCents)})</option>
            <option value="PLAN_2_DAYS">2 días / semana ({formatEur(state.settings.pricing.plan2DaysCents)})</option>
            <option value="DROP_IN">Clase suelta ({formatEur(state.settings.pricing.dropInCents)})</option>
          </select>
          {nPlan === 'PLAN_1_DAY' && (
            <div className="flex gap-2">
              {(['TUE', 'THU'] as Weekday[]).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setNDays([d])}
                  className={`flex-1 py-2 rounded-xl border text-[12px] font-semibold ${
                    nDays.includes(d) ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark' : 'bg-linen-ivory border-sand'
                  }`}
                >
                  {d === 'TUE' ? 'Martes' : 'Jueves'}
                </button>
              ))}
            </div>
          )}
          <input type="text" value={nInjury} onChange={(e) => setNInjury(e.target.value)} placeholder="Lesiones / avisos (opcional)" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <button type="submit" className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold">
            Guardar alumna ({formatEur(priceForPlan(nPlan))})
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
