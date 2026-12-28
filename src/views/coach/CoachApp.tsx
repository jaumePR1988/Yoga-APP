import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CalendarDays,
  CheckCheck,
  CheckCircle2,
  ExternalLink,
  FileText,
  LogOut,
  MapPin,
  Send,
  Timer,
  Users,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { filterVisibleRegularSessions } from '../../domain/quotaRules';
import { formatHumanDate } from '../../domain/dateUtils';
import { signOutUser } from '../../firebase/auth';
import type { RegularSession, StudioEvent } from '../../types/domain';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { BottomSheet } from '../../components/shell/BottomSheet';

interface CoachAppProps {
  onOpenAccess: () => void;
}

/**
 * External Guest Coach perspective.
 * STRICT PRIVACY FIREWALL: Zero access to or rendering of finances, prices,
 * tariffs, payment status, or house/room costs.
 */
export const CoachApp: React.FC<CoachAppProps> = ({ onOpenAccess }) => {
  const { t, lang, setLang } = useI18n();
  const {
    state,
    activeCoachId,
    authUser,
    toggleSessionCheckIn,
    markAllSessionPresent,
    updateSessionPracticeNote,
    completeRegularSession,
    toggleEventCheckIn,
    sendNotification,
    toast,
  } = useAppState();

  const [activeTab, setActiveTab] = useState<'agenda' | 'students' | 'notices'>('agenda');
  const [selectedSession, setSelectedSession] = useState<RegularSession | null>(null);
  const [selectedEvent, setSelectedEvent] = useState<StudioEvent | null>(null);
  const [studentFilter, setStudentFilter] = useState<'ALL' | 'INJURY' | 'DIET'>('ALL');
  const [wellnessId, setWellnessId] = useState<string | null>(null);
  const [noticeGroup, setNoticeGroup] = useState('all-assigned');
  const [noticeTitle, setNoticeTitle] = useState('');
  const [noticeBody, setNoticeBody] = useState('');
  const [practiceDraft, setPracticeDraft] = useState('');
  const [timerSec, setTimerSec] = useState(600); // 10 min Savasana default
  const [timerRunning, setTimerRunning] = useState(false);
  const mainRef = useRef<HTMLElement>(null);

  const playSoftTone = () => {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      const ctx = new Ctx();
      const now = ctx.currentTime;
      [261.63, 329.63, 392.0].forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + idx * 0.08);
        gain.gain.setValueAtTime(0.0001, now + idx * 0.08);
        gain.gain.linearRampToValueAtTime(0.06, now + idx * 0.08 + 0.25);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + idx * 0.08 + 3.2);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + idx * 0.08);
        osc.stop(now + idx * 0.08 + 3.4);
      });
      toast('Tono suave de cierre.', 'calm');
    } catch {
      toast('Tono suave activado.', 'calm');
    }
  };

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setTimerSec((prev) => {
        if (prev <= 1) {
          setTimerRunning(false);
          playSoftTone();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Assigned classes and events only (completed limited to current week / max 3 recent)
  const assignedSessions = useMemo(
    () =>
      filterVisibleRegularSessions(
        state.sessions.filter((s) => s.coachId === activeCoachId)
      ).all,
    [state.sessions, activeCoachId]
  );
  const assignedEvents = useMemo(
    () => state.events.filter((e) => e.assignedCoachIds.includes(activeCoachId)),
    [state.events, activeCoachId]
  );

  // Scoped operational-only wellness roster (ZERO billing/tariff/price fields!)
  const wellnessRoster = useMemo(() => {
    const map = new Map<
      string,
      { id: string; name: string; injury: string; intolerances: string[]; dietaryNotes: string; sessionsCount: number }
    >();
    for (const s of assignedSessions) {
      for (const b of s.bookings) {
        const curr = map.get(b.studentId);
        if (curr) {
          curr.sessionsCount += 1;
        } else {
          map.set(b.studentId, {
            id: b.studentId,
            name: b.studentName,
            injury: b.injurySafetyNote,
            intolerances: [],
            dietaryNotes: '',
            sessionsCount: 1,
          });
        }
      }
    }
    for (const e of assignedEvents) {
      for (const p of e.participants) {
        const key = p.userId ?? p.id;
        const curr = map.get(key);
        if (curr) {
          if (!curr.injury && p.injurySafetyNote) curr.injury = p.injurySafetyNote;
          curr.intolerances = Array.from(new Set([...curr.intolerances, ...p.dietaryIntolerances]));
          if (!curr.dietaryNotes && p.dietaryNotes) curr.dietaryNotes = p.dietaryNotes;
        } else {
          map.set(key, {
            id: key,
            name: p.fullName,
            injury: p.injurySafetyNote,
            intolerances: p.dietaryIntolerances,
            dietaryNotes: p.dietaryNotes,
            sessionsCount: 1,
          });
        }
      }
    }
    return Array.from(map.values());
  }, [assignedSessions, assignedEvents]);

  const filteredRoster = wellnessRoster.filter((w) => {
    if (studentFilter === 'INJURY') return Boolean(w.injury);
    if (studentFilter === 'DIET') return w.intolerances.length > 0;
    return true;
  });

  const liveSession = selectedSession
    ? state.sessions.find((s) => s.id === selectedSession.id) ?? selectedSession
    : null;
  const liveEvent = selectedEvent
    ? state.events.find((e) => e.id === selectedEvent.id) ?? selectedEvent
    : null;
  const selectedWellness = wellnessRoster.find((w) => w.id === wellnessId) ?? null;

  const sentNotices = state.notifications.filter((n) => n.senderRole === 'COACH');

  const tabs = [
    { id: 'agenda', label: t.nav.coach.agenda, icon: CalendarDays },
    { id: 'students', label: t.nav.coach.students, icon: Users },
    { id: 'notices', label: t.nav.coach.notices, icon: Bell },
  ];

  const handleSendNotice = (e: React.FormEvent) => {
    e.preventDefault();
    if (!noticeTitle.trim() || !noticeBody.trim()) return;
    sendNotification({
      recipientScope: 'COACH_GROUP',
      recipientId: noticeGroup,
      title: noticeTitle.trim(),
      body: noticeBody.trim(),
      kind: 'GROUP_ANNOUNCEMENT',
      senderRole: 'COACH',
      senderName: 'Ina Morales',
    });
    setNoticeTitle('');
    setNoticeBody('');
  };

  const handleSwitchProfile = async () => {
    if (authUser) await signOutUser();
    onOpenAccess();
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      <header className="shrink-0 ios-glass border-b border-sand/60 px-4 pt-3 pb-2.5 flex items-center justify-between gap-2 safe-top z-20">
        <div>
          <p className="text-[10px] uppercase tracking-[0.16em] text-ink-stone">Profesora invitada</p>
          <p className="font-serif text-[21px] leading-tight text-ink-obsidian">Ina Morales</p>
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
            className="space-y-4"
          >
            {activeTab === 'agenda' && (
              <>
                <div className="p-3.5 rounded-2xl bg-eucalyptus-soft/75 border border-eucalyptus/30 text-[12px] text-eucalyptus-deep leading-snug">
                  Vista operativa de tus grupos asignados: asistencia, alertas de lesiones, intolerancias y programa.
                </div>

                {/* Assigned regular sessions */}
                <section className="space-y-2.5">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Sesiones asignadas</h2>
                  {assignedSessions.map((sess) => {
                    const injuryCount = sess.bookings.filter((b) => b.hasInjuryAlert).length;
                    return (
                      <button
                        key={sess.id}
                        type="button"
                        onClick={() => setSelectedSession(sess)}
                        className="w-full text-left p-4 rounded-2xl bg-linen-ivory border border-sand shadow-card space-y-2 active:scale-[0.98]"
                      >
                        <div className="flex items-start justify-between">
                          <div>
                            <p className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                              {sess.dayOfWeek === 'TUE' ? t.common.tuesday : t.common.thursday} · {sess.startTime}–{sess.endTime}
                            </p>
                            <h3 className="text-[15px] font-semibold text-ink-obsidian tabular-nums mt-0.5">
                              {sess.dateKey}
                            </h3>
                            <p className="text-[11px] text-ink-stone">{sess.notes}</p>
                          </div>
                          <span className="px-2.5 py-1 rounded-full bg-travertine border border-sand text-[11px] font-semibold tabular-nums">
                            {sess.occupiedCount}/{sess.capacity}
                          </span>
                        </div>
                        {injuryCount > 0 && (
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-ochre-soft text-ochre-deep text-[11px] font-medium">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>{injuryCount} avisos de lesión</span>
                          </div>
                        )}
                      </button>
                    );
                  })}
                </section>

                {/* Assigned events */}
                <section className="space-y-2.5">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Eventos donde colaboras</h2>
                  {assignedEvents.map((evt) => {
                    const dietCount = evt.participants.filter((p) => p.dietaryIntolerances.length > 0).length;
                    return (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => setSelectedEvent(evt)}
                        className="w-full text-left flex gap-3 p-3 rounded-2xl bg-linen-ivory border border-sand shadow-card active:scale-[0.98]"
                      >
                        <img
                          src={evt.coverImageUrl}
                          alt={evt.title}
                          className="w-16 h-16 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                            {t.services[evt.kind]}
                          </span>
                          <h3 className="text-[13px] font-semibold text-ink-obsidian truncate">{evt.title}</h3>
                          <p className="text-[11px] text-ink-stone tabular-nums">
                            {evt.startDate} · {evt.participants.length} asistentes
                            {dietCount > 0 ? ` · ${dietCount} intolerancias` : ''}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </section>
              </>
            )}

            {activeTab === 'students' && (
              <>
                <h1 className="font-serif text-[28px] text-ink-obsidian">{t.nav.coach.students}</h1>
                <div className="flex gap-2">
                  {([
                    ['ALL', 'Todas'],
                    ['INJURY', 'Con lesiones'],
                    ['DIET', 'Intolerancias'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setStudentFilter(id)}
                      className={`px-3.5 py-2 rounded-full text-[11px] font-semibold border ${
                        studentFilter === id
                          ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                          : 'bg-linen-ivory border-sand text-ink-earth'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="space-y-2.5">
                  {filteredRoster.length === 0 ? (
                    <div className="p-6 rounded-2xl bg-linen-ivory border border-sand text-center text-[12px] text-ink-stone">
                      Ninguna alumna coincide con este filtro.
                    </div>
                  ) : (
                    filteredRoster.map((w) => (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setWellnessId(w.id)}
                        className="w-full text-left p-3.5 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2 active:scale-[0.98]"
                      >
                        <div className="min-w-0">
                          <p className="text-[13px] font-semibold text-ink-obsidian truncate">{w.name}</p>
                          <div className="flex flex-wrap gap-1 mt-1">
                            {w.injury && (
                              <span className="px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[10px] font-medium">
                                Lesión
                              </span>
                            )}
                            {w.intolerances.map((d) => (
                              <span
                                key={d}
                                className="px-2 py-0.5 rounded-full bg-travertine text-ink-earth text-[10px]"
                              >
                                {d}
                              </span>
                            ))}
                            {!w.injury && w.intolerances.length === 0 && (
                              <span className="text-[11px] text-ink-stone">Sin alertas</span>
                            )}
                          </div>
                        </div>
                        <span className="text-[11px] text-ink-stone tabular-nums shrink-0">
                          {w.sessionsCount} ses.
                        </span>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}

            {activeTab === 'notices' && (
              <>
                <h1 className="font-serif text-[28px] text-ink-obsidian">Avisos a mis grupos</h1>
                <form
                  onSubmit={handleSendNotice}
                  className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3"
                >
                  <label className="block">
                    <span className="text-[11px] text-ink-stone font-medium">Grupo asignado</span>
                    <select
                      value={noticeGroup}
                      onChange={(e) => setNoticeGroup(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    >
                      <option value="all-assigned">Todos mis grupos asignados</option>
                      {assignedSessions.map((s) => (
                        <option key={s.id} value={s.id}>
                          Sesión {s.dateKey} ({s.startTime})
                        </option>
                      ))}
                      {assignedEvents.map((e) => (
                        <option key={e.id} value={e.id}>
                          {e.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  <input
                    required
                    type="text"
                    value={noticeTitle}
                    onChange={(e) => setNoticeTitle(e.target.value)}
                    placeholder="Título del aviso"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <textarea
                    required
                    rows={3}
                    value={noticeBody}
                    onChange={(e) => setNoticeBody(e.target.value)}
                    placeholder="Ej. Traed una manta extra para la relajación final…"
                    className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                  />
                  <button
                    type="submit"
                    className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2"
                  >
                    <Send className="w-4 h-4" />
                    <span>Enviar comunicado</span>
                  </button>
                </form>

                {sentNotices.length > 0 && (
                  <div className="space-y-2">
                    <h3 className="text-[12px] font-semibold text-ink-stone uppercase tracking-wider">
                      Enviados
                    </h3>
                    {sentNotices.map((n) => (
                      <div key={n.id} className="p-3 rounded-2xl bg-linen-ivory border border-sand">
                        <p className="text-[12px] font-semibold text-ink-obsidian">{n.title}</p>
                        <p className="text-[11px] text-ink-earth mt-0.5">{n.body}</p>
                      </div>
                    ))}
                  </div>
                )}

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

      {/* Session Roster Sheet */}
      <BottomSheet
        open={Boolean(liveSession)}
        onClose={() => {
          setTimerRunning(false);
          setSelectedSession(null);
        }}
        title={`Pasar lista · ${liveSession ? formatHumanDate(liveSession.dateKey, lang) : ''}`}
        subtitle={`${liveSession?.occupiedCount ?? 0} / ${liveSession?.capacity ?? 14} asistentes`}
      >
        {liveSession && (() => {
          const injuryList = liveSession.bookings.filter((b) => b.hasInjuryAlert);
          const recentSequences = state.sessions
            .filter((s) => s.id !== liveSession.id && (s.practiceNote || s.notes))
            .slice(-3)
            .reverse();
          const mins = Math.floor(timerSec / 60);
          const secs = timerSec % 60;
          return (
            <div className="space-y-3.5">
              {/* Quick toolbar: Mark all present + Soft tone */}
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => markAllSessionPresent(liveSession.id)}
                  className="flex-1 py-2 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-95"
                >
                  <CheckCheck className="w-3.5 h-3.5" />
                  <span>Marcar todas presentes</span>
                </button>
                <button
                  type="button"
                  onClick={playSoftTone}
                  className="px-3.5 py-2 rounded-full bg-ochre-soft border border-ochre/35 text-ochre-deep text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
                >
                  <BellRing className="w-3.5 h-3.5" />
                  <span>Tono suave</span>
                </button>
              </div>

              {/* Calm practice / Savasana timer */}
              <div className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Timer className="w-4 h-4 text-eucalyptus-deep shrink-0" />
                  <div>
                    <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
                      Temporizador en sala
                    </p>
                    <p className="font-serif text-[20px] leading-none text-ink-obsidian tabular-nums mt-0.5">
                      {String(mins).padStart(2, '0')}:{String(secs).padStart(2, '0')}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  {([
                    [3600, '60m'],
                    [600, '10m'],
                    [300, '5m'],
                  ] as const).map(([secVal, lbl]) => (
                    <button
                      key={lbl}
                      type="button"
                      onClick={() => {
                        setTimerRunning(false);
                        setTimerSec(secVal);
                      }}
                      className="px-2 py-1 rounded-full bg-travertine border border-sand text-[10px] font-semibold text-ink-earth"
                    >
                      {lbl}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setTimerRunning((r) => !r)}
                    className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                      timerRunning
                        ? 'bg-clay-soft text-clay'
                        : 'bg-eucalyptus text-linen-ivory'
                    }`}
                  >
                    {timerRunning ? 'Pausar' : 'Iniciar'}
                  </button>
                </div>
              </div>

              {/* Before-class safety checklist (injuries only) */}
              {injuryList.length > 0 && (
                <div className="p-3 rounded-2xl bg-ochre-soft/80 border border-ochre/30 space-y-1">
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-ochre-deep flex items-center gap-1">
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Antes de empezar · {injuryList.length} adaptaciones hoy</span>
                  </p>
                  {injuryList.map((b) => (
                    <p key={b.id} className="text-[11px] text-ink-obsidian">
                      <strong>{b.studentName}:</strong> {b.injurySafetyNote}
                    </p>
                  ))}
                </div>
              )}

              <div className="space-y-2">
                {liveSession.bookings.map((b) => (
                  <div
                    key={b.id}
                    className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-obsidian truncate">{b.studentName}</p>
                      {b.hasInjuryAlert && (
                        <p className="text-[11px] text-ochre-deep flex items-center gap-1 mt-0.5">
                          <AlertTriangle className="w-3 h-3 shrink-0" />
                          <span>{b.injurySafetyNote}</span>
                        </p>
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
                        <span>{b.status === 'ATTENDED' ? 'Presente' : 'Marcar'}</span>
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {/* Recent sequences continuity */}
              {recentSequences.length > 0 && (
                <div className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-1.5">
                  <p className="text-[10px] uppercase tracking-wider font-semibold text-ink-stone">
                    Últimas secuencias del estudio
                  </p>
                  {recentSequences.map((rs) => (
                    <p key={rs.id} className="text-[11px] text-ink-earth">
                      <strong className="text-ink-obsidian">{formatHumanDate(rs.dateKey, lang)}:</strong>{' '}
                      {rs.practiceNote || rs.notes}
                    </p>
                  ))}
                </div>
              )}

              {/* Operational sequence note + Finish session */}
              <div className="p-3 rounded-2xl bg-travertine border border-sand space-y-2">
                <p className="text-[11px] font-semibold text-ink-obsidian">Nota de secuencia trabajada</p>
                <textarea
                  rows={2}
                  value={practiceDraft}
                  onChange={(e) => setPracticeDraft(e.target.value)}
                  placeholder={liveSession.practiceNote || 'Ej. Vinyasa suave + apertura de caderas…'}
                  className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => updateSessionPracticeNote(liveSession.id, practiceDraft.trim())}
                    className="flex-1 py-2 rounded-full bg-linen-ivory border border-sand text-ink-obsidian text-[11px] font-semibold active:scale-[0.98]"
                  >
                    Guardar nota
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (practiceDraft.trim()) {
                        updateSessionPracticeNote(liveSession.id, practiceDraft.trim());
                      }
                      completeRegularSession(liveSession.id, practiceDraft.trim());
                      setSelectedSession(null);
                    }}
                    className="flex-1 py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold active:scale-[0.98]"
                  >
                    Finalizar sesión
                  </button>
                </div>
              </div>
            </div>
          );
        })()}
      </BottomSheet>

      {/* Event Operational Sheet (ZERO financial data) */}
      <BottomSheet
        open={Boolean(liveEvent)}
        onClose={() => setSelectedEvent(null)}
        title={liveEvent?.title}
        subtitle="Detalle operativo (asistencia, intolerancias y programa)"
        maxHeightClass="max-h-[90%]"
      >
        {liveEvent && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-1.5">
              <p className="text-[11px] uppercase tracking-wider text-ink-stone font-semibold flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-terracotta" />
                {t.common.location}
              </p>
              <p className="text-[13px] font-semibold text-ink-obsidian">{liveEvent.location.exactName}</p>
              <a
                href={liveEvent.location.googleMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-terracotta-dark font-semibold"
              >
                <span>{t.common.openMaps}</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>

            {liveEvent.canvaAsset && (
              <div className="p-3.5 rounded-2xl bg-travertine border border-sand flex items-center justify-between gap-2">
                <span className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-terracotta" />
                  {liveEvent.canvaAsset.title}
                </span>
                <a
                  href={liveEvent.canvaAsset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[11px] font-semibold underline text-ink-obsidian shrink-0"
                >
                  Abrir
                </a>
              </div>
            )}

            <div className="space-y-2">
              <h4 className="font-serif text-[20px] text-ink-obsidian">Asistencia e intolerancias</h4>
              {liveEvent.participants.map((p) => (
                <div
                  key={p.id}
                  className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">{p.fullName}</p>
                    <div className="flex flex-wrap gap-1 mt-1">
                      {p.hasInjuryAlert && (
                        <span className="px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[10px]">
                          {p.injurySafetyNote}
                        </span>
                      )}
                      {p.dietaryIntolerances.map((d) => (
                        <span
                          key={d}
                          className="px-2 py-0.5 rounded-full bg-travertine text-ink-earth text-[10px]"
                        >
                          {d}
                        </span>
                      ))}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => toggleEventCheckIn(liveEvent.id, p.id)}
                    className={`px-3 py-1.5 rounded-full text-[11px] font-semibold shrink-0 ${
                      p.checkedIn
                        ? 'bg-eucalyptus text-linen-ivory'
                        : 'bg-travertine border border-sand text-ink-earth'
                    }`}
                  >
                    {p.checkedIn ? 'Presente' : 'Asiste'}
                  </button>
                </div>
              ))}
            </div>

            {liveEvent.scheduleItems.length > 0 && (
              <div className="space-y-2">
                <h4 className="font-serif text-[20px] text-ink-obsidian">Programa</h4>
                {liveEvent.scheduleItems.map((sc) => (
                  <div key={sc.id} className="p-2.5 rounded-xl bg-linen-ivory border border-sand/70 text-[12px]">
                    <span className="font-semibold text-terracotta tabular-nums">
                      {sc.dayLabel} {sc.startTime}
                    </span>{' '}
                    · <span className="font-medium text-ink-obsidian">{sc.title}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </BottomSheet>

      {/* Wellness Detail Sheet */}
      <BottomSheet
        open={Boolean(selectedWellness)}
        onClose={() => setWellnessId(null)}
        title={selectedWellness?.name}
        subtitle="Ficha de bienestar (solo profesora)"
      >
        {selectedWellness && (
          <div className="space-y-3 text-[13px]">
            <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand">
              <p className="text-[11px] uppercase tracking-wider text-ink-stone font-semibold">
                {t.common.injuries}
              </p>
              <p className="text-ink-obsidian mt-1">
                {selectedWellness.injury || 'Ninguna lesión anotada.'}
              </p>
            </div>
            <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand">
              <p className="text-[11px] uppercase tracking-wider text-ink-stone font-semibold">
                {t.common.intolerances}
              </p>
              <p className="text-ink-obsidian mt-1">
                {selectedWellness.intolerances.length > 0
                  ? selectedWellness.intolerances.join(', ')
                  : 'Ninguna intolerancia registrada.'}
              </p>
              {selectedWellness.dietaryNotes && (
                <p className="text-[12px] text-ink-earth mt-1">{selectedWellness.dietaryNotes}</p>
              )}
            </div>
          </div>
        )}
      </BottomSheet>
    </div>
  );
};
