import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  ExternalLink,
  Home,
  Images,
  MapPin,
  MessageCircle,
  Sparkles,
  UserCircle2,
  Waves,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useYogaAudio } from '../../audio/AudioContext';
import { useAppState } from '../../context/AppStateContext';
import { formatEur } from '../../domain/financeMath';
import { formatHumanDateRange, formatMonthYearLabel, getUpcomingPollMonthKey } from '../../domain/dateUtils';
import { buildWhatsAppUrl } from '../../domain/quotaRules';
import { signInWithGoogle } from '../../firebase/auth';
import type { EventKind, StudioEvent } from '../../types/domain';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { BottomSheet } from '../../components/shell/BottomSheet';
import { ShaletaLogo } from '../../components/shell/ShaletaLogo';
import type { CheckoutPayload } from '../../components/shell/HybridCheckoutSheet';
import { PublicEventSheet } from '../../components/shared/EventDetailContent';
import { GalleryBrowser } from '../../components/shared/GalleryBrowser';
import { AnnualCalendarGrid } from '../../components/shared/AnnualCalendarGrid';
import { SundayMonthlyPollCard } from '../../components/shared/SundayMonthlyPollCard';

const INTOLERANCE_OPTIONS = ['Gluten', 'Lactosa', 'Frutos secos', 'Vegetariana', 'Vegana'];

interface VisitorAppProps {
  onCheckout: (payload: CheckoutPayload) => void;
  onOpenAccess: () => void;
  initialEventId?: string | null;
}

