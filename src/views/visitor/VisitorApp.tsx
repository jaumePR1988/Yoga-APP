import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Home,
  Images,
  MapPin,
  MessageCircle,
  Sparkles,
  UserCircle2,
  Waves,
  X,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useYogaAudio } from '../../audio/AudioContext';
import { useAppState } from '../../context/AppStateContext';
import { formatEur } from '../../domain/financeMath';
import { formatHumanDateRange } from '../../domain/dateUtils';
import { buildWhatsAppUrl, getMonthLabel } from '../../domain/quotaRules';
import { signInWithGoogle } from '../../firebase/auth';
import type { EventKind, GalleryItem, StudioEvent } from '../../types/domain';
import { AudioPillButton } from '../../components/shell/AudioPillSheet';
import { BottomTabBar } from '../../components/shell/BottomTabBar';
import { BottomSheet } from '../../components/shell/BottomSheet';
import { ShaletaLogo } from '../../components/shell/ShaletaLogo';
import type { CheckoutPayload } from '../../components/shell/HybridCheckoutSheet';
import { PublicEventSheet } from '../../components/shared/EventDetailContent';

interface VisitorAppProps {
  onCheckout: (payload: CheckoutPayload) => void;
  onOpenAccess: () => void;
}

export const VisitorApp: React.FC<VisitorAppProps> = ({ onCheckout, onOpenAccess }) => {
  const { t, lang, setLang, pick } = useI18n();
  const { playing, setSheetOpen } = useYogaAudio();
  const { state, setRole, submitPrivateInquiry, toast } = useAppState();
  const [activeTab, setActiveTab] = useState<'home' | 'agenda' | 'gallery' | 'studio'>('home');
  const [agendaFilter, setAgendaFilter] = useState<'ALL' | EventKind>('ALL');
  const [agendaView, setAgendaView] = useState<'list' | 'calendar'>('list');
  const [calYm, setCalYm] = useState(() => new Date().toISOString().slice(0, 7));
  const [galleryFilter, setGalleryFilter] = useState<'ALL' | GalleryItem['category']>('ALL');
  const [selectedEvent, setSelectedEvent] = useState<StudioEvent | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [openNormId, setOpenNormId] = useState<string>(state.settings.normativaSections[0]?.id ?? '');
  const [waitlistOpen, setWaitlistOpen] = useState(false);
  const [wlPlan, setWlPlan] = useState('2 días/sem (50 €)');
  const [wlName, setWlName] = useState('');
  const [wlPhone, setWlPhone] = useState('');
  const [wlDay, setWlDay] = useState('Martes y Jueves');
  const [wlInjury, setWlInjury] = useState('');
  const mainRef = useRef<HTMLElement>(null);
  const swipeStartX = useRef<number | null>(null);

  const tabs = [
    { id: 'home', label: t.nav.visitor.home, icon: Home },
    { id: 'agenda', label: t.nav.visitor.agenda, icon: CalendarDays },
    { id: 'gallery', label: t.nav.visitor.gallery, icon: Images },
    { id: 'studio', label: t.nav.visitor.studio, icon: Sparkles },
  ];

  const publicEvents = state.events.filter((e) => e.isPublic && e.status !== 'CANCELLED');
  const filteredEvents =
    agendaFilter === 'ALL' ? publicEvents : publicEvents.filter((e) => e.kind === agendaFilter);

  const publishedGallery = state.gallery.filter((g) => g.published);
  const filteredGallery =
    galleryFilter === 'ALL'
      ? publishedGallery
      : publishedGallery.filter((g) => g.category === galleryFilter);

  useEffect(() => {
    mainRef.current?.scrollTo({ top: 0, behavior: 'auto' });
  }, [activeTab]);

  useEffect(() => {
    if (lightboxIdx === null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxIdx(null);
      else if (e.key === 'ArrowRight')
        setLightboxIdx((curr) => (curr === null ? null : (curr + 1) % filteredGallery.length));
      else if (e.key === 'ArrowLeft')
        setLightboxIdx((curr) =>
          curr === null ? null : (curr - 1 + filteredGallery.length) % filteredGallery.length
        );
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [lightboxIdx, filteredGallery.length]);

  const handleSignIn = async () => {
    const res = await signInWithGoogle();
    if (res.user) {
      toast('Bienvenida a Shaleta.', 'success');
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
                        Acceso alumnas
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

                {agendaView === 'calendar' && (() => {
                  const [y, m] = calYm.split('-').map(Number);
                  const firstDow = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Mon=0..Sun=6
                  const daysCount = new Date(y, m, 0).getDate();
                  const pad = (n: number) => String(n).padStart(2, '0');
                  const shiftMonth = (delta: number) => {
                    const dt = new Date(y, m - 1 + delta, 1);
                    setCalYm(`${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`);
                  };
                  const dotColor = (kind: EventKind) =>
                    kind === 'RETREAT'
                      ? 'bg-terracotta'
                      : kind === 'ARTE_Y_ASANA'
                        ? 'bg-ochre'
                        : 'bg-eucalyptus';
                  return (
                    <div className="p-3.5 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-3">
                      <div className="flex items-center justify-between">
                        <button
                          type="button"
                          onClick={() => shiftMonth(-1)}
                          aria-label="Mes anterior"
                          className="w-8 h-8 rounded-full bg-travertine border border-sand flex items-center justify-center text-ink-earth active:scale-95"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <p className="font-serif text-[19px] text-ink-obsidian">
                          {getMonthLabel(calYm, lang)}
                        </p>
                        <button
                          type="button"
                          onClick={() => shiftMonth(1)}
                          aria-label="Mes siguiente"
                          className="w-8 h-8 rounded-full bg-travertine border border-sand flex items-center justify-center text-ink-earth active:scale-95"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="grid grid-cols-7 text-center text-[10px] font-semibold text-ink-stone">
                        {['L', 'M', 'X', 'J', 'V', 'S', 'D'].map((d) => (
                          <span key={d} className="py-1">{d}</span>
                        ))}
                      </div>
                      <div className="grid grid-cols-7 gap-1">
                        {Array.from({ length: firstDow }).map((_, i) => (
                          <span key={`empty-${i}`} />
                        ))}
                        {Array.from({ length: daysCount }).map((_, idx) => {
                          const day = idx + 1;
                          const dk = `${y}-${pad(m)}-${pad(day)}`;
                          const dayEvents = filteredEvents.filter(
                            (ev) => dk >= ev.startDate && dk <= ev.endDate
                          );
                          return (
                            <button
                              key={dk}
                              type="button"
                              disabled={dayEvents.length === 0}
                              onClick={() => dayEvents[0] && setSelectedEvent(dayEvents[0])}
                              className={`h-10 rounded-xl flex flex-col items-center justify-center gap-0.5 text-[11px] tabular-nums transition-all ${
                                dayEvents.length > 0
                                  ? 'bg-travertine border border-sand font-semibold text-ink-obsidian active:scale-95'
                                  : 'text-ink-stone/70'
                              }`}
                            >
                              <span>{day}</span>
                              {dayEvents.length > 0 && (
                                <span className="flex gap-0.5">
                                  {dayEvents.slice(0, 3).map((ev) => (
                                    <span key={ev.id} className={`w-1.5 h-1.5 rounded-full ${dotColor(ev.kind)}`} />
                                  ))}
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                      <div className="flex flex-wrap justify-center gap-3 pt-1 border-t border-sand/60 text-[10px] text-ink-stone">
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-terracotta" />Retiros</span>
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-eucalyptus" />Domingos / Gallecs</span>
                        <span className="inline-flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-ochre" />Arte y Asana</span>
                      </div>
                    </div>
                  );
                })()}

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

            {activeTab === 'gallery' && (
              <>
                <div>
                  <h1 className="font-serif text-[29px] leading-tight text-ink-obsidian">Galería</h1>
                  <p className="text-[12px] text-ink-stone mt-0.5">
                    Imágenes de nuestras clases en sala, Gallecs, retiros y talleres creativos.
                  </p>
                </div>

                <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
                  {([
                    ['ALL', t.common.all],
                    ['SHALETA', 'Shaleta'],
                    ['SUNDAY_GALLECS', 'Gallecs'],
                    ['RETREAT', 'Retiros'],
                    ['ARTE_Y_ASANA', 'Arte y Asana'],
                    ['PRIVATE', 'Privados'],
                  ] as const).map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setGalleryFilter(id)}
                      className={`shrink-0 px-3.5 py-2 rounded-full text-[11px] font-semibold border ${
                        galleryFilter === id
                          ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                          : 'bg-linen-ivory text-ink-earth border-sand'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                {filteredGallery.length === 0 ? (
                  <div className="p-6 rounded-3xl bg-linen-ivory border border-sand text-center space-y-2">
                    <p className="text-[12px] text-ink-stone">No hay fotografías en esta categoría todavía.</p>
                    <button
                      type="button"
                      onClick={() => setGalleryFilter('ALL')}
                      className="px-4 py-1.5 rounded-full bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian"
                    >
                      Ver toda la galería
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-3">
                    {filteredGallery.map((item, idx) => (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => setLightboxIdx(idx)}
                        className="text-left bg-linen-ivory rounded-2xl border border-sand overflow-hidden shadow-card active:scale-95 transition-transform"
                      >
                        <img src={item.imageUrl} alt={pick(item.title)} className="w-full aspect-[4/5] object-cover" />
                        <div className="p-2.5">
                          <p className="text-[12px] font-semibold text-ink-obsidian truncate">{pick(item.title)}</p>
                          <p className="text-[10px] text-ink-stone line-clamp-1">{pick(item.caption)}</p>
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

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
                      { label: '1 día/sem', price: formatEur(state.settings.pricing.plan1DayCents), sub: '4 ses/mes', defaultDay: 'Solo Martes' },
                      { label: '2 días/sem', price: formatEur(state.settings.pricing.plan2DaysCents), sub: '8 ses/mes', highlight: true, defaultDay: 'Martes y Jueves' },
                      { label: 'Suelta', price: formatEur(state.settings.pricing.dropInCents), sub: '1 sesión', defaultDay: 'Clase suelta' },
                    ].map((plan) => (
                      <button
                        key={plan.label}
                        type="button"
                        onClick={() => {
                          setWlPlan(`${plan.label} (${plan.price})`);
                          setWlDay(plan.defaultDay);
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
                      a: 'Los domingos no admiten cancelación, pero puedes solicitar ceder tu plaza a una amiga desde la app para que Laura la confirme sin coste.',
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

      {/* Lightbox with mobile swipe */}
      <AnimatePresence>
        {lightboxIdx !== null && filteredGallery[lightboxIdx] && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setLightboxIdx(null);
            }}
            onTouchStart={(e) => {
              swipeStartX.current = e.touches[0]?.clientX ?? null;
            }}
            onTouchEnd={(e) => {
              if (swipeStartX.current === null) return;
              const dx = (e.changedTouches[0]?.clientX ?? swipeStartX.current) - swipeStartX.current;
              swipeStartX.current = null;
              if (Math.abs(dx) > 45) {
                setLightboxIdx((curr) =>
                  curr === null
                    ? null
                    : dx < 0
                      ? (curr + 1) % filteredGallery.length
                      : (curr - 1 + filteredGallery.length) % filteredGallery.length
                );
              }
            }}
            className="absolute inset-0 z-[60] bg-ink-obsidian/95 flex flex-col items-center justify-between p-5 text-linen-ivory"
          >
            <div className="w-full flex items-center justify-between pt-6">
              <span className="text-[12px] tabular-nums opacity-80">
                {lightboxIdx + 1} / {filteredGallery.length}
              </span>
              <button
                type="button"
                onClick={() => setLightboxIdx(null)}
                aria-label="Cerrar galería"
                className="w-10 h-10 rounded-full bg-linen-ivory/15 flex items-center justify-center"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={filteredGallery[lightboxIdx].imageUrl}
              alt={pick(filteredGallery[lightboxIdx].title)}
              className="max-h-[62%] w-full object-contain rounded-2xl"
            />
            <div className="w-full space-y-4 pb-6">
              <div className="text-center">
                <h3 className="font-serif text-[24px]">{pick(filteredGallery[lightboxIdx].title)}</h3>
                <p className="text-[12px] text-linen-logo/80 mt-0.5">{pick(filteredGallery[lightboxIdx].caption)}</p>
              </div>
              <div className="flex justify-center gap-4">
                <button
                  type="button"
                  onClick={() =>
                    setLightboxIdx((lightboxIdx - 1 + filteredGallery.length) % filteredGallery.length)
                  }
                  aria-label="Anterior"
                  className="w-11 h-11 rounded-full bg-linen-ivory/15 flex items-center justify-center"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setLightboxIdx((lightboxIdx + 1) % filteredGallery.length)}
                  aria-label="Siguiente"
                  className="w-11 h-11 rounded-full bg-linen-ivory/15 flex items-center justify-center"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Shaleta Waitlist / Plaza Request Sheet */}
      <BottomSheet
        open={waitlistOpen}
        onClose={() => setWaitlistOpen(false)}
        title="Solicitar plaza en Shaleta"
        subtitle={`Tarifa seleccionada: ${wlPlan} · Martes y Jueves 20–21 h`}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (!wlName.trim() || !wlPhone.trim()) return;
            submitPrivateInquiry({
              serviceType: 'PRIVATE_CLASS',
              requesterName: wlName.trim(),
              email: 'alumna@shaleta.es',
              phoneE164: wlPhone.trim(),
              preferredDates: wlDay,
              estimatedPax: 1,
              locationPreference: 'Espai Shaleta (M/J 20–21h)',
              message: `Solicitud plaza Shaleta · ${wlPlan} · Día: ${wlDay}${wlInjury.trim() ? ` · Lesiones: ${wlInjury.trim()}` : ''}`,
            });
            setWlName('');
            setWlPhone('');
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
            placeholder="Tu nombre completo *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            required
            type="tel"
            value={wlPhone}
            onChange={(e) => setWlPhone(e.target.value)}
            placeholder="Teléfono WhatsApp *"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <select
            value={wlDay}
            onChange={(e) => setWlDay(e.target.value)}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          >
            <option value="Martes y Jueves">Martes y Jueves (2 días/sem)</option>
            <option value="Solo Martes">Solo Martes (1 día/sem)</option>
            <option value="Solo Jueves">Solo Jueves (1 día/sem)</option>
            <option value="Clase suelta">Clase suelta puntual (10 €)</option>
          </select>
          <input
            type="text"
            value={wlInjury}
            onChange={(e) => setWlInjury(e.target.value)}
            placeholder="¿Alguna lesión o adaptación? (opcional)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Enviar solicitud a Laura
          </button>
          <a
            href={buildWhatsAppUrl(
              state.settings.whatsappContactE164,
              `Hola Laura! Me gustaría solicitar plaza en Shaleta (${wlPlan}, ${wlDay}).`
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