export const VisitorApp: React.FC<VisitorAppProps> = ({
  onCheckout,
  onOpenAccess,
  initialEventId = null,
}) => {
  const { t, lang, setLang, pick } = useI18n();
  const { playing, setSheetOpen } = useYogaAudio();
  const { state, setRole, submitPrivateInquiry, toast } = useAppState();
  const [activeTab, setActiveTab] = useState<'home' | 'agenda' | 'gallery' | 'studio'>('home');
  const [agendaFilter, setAgendaFilter] = useState<'ALL' | EventKind>('ALL');
  const [agendaView, setAgendaView] = useState<'list' | 'calendar'>('list');
  const [calYear, setCalYear] = useState<number>(() => state.settings.calendarYear || new Date().getFullYear());
  const [selectedEvent, setSelectedEvent] = useState<StudioEvent | null>(null);
  const [openNormId, setOpenNormId] = useState<string>(state.settings.normativaSections[0]?.id ?? '');
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [wlPlanType, setWlPlanType] = useState<'PLAN_1_DAY' | 'PLAN_2_DAYS' | 'DROP_IN'>('PLAN_2_DAYS');
  const [wlFixedDay, setWlFixedDay] = useState<'TUE' | 'THU'>('TUE');
  const [wlName, setWlName] = useState('');
  const [wlEmail, setWlEmail] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlIntolerances, setWlIntolerances] = useState<string[]>([]);
  const [wlInjury, setWlInjury] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const handledEventRef = useRef<string | null>(null);

  const tabs = [
    { id: 'home', label: t.nav.visitor.home, icon: Home },
    { id: 'agenda', label: t.nav.visitor.agenda, icon: CalendarDays },
    { id: 'gallery', label: t.nav.visitor.gallery, icon: Images },
    { id: 'studio', label: t.nav.visitor.studio, icon: Sparkles },
  ];

  const publicEvents = state.events.filter((e) => e.isPublic && e.status !== 'CANCELLED');
  const filteredEvents =
    agendaFilter === 'ALL' ? publicEvents : publicEvents.filter((e) => e.kind === agendaFilter);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  // Auto-open PublicEventSheet for Instagram deep links (/?event=<id>)
  useEffect(() => {
    if (!initialEventId || handledEventRef.current === initialEventId) return;
    const match = state.events.find(
      (e) => e.id === initialEventId && e.isPublic && e.status !== 'CANCELLED'
    );
    if (match) {
      handledEventRef.current = initialEventId;
      setActiveTab('agenda');
      setSelectedEvent(match);
    }
  }, [initialEventId, state.events]);

  const handleSignIn = async () => {
    const res = await signInWithGoogle();
    if (res.user) {
      toast('Te damos la bienvenida a Shaleta.', 'success');
      setRole('STUDENT');
    } else if (res.errorMessage) {
      toast(res.errorMessage, 'warning');
    }
  };

  return (
    <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
      {/* Top sticky header */}
      <header className="shrink-0 ios-glass border-b border-sand/60 px-4 pt-3 pb-2.5 flex items-center justify-between gap-2 safe-top z-20">
        <div className="flex items-center gap-2 min-w-0">
          <ShaletaLogo size="sm" blend className="w-9 h-9" />
          <div className="leading-none">
            <p className="font-serif text-[20px] text-ink-obsidian">Shaleta</p>
            <p className="text-[9px] uppercase tracking-[0.18em] text-ink-stone">Laura Griera</p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          <AudioPillButton />
          <button
            type="button"
            onClick={onOpenAccess}
            aria-label="Acceder o cambiar perfil"
            className="w-9 h-9 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth hover:text-ink-obsidian active:scale-95 transition-transform"
          >
            <UserCircle2 className="w-4 h-4" strokeWidth={1.7} />
          </button>
        </div>
      </header>

      {/* Scrollable content */}
      <main ref={mainRef} className="flex-1 overflow-y-auto no-scrollbar px-4 pt-4 pb-8">
        <AnimatePresence mode="wait">
          <motion.div
            key={activeTab}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            className="space-y-5"
          >
            {activeTab === 'home' && (
              <>
                {/* Editorial Hero Card */}
                <div className="relative rounded-[26px] overflow-hidden border border-sand shadow-warm aspect-[4/5]">
                  <img
                    src="/images/hero-shaleta.jpg"
                    alt="Espacio Shaleta"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-ink-obsidian/75 via-ink-obsidian/15 to-transparent" />
                  <div className="absolute bottom-5 left-5 right-5 text-linen-ivory space-y-2">
                    <span className="inline-block px-2.5 py-1 rounded-full bg-linen-ivory/20 backdrop-blur text-[10px] uppercase tracking-[0.16em]">
                      Mollet · Gallecs · Retiros
                    </span>
                    <h1 className="font-serif text-[31px] leading-[1.05] font-medium">
                      Tu pausa cálida de yoga y calma
                    </h1>
                    <p className="text-[12px] text-linen-logo/90 leading-relaxed">
                      {pick(state.settings.tagline)}
                    </p>
                    <div className="flex gap-2 pt-1.5">
                      <button
                        type="button"
                        onClick={() => setActiveTab('agenda')}
                        className="px-4 py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold active:scale-95"
                      >
                        Ver agenda
                      </button>
                      <button
                        type="button"
                        onClick={onOpenAccess}
                        className="px-4 py-2.5 rounded-full bg-linen-ivory/20 backdrop-blur border border-linen-ivory/35 text-linen-ivory text-[12px] font-medium active:scale-95"
                      >
                        Acceso alumnado
                      </button>
                    </div>
                  </div>
                </div>

                {/* 5-Pillar Horizontal Discovery Strip */}
                <section className="space-y-2.5">
                  <div className="flex items-baseline justify-between">
                    <h2 className="font-serif text-[22px] text-ink-obsidian">Experiencias</h2>
                    <button
                      type="button"
                      onClick={() => setActiveTab('agenda')}
                      className="text-[11px] font-semibold text-terracotta-dark"
                    >
                      Ver todo
                    </button>
                  </div>
                  <div className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-4 px-4">
                    {[
                      { label: 'Shaleta M/J', sub: '30–50 €/mes', img: '/images/shaleta-evening.jpg', action: () => setActiveTab('studio') },
                      { label: 'Domingos Sala', sub: 'Mín 7 · Máx 14', img: '/images/sunday-sala.jpg', action: () => { setAgendaFilter('SUNDAY_INDOOR'); setActiveTab('agenda'); } },
                      { label: 'Gallecs', sub: 'Aire libre', img: '/images/gallecs-outdoor.jpg', action: () => { setAgendaFilter('SUNDAY_GALLECS'); setActiveTab('agenda'); } },
                      { label: 'Retiros', sub: 'Masías rurales', img: '/images/retreat-masia.jpg', action: () => { setAgendaFilter('RETREAT'); setActiveTab('agenda'); } },
                      { label: 'Arte y Asana', sub: 'Barro y yoga', img: '/images/arte-y-asana.jpg', action: () => { setAgendaFilter('ARTE_Y_ASANA'); setActiveTab('agenda'); } },
                      { label: 'Privados', sub: 'Grupos y 1:1', img: '/images/private-events.jpg', action: () => { setAgendaFilter('PRIVATE_EVENT'); setActiveTab('agenda'); } },
                    ].map((pill) => (
                      <button
                        key={pill.label}
                        type="button"
                        onClick={pill.action}
                        className="shrink-0 w-32 text-left bg-linen-ivory rounded-2xl border border-sand overflow-hidden shadow-card active:scale-95 transition-transform"
                      >
                        <img src={pill.img} alt={pill.label} className="w-full h-24 object-cover" />
                        <div className="p-2.5">
                          <p className="text-[12px] font-semibold text-ink-obsidian truncate">{pill.label}</p>
                          <p className="text-[10px] text-ink-stone truncate">{pill.sub}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Monthly Sunday Poll CTA Card */}
                {(() => {
                  const sunList = publicEvents.filter(
                    (e) => e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS'
                  );
                  if (sunList.length === 0) return null;
                  const upcomingYm = getUpcomingPollMonthKey();
                  const pollYm = sunList.some((e) => e.startDate.startsWith(upcomingYm))
                    ? upcomingYm
                    : sunList[0].startDate.slice(0, 7);
                  const monthLabel = formatMonthYearLabel(pollYm, lang);
                  const countInMonth = sunList.filter((e) => e.startDate.startsWith(pollYm)).length;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setAgendaFilter('ALL');
                        setAgendaView('list');
                        setActiveTab('agenda');
                      }}
                      className="w-full text-left p-4 rounded-3xl bg-gradient-to-br from-terracotta-soft/80 via-linen-ivory to-ochre-soft/55 border border-terracotta/30 shadow-card flex items-center justify-between gap-3 active:scale-[0.98] transition-transform"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <span className="text-[10px] uppercase tracking-wider font-bold text-terracotta-dark">
                          Encuesta mensual · Domingos
                        </span>
                        <p className="font-serif text-[20px] leading-tight text-ink-obsidian">
                          Encuesta de Domingos · {monthLabel}
                        </p>
                        <p className="text-[11px] text-ink-earth">
                          {countInMonth} domingos abiertos para votar · mín. 7 personas
                        </p>
                      </div>
                      <span className="px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold shrink-0">
                        Votar
                      </span>
                    </button>
                  );
                })()}

                {/* Zen water & stone pause card (visible natively on mobile) */}
                <button
                  type="button"
                  onClick={() => setSheetOpen(true)}
                  className="relative w-full text-left rounded-3xl overflow-hidden border border-sand shadow-card aspect-[16/6.5] active:scale-[0.98] transition-transform"
                >
                  <img
                    src="/images/bg-zen-water.jpg"
                    alt="Ambiente sonoro Shaleta"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-r from-linen-ivory/90 via-linen-ivory/70 to-transparent" />
                  <div className="relative z-10 h-full px-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[10px] uppercase tracking-[0.18em] text-eucalyptus-deep font-semibold flex items-center gap-1.5">
                        <Waves className="w-3.5 h-3.5" strokeWidth={1.7} />
                        <span>{playing ? 'Sonando ahora' : 'Ambiente sonoro'}</span>
                      </p>
                      <p className="font-serif text-[21px] leading-tight text-ink-obsidian mt-0.5">
                        Bambú, agua y calma
                      </p>
                      <p className="text-[11px] text-ink-earth mt-0.5">
                        Toca para elegir lluvia suave, brisa o calma
                      </p>
                    </div>
                  </div>
                </button>

                {/* Upcoming Highlights */}
                <section className="space-y-2.5">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Próximas fechas</h2>
                  <div className="space-y-3">
                    {publicEvents.slice(0, 3).map((evt) => (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => setSelectedEvent(evt)}
                        className="w-full text-left flex gap-3 p-2.5 rounded-2xl bg-linen-ivory border border-sand shadow-card active:scale-[0.98] transition-transform"
                      >
                        <img
                          src={evt.coverImageUrl}
                          alt={evt.title}
                          className="w-20 h-20 rounded-xl object-cover shrink-0"
                        />
                        <div className="min-w-0 flex-1 flex flex-col justify-between py-0.5">
                          <div>
                            <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                              {t.services[evt.kind]}
                            </span>
                            <h3 className="text-[13px] font-semibold text-ink-obsidian leading-tight line-clamp-2 mt-0.5">
                              {evt.title}
                            </h3>
                          </div>
                          <div className="flex items-center justify-between text-[11px] text-ink-stone tabular-nums">
                            <span>{formatHumanDateRange(evt.startDate, evt.endDate, lang)}</span>
                            {evt.priceCents > 0 && (
                              <span className="font-semibold text-ink-obsidian">{formatEur(evt.priceCents)}</span>
                            )}
                          </div>
                        </div>
                      </button>
                    ))}
                  </div>
                </section>
              </>
            )}

            {activeTab === 'agenda' && (
              <>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h1 className="font-serif text-[29px] leading-tight text-ink-obsidian">Agenda Shaleta</h1>
                    <p className="text-[12px] text-ink-stone mt-0.5">
                      Retiros, domingos, talleres Arte y Asana y privados.
                    </p>
                  </div>
                  <div className="inline-flex p-0.5 rounded-full bg-travertine border border-sand shrink-0">
                    {([
                      ['list', 'Lista'],
                      ['calendar', 'Mes'],
                    ] as const).map(([v, label]) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => setAgendaView(v)}
                        className={`px-2.5 py-1 rounded-full text-[10px] font-semibold ${
                          agendaView === v ? 'bg-ink-obsidian text-linen-ivory' : 'text-ink-stone'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Filter chips */}
                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
                  {([
                    ['ALL', t.common.all],
                    ['RETREAT', t.services.RETREAT],
                    ['SUNDAY_INDOOR', 'Sala'],
                    ['SUNDAY_GALLECS', 'Gallecs'],
                    ['ARTE_Y_ASANA', 'Arte y Asana'],
                    ['PRIVATE_EVENT', t.services.PRIVATE_EVENT],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setAgendaFilter(id)}
                      className={`shrink-0 px-3.5 py-2 rounded-full text-[11px] font-semibold border transition-colors ${
                        agendaFilter === id
                          ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                          : 'bg-linen-ivory text-ink-earth border-sand'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {agendaView === 'calendar' && (
                  <AnnualCalendarGrid
                    year={calYear}
                    onYearChange={setCalYear}
                    closures={state.settings.closures}
                    sessions={state.sessions}
                    events={filteredEvents}
                    editable={false}
                    lang={lang}
                    onSelectEvent={(eventId) => {
                      const found = publicEvents.find((ev) => ev.id === eventId);
                      if (found) setSelectedEvent(found);
                    }}
                  />
                )}

                {agendaView === 'list' &&
                  (agendaFilter === 'ALL' ||
                    agendaFilter === 'SUNDAY_INDOOR' ||
                    agendaFilter === 'SUNDAY_GALLECS') && (
                    <SundayMonthlyPollCard
                      onCheckout={onCheckout}
                      onSelectEvent={setSelectedEvent}
                      filterKind={
                        agendaFilter === 'SUNDAY_INDOOR' || agendaFilter === 'SUNDAY_GALLECS'
                          ? agendaFilter
                          : 'ALL'
                      }
                    />
                  )}

                {/* Event cards */}
                <div className="space-y-3.5">
                  {filteredEvents.length === 0 ? (
                    <div className="p-6 rounded-3xl bg-linen-ivory border border-sand text-center space-y-2">
                      <p className="font-serif text-[20px] text-ink-obsidian">Próximamente nuevas fechas</p>
                      <p className="text-[12px] text-ink-stone">
                        Aún no hay sesiones publicadas en esta categoría. Escríbenos si buscas una fecha privada.
                      </p>
                      <button
                        type="button"
                        onClick={() => setAgendaFilter('ALL')}
                        className="px-4 py-2 rounded-full bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian"
                      >
                        Ver toda la agenda
                      </button>
                    </div>
                  ) : (
                    filteredEvents.map((evt) => (
                      <button
                        key={evt.id}
                        type="button"
                        onClick={() => setSelectedEvent(evt)}
                        className="w-full text-left bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card active:scale-[0.98] transition-transform"
                      >
                        <div className="relative aspect-[16/9]">
                          <img src={evt.coverImageUrl} alt={evt.title} className="w-full h-full object-cover" />
                          <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-linen-ivory/90 text-ink-obsidian text-[10px] font-semibold backdrop-blur">
                            {t.services[evt.kind]}
                          </span>
                          {evt.priceCents > 0 && (
                            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-ink-obsidian/80 text-linen-ivory text-[11px] font-semibold tabular-nums">
                              {formatEur(evt.priceCents)}
                            </span>
                          )}
                        </div>
                        <div className="p-4 space-y-1.5">
                          <h3 className="font-serif text-[22px] leading-snug text-ink-obsidian">{evt.title}</h3>
                          <p className="text-[12px] text-ink-earth line-clamp-2">{evt.summary}</p>
                          <div className="pt-2 flex items-center justify-between text-[11px] text-ink-stone border-t border-sand/60">
                            <span className="tabular-nums">
                              {formatHumanDateRange(evt.startDate, evt.endDate, lang)} · {evt.startTime}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <MapPin className="w-3 h-3 text-terracotta" />
                              <span className="truncate max-w-[130px]">{evt.location.publicArea}</span>
                            </span>
                          </div>
                        </div>
                      </button>
                    ))
                  )}
                </div>
              </>
            )}

            {activeTab === 'gallery' && <GalleryBrowser items={state.gallery} />}

            {activeTab === 'studio' && (
              <>
                <div className="bg-linen-logo rounded-3xl border border-sand p-5 text-center open-frame">
                  <ShaletaLogo size="lg" className="mx-auto" />
                  <p className="text-[12px] text-ink-earth mt-2 leading-relaxed">
                    {pick(state.settings.tagline)}
                  </p>
                  <div className="mt-3 flex justify-center gap-2">
                    {(['es', 'ca'] as const).map((code) => (
                      <button
                        key={code}
                        type="button"
                        onClick={() => setLang(code)}
                        className={`px-3 py-1 rounded-full text-[11px] font-semibold uppercase ${
                          lang === code
                            ? 'bg-ink-obsidian text-linen-ivory'
                            : 'bg-linen-ivory border border-sand text-ink-stone'
                        }`}
                      >
                        {code === 'es' ? 'Español' : 'Català'}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Tarifas Shaleta */}
                <section className="space-y-2.5">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Tarifas Shaleta</h2>
                  <p className="text-[12px] text-ink-stone">{t.shaleta.scheduleNote}</p>
                  <div className="grid grid-cols-3 gap-2">
                    {[
                      { label: '1 día/sem', price: formatEur(state.settings.pricing.plan1DayCents), sub: '4 ses/mes', planType: 'PLAN_1_DAY' as const },
                      { label: '2 días/sem', price: formatEur(state.settings.pricing.plan2DaysCents), sub: '8 ses/mes', highlight: true, planType: 'PLAN_2_DAYS' as const },
                      { label: 'Suelta', price: formatEur(state.settings.pricing.dropInCents), sub: '1 sesión', planType: 'DROP_IN' as const },
                    ].map((plan) => (
                      <button
                        key={plan.label}
                        type="button"
                        onClick={() => {
                          setWlPlanType(plan.planType);
                          setWaitlistOpen(true);
                        }}
                        className={`p-3 rounded-2xl border text-center active:scale-95 transition-transform ${
                          plan.highlight
                            ? 'bg-terracotta-soft border-terracotta/40'
                            : 'bg-linen-ivory border-sand'
                        }`}
                      >
                        <p className="text-[10px] font-semibold text-ink-earth uppercase tracking-wide">{plan.label}</p>
                        <p className="font-serif text-[24px] leading-tight text-ink-obsidian tabular-nums mt-1">{plan.price}</p>
                        <p className="text-[10px] text-ink-stone">{plan.sub}</p>
                      </button>
                    ))}
                  </div>
                </section>

                {/* Normativa accordion */}
                <section className="space-y-2">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Normativa Shaleta</h2>
                  {state.settings.normativaSections.map((sec) => {
                    const open = openNormId === sec.id;
                    return (
                      <div key={sec.id} className="rounded-2xl bg-linen-ivory border border-sand overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setOpenNormId(open ? '' : sec.id)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-[13px] font-semibold text-ink-obsidian"
                        >
                          <span>{pick(sec.title)}</span>
                          <span className="text-ink-stone">{open ? '−' : '+'}</span>
                        </button>
                        {open && (
                          <div className="px-4 pb-3.5 text-[12px] text-ink-earth leading-relaxed border-t border-sand/50 pt-2">
                            {pick(sec.body)}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>

                {/* Preguntas frecuentes (FAQ) */}
                <section className="space-y-2">
                  <h2 className="font-serif text-[22px] text-ink-obsidian">Preguntas frecuentes</h2>
                  {[
                    {
                      id: 'faq-1',
                      q: '¿Necesito experiencia previa para venir a Shaleta?',
                      a: 'No hace falta experiencia ni flexibilidad previa. Adaptamos cada postura con bloques, mantas y variantes suaves según tu cuerpo o si tienes alguna molestia.',
                    },
                    {
                      id: 'faq-2',
                      q: '¿Qué tengo que traer a clase o a Gallecs?',
                      a: 'En sala tenemos esterillas de corcho, bloques y mantas. Para Domingos en Gallecs trae tu propia esterilla, agua y una capa ligera por la brisa.',
                    },
                    {
                      id: 'faq-3',
                      q: '¿Qué pasa si llueve en un Domingo en Gallecs?',
                      a: 'Si la previsión impide practicar al aire libre, Laura avisa con antelación y puedes elegir reembolso íntegro o bono para el próximo domingo.',
                    },
                    {
                      id: 'faq-4',
                      q: 'Si reservo un Domingo y no puedo ir, ¿pierdo la plaza?',
                      a: 'Los domingos no admiten cancelación, pero puedes solicitar ceder tu plaza a otra persona desde la app para que Laura la confirme sin coste.',
                    },
                  ].map((item) => {
                    const open = openNormId === item.id;
                    return (
                      <div key={item.id} className="rounded-2xl bg-linen-ivory border border-sand overflow-hidden">
                        <button
                          type="button"
                          onClick={() => setOpenNormId(open ? '' : item.id)}
                          className="w-full px-4 py-3 text-left flex items-center justify-between gap-2 text-[12.5px] font-semibold text-ink-obsidian"
                        >
                          <span>{item.q}</span>
                          <span className="text-ink-stone">{open ? '−' : '+'}</span>
                        </button>
                        {open && (
                          <div className="px-4 pb-3.5 text-[12px] text-ink-earth leading-relaxed border-t border-sand/50 pt-2">
                            {item.a}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </section>

                {/* Location & WhatsApp */}
                <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-ink-stone font-medium">Ubicación</p>
                    <p className="text-[13px] font-semibold text-ink-obsidian mt-0.5">{state.settings.studioLocation.exactName}</p>
                    <p className="text-[12px] text-ink-earth">{state.settings.studioLocation.address}</p>
                  </div>
                  <div className="flex gap-2">
                    <a
                      href={state.settings.studioLocation.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 rounded-full bg-travertine border border-sand text-[12px] font-medium text-ink-obsidian flex items-center justify-center gap-1.5"
                    >
                      <MapPin className="w-3.5 h-3.5" />
                      <span>Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                    <a
                      href={buildWhatsAppUrl(
                        state.settings.whatsappContactE164,
                        'Hola Laura! Me gustaría recibir información sobre las clases de Shaleta.'
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex-1 py-2.5 rounded-full bg-eucalyptus text-linen-ivory text-[12px] font-semibold flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>

                {/* Access / Sign In */}
                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={onOpenAccess}
                    className="w-full py-3.5 rounded-full bg-ink-obsidian text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <UserCircle2 className="w-4 h-4" />
                    <span>Acceder o cambiar perfil</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSignIn}
                    className="w-full py-2.5 rounded-full bg-linen-ivory border border-sand text-ink-earth text-[12px] font-medium flex items-center justify-center gap-2 active:scale-[0.98]"
                  >
                    <span>{t.common.signInGoogle}</span>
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

      <PublicEventSheet
        event={selectedEvent}
        onClose={() => setSelectedEvent(null)}
        onCheckout={onCheckout}
      />

      {/* Shaleta Waitlist / Plaza Request Sheet */}
      <BottomSheet
        open={waitlistOpen}
        onClose={() => setWaitlistOpen(false)}
        title="Solicitar plaza en Shaleta"
        subtitle="Martes y Jueves · 20:00–21:00 h · Espai Shaleta"
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wlName.trim() || !wlPhone.trim() || !wlEmail.trim()) {
              toast('Completa nombre, correo y WhatsApp.', 'warning');
              return;
            }
            const planLabel =
              wlPlanType === 'PLAN_2_DAYS'
                ? `2 días/sem (${formatEur(state.settings.pricing.plan2DaysCents)})`
                : wlPlanType === 'PLAN_1_DAY'
                  ? `1 día/sem (${formatEur(state.settings.pricing.plan1DayCents)})`
                  : `Clase suelta (${formatEur(state.settings.pricing.dropInCents)})`;
            const dayLabel =
              wlPlanType === 'PLAN_2_DAYS'
                ? 'Martes y Jueves'
                : wlPlanType === 'PLAN_1_DAY'
                  ? wlFixedDay === 'THU'
                    ? 'Solo Jueves'
                    : 'Solo Martes'
                  : 'Clase suelta puntual';
            submitPrivateInquiry({
              serviceType: 'PRIVATE_CLASS',
              requesterName: wlName.trim(),
              email: wlEmail.trim(),
              phoneE164: wlPhone.trim(),
              preferredDates: dayLabel,
              estimatedPax: 1,
              locationPreference: 'Espai Shaleta (M/J 20–21h)',
              message: `Solicitud plaza Shaleta · ${planLabel} · Día fijo: ${dayLabel}${
                wlIntolerances.length > 0 ? ` · Intolerancias: ${wlIntolerances.join(', ')}` : ''
              }${wlInjury.trim() ? ` · Lesiones/adaptaciones: ${wlInjury.trim()}` : ''}`,
            });
            setWlName('');
            setWlEmail('');
            setWlPhone('');
            setWlIntolerances([]);
            setWlInjury('');
            setWaitlistOpen(false);
          }}
          className="space-y-3"
        >
          <input
            required
            type="text"
            value={wlName}
            onChange={(e) => setWlName(e.target.value)}
            placeholder="Nombre completo *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            <input
              required
              type="email"
              value={wlEmail}
              onChange={(e) => setWlEmail(e.target.value)}
              placeholder="Correo electrónico *"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
            <input
              required
              type="tel"
              value={wlPhone}
              onChange={(e) => setWlPhone(e.target.value)}
              placeholder="WhatsApp (+34...) *"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-stone">Elige tu modalidad</p>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['PLAN_1_DAY', '1 día/sem'],
                ['PLAN_2_DAYS', '2 días/sem'],
                ['DROP_IN', 'Suelta'],
              ] as const).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setWlPlanType(id)}
                  className={`py-2 rounded-xl border text-[11px] font-semibold ${
                    wlPlanType === id
                      ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                      : 'bg-linen-ivory border-sand text-ink-earth'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {wlPlanType === 'PLAN_1_DAY' && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-ink-stone">Elige tu día fijo</p>
              <div className="grid grid-cols-2 gap-2">
                {([
                  ['TUE', 'Martes fijo'],
                  ['THU', 'Jueves fijo'],
                ] as const).map(([d, label]) => (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setWlFixedDay(d)}
                    className={`py-2 rounded-xl border text-[12px] font-semibold ${
                      wlFixedDay === d
                        ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}

          {wlPlanType === 'PLAN_2_DAYS' && (
            <p className="text-[11px] text-ink-earth bg-travertine border border-sand rounded-xl px-3 py-2">
              Martes y Jueves · 20:00–21:00 h ({formatEur(state.settings.pricing.plan2DaysCents)}/mes)
            </p>
          )}

          <div className="space-y-1.5">
            <p className="text-[11px] font-semibold text-ink-stone">Intolerancias alimentarias (para talleres)</p>
            <div className="flex flex-wrap gap-1.5">
              {INTOLERANCE_OPTIONS.map((opt) => {
                const active = wlIntolerances.includes(opt);
                return (
                  <button
                    key={opt}
                    type="button"
                    onClick={() =>
                      setWlIntolerances((curr) =>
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
            value={wlInjury}
            onChange={(e) => setWlInjury(e.target.value)}
            placeholder="Lesiones o adaptaciones (opcional)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />

          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Enviar solicitud a Laura
          </button>

          <div className="p-3 rounded-2xl bg-travertine/80 border border-sand text-center space-y-2">
            <p className="text-[11px] text-ink-earth">
              ¿Prefieres crear tu cuenta ahora para gestionar tus reservas y eventos directamente?
            </p>
            <button
              type="button"
              onClick={() => {
                setWaitlistOpen(false);
                onOpenAccess();
              }}
              className="w-full py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11.5px] font-semibold active:scale-[0.98]"
            >
              Crear cuenta o iniciar sesión
            </button>
          </div>

          <a
            href={buildWhatsAppUrl(
              state.settings.whatsappContactE164,
              `Hola Laura! Me gustaría solicitar plaza en Shaleta (${
                wlPlanType === 'PLAN_2_DAYS'
                  ? '2 días/sem · Martes y Jueves'
                  : wlPlanType === 'PLAN_1_DAY'
                    ? `1 día/sem · Solo ${wlFixedDay === 'THU' ? 'Jueves' : 'Martes'}`
                    : 'Clase suelta'
              }).`
            )}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full py-2.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[12px] font-semibold flex items-center justify-center gap-1.5"
          >
            <MessageCircle className="w-3.5 h-3.5" />
            <span>Escribir directo por WhatsApp</span>
          </a>
        </form>
      </BottomSheet>
    </div>
  );
};
