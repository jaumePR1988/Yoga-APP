import React, { useEffect, useMemo, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { parseDateKey, toDateKey } from '../../domain/dateUtils';
import type { RegularSession, StudioEvent } from '../../types/domain';

export interface AnnualCalendarGridProps {
  year: number;
  onYearChange: (year: number) => void;
  closures: string[];
  sessions: Pick<RegularSession, 'id' | 'dateKey' | 'dayOfWeek' | 'status' | 'occupiedCount' | 'capacity'>[];
  events: Pick<StudioEvent, 'id' | 'kind' | 'title' | 'startDate' | 'endDate' | 'isPublic' | 'status'>[];
  editable?: boolean;
  onToggleHoliday?: (dateKey: string) => void;
  onSelectEvent?: (eventId: string) => void;
  lang?: 'es' | 'ca';
}

type CalendarViewMode = 'month' | 'year';

type SessionLite = AnnualCalendarGridProps['sessions'][number];
type EventLite = AnnualCalendarGridProps['events'][number];

const MONTH_NAMES = {
  es: [
    'Enero',
    'Febrero',
    'Marzo',
    'Abril',
    'Mayo',
    'Junio',
    'Julio',
    'Agosto',
    'Septiembre',
    'Octubre',
    'Noviembre',
    'Diciembre',
  ],
  ca: [
    'Gener',
    'Febrer',
    'Març',
    'Abril',
    'Maig',
    'Juny',
    'Juliol',
    'Agost',
    'Setembre',
    'Octubre',
    'Novembre',
    'Desembre',
  ],
};

const MONTH_SHORT = {
  es: ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Sep', 'Oct', 'Nov', 'Dic'],
  ca: ['Gen', 'Feb', 'Mar', 'Abr', 'Mai', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Des'],
};

const WEEKDAY_HEADERS = {
  es: ['L', 'M', 'X', 'J', 'V', 'S', 'D'],
  ca: ['Dl', 'Dm', 'Dc', 'Dj', 'Dv', 'Ds', 'Dg'],
};

const COPY = {
  es: {
    calendarTitle: 'Calendario',
    prevYear: 'Año anterior',
    nextYear: 'Año siguiente',
    monthView: 'Mes',
    yearView: 'Año completo',
    activeClass: 'Clase M/J activa',
    holiday: 'Festivo / Sin clase',
    retreat: 'Retiro',
    sunday: 'Domingo',
    arteYAsana: 'Arte y Asana',
    privateEvent: 'Privado',
    activeShort: 'M/J',
    holidaysShort: 'fest.',
    eventsLabel: 'eventos',
    eventSingular: 'evento',
    editHint: 'Toca un martes o jueves para marcarlo como festivo o reactivar la clase.',
    monthEventsHeading: 'Eventos del mes',
    noMonthEvents: 'Sin retiros, domingos ni talleres programados este mes.',
    markHoliday: 'Marcar festivo',
    restoreClass: 'Reactivar clase',
    classActiveDetail: 'Clase regular · 20:00–21:00',
    holidayDetail: 'Festivo · Sin clase regular',
    spots: 'plazas',
    tuesday: 'Martes',
    thursday: 'Jueves',
    today: 'Hoy',
    privateTag: 'Privado',
  },
  ca: {
    calendarTitle: 'Calendari',
    prevYear: 'Any anterior',
    nextYear: 'Any següent',
    monthView: 'Mes',
    yearView: 'Any complet',
    activeClass: 'Classe Dm/Dj activa',
    holiday: 'Festiu / Sense classe',
    retreat: 'Retir',
    sunday: 'Diumenge',
    arteYAsana: 'Art i Asana',
    privateEvent: 'Privat',
    activeShort: 'Dm/Dj',
    holidaysShort: 'fest.',
    eventsLabel: 'esdeveniments',
    eventSingular: 'esdeveniment',
    editHint: 'Toca un dimarts o dijous per marcar-lo com a festiu o reactivar la classe.',
    monthEventsHeading: 'Esdeveniments del mes',
    noMonthEvents: 'Sense retirs, diumenges ni tallers programats aquest mes.',
    markHoliday: 'Marcar festiu',
    restoreClass: 'Reactivar classe',
    classActiveDetail: 'Classe regular · 20:00–21:00',
    holidayDetail: 'Festiu · Sense classe regular',
    spots: 'places',
    tuesday: 'Dimarts',
    thursday: 'Dijous',
    today: 'Avui',
    privateTag: 'Privat',
  },
};

function expandDateKeys(startDate: string, endDate: string): string[] {
  if (!startDate) return [];
  const start = parseDateKey(startDate);
  const end = endDate ? parseDateKey(endDate) : start;
  if (end.getTime() < start.getTime()) return [startDate];

  const keys: string[] = [];
  const cursor = new Date(start.getFullYear(), start.getMonth(), start.getDate(), 12, 0, 0);
  const limit = 45;
  let guard = 0;

  while (cursor.getTime() <= end.getTime() && guard < limit) {
    keys.push(toDateKey(cursor));
    cursor.setDate(cursor.getDate() + 1);
    guard += 1;
  }
  return keys;
}

function getEventBadgeStyle(kind: EventLite['kind']): {
  bg: string;
  text: string;
  dot: string;
  ring: string;
  labelKey: 'retreat' | 'sunday' | 'arteYAsana' | 'privateEvent';
} {
  switch (kind) {
    case 'RETREAT':
      return {
        bg: 'bg-terracotta',
        text: 'text-linen-ivory',
        dot: 'bg-terracotta',
        ring: 'ring-terracotta/50',
        labelKey: 'retreat',
      };
    case 'SUNDAY_INDOOR':
    case 'SUNDAY_GALLECS':
      return {
        bg: 'bg-eucalyptus-deep',
        text: 'text-linen-ivory',
        dot: 'bg-eucalyptus-deep',
        ring: 'ring-eucalyptus-deep/45',
        labelKey: 'sunday',
      };
    case 'ARTE_Y_ASANA':
      return {
        bg: 'bg-terracotta-dark',
        text: 'text-linen-ivory',
        dot: 'bg-terracotta-dark',
        ring: 'ring-terracotta-dark/60',
        labelKey: 'arteYAsana',
      };
    case 'PRIVATE_EVENT':
    default:
      return {
        bg: 'bg-oak',
        text: 'text-linen-ivory',
        dot: 'bg-oak',
        ring: 'ring-oak/60',
        labelKey: 'privateEvent',
      };
  }
}

interface DaySummary {
  day: number;
  dateKey: string;
  dow: number; // 0=Sun..6=Sat
  isTueThu: boolean;
  isHoliday: boolean;
  isActiveMj: boolean;
  session?: SessionLite;
  dayEvents: EventLite[];
}

function getMonthDaysData(
  year: number,
  monthIndex: number,
  closureSet: Set<string>,
  sessionByDate: Map<string, SessionLite>,
  eventsByDate: Map<string, EventLite[]>
): {
  leadingEmpty: number;
  days: DaySummary[];
  activeMjCount: number;
  holidayCount: number;
  monthEvents: EventLite[];
} {
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  const firstWeekday = new Date(year, monthIndex, 1, 12, 0, 0).getDay();
  // Monday-first grid: Mon=0..Sun=6
  const leadingEmpty = (firstWeekday + 6) % 7;

  const days: DaySummary[] = [];
  let activeMjCount = 0;
  let holidayCount = 0;
  const seenEventIds = new Set<string>();
  const monthEvents: EventLite[] = [];

  for (let day = 1; day <= daysInMonth; day += 1) {
    const date = new Date(year, monthIndex, day, 12, 0, 0);
    const dateKey = toDateKey(date);
    const dow = date.getDay();
    const isTueThu = dow === 2 || dow === 4;
    const session = sessionByDate.get(dateKey);
    const isCancelledSession =
      session?.status === 'CANCELLED_HOLIDAY' || session?.status === 'CANCELLED_STUDIO';
    const isHoliday = closureSet.has(dateKey) || isCancelledSession;
    const isActiveMj = isTueThu && !isHoliday;

    if (isActiveMj) activeMjCount += 1;
    if (isTueThu && isHoliday) holidayCount += 1;

    const dayEvents = eventsByDate.get(dateKey) ?? [];
    for (const evt of dayEvents) {
      if (!seenEventIds.has(evt.id)) {
        seenEventIds.add(evt.id);
        monthEvents.push(evt);
      }
    }

    days.push({
      day,
      dateKey,
      dow,
      isTueThu,
      isHoliday,
      isActiveMj,
      session,
      dayEvents,
    });
  }

  monthEvents.sort((a, b) => a.startDate.localeCompare(b.startDate));
  return { leadingEmpty, days, activeMjCount, holidayCount, monthEvents };
}

function getPrimaryEvent(dayEvents: EventLite[]): EventLite | undefined {
  if (dayEvents.length === 0) return undefined;
  const priority: Record<EventLite['kind'], number> = {
    RETREAT: 1,
    ARTE_Y_ASANA: 2,
    SUNDAY_INDOOR: 3,
    SUNDAY_GALLECS: 3,
    PRIVATE_EVENT: 4,
  };
  return [...dayEvents].sort((a, b) => priority[a.kind] - priority[b.kind])[0];
}

function formatShortDateRange(startDate: string, endDate: string, lang: 'es' | 'ca'): string {
  const s = parseDateKey(startDate);
  if (!endDate || endDate === startDate) {
    return `${s.getDate()} ${MONTH_SHORT[lang][s.getMonth()]}`;
  }
  const e = parseDateKey(endDate);
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${s.getDate()}–${e.getDate()} ${MONTH_SHORT[lang][s.getMonth()]}`;
  }
  return `${s.getDate()} ${MONTH_SHORT[lang][s.getMonth()]} – ${e.getDate()} ${MONTH_SHORT[lang][e.getMonth()]}`;
}

export const AnnualCalendarGrid: React.FC<AnnualCalendarGridProps> = ({
  year,
  onYearChange,
  closures,
  sessions,
  events,
  editable = false,
  onToggleHoliday,
  onSelectEvent,
  lang = 'es',
}) => {
  const copy = COPY[lang];
  const today = useMemo(() => new Date(), []);
  const todayKey = useMemo(() => toDateKey(today), [today]);

  const [viewMode, setViewMode] = useState<CalendarViewMode>('month');
  const [selectedMonth, setSelectedMonth] = useState<number>(() =>
    year === today.getFullYear() ? today.getMonth() : 0
  );
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  useEffect(() => {
    setSelectedDateKey(null);
  }, [year, selectedMonth]);

  const closureSet = useMemo(() => new Set(closures), [closures]);

  const sessionByDate = useMemo(() => {
    const map = new Map<string, SessionLite>();
    for (const s of sessions) {
      map.set(s.dateKey, s);
    }
    return map;
  }, [sessions]);

  const eventsByDate = useMemo(() => {
    const map = new Map<string, EventLite[]>();
    for (const evt of events) {
      if (evt.status === 'CANCELLED') continue;
      const keys = expandDateKeys(evt.startDate, evt.endDate);
      for (const k of keys) {
        const list = map.get(k);
        if (list) {
          list.push(evt);
        } else {
          map.set(k, [evt]);
        }
      }
    }
    return map;
  }, [events]);

  const allMonths = useMemo(
    () =>
      Array.from({ length: 12 }, (_, monthIndex) =>
        getMonthDaysData(year, monthIndex, closureSet, sessionByDate, eventsByDate)
      ),
    [year, closureSet, sessionByDate, eventsByDate]
  );

  const activeMonthData = allMonths[selectedMonth];

  const selectedDayInfo = useMemo(
    () => activeMonthData.days.find((d) => d.dateKey === selectedDateKey) ?? null,
    [activeMonthData, selectedDateKey]
  );

  const yearTotals = useMemo(
    () =>
      allMonths.reduce(
        (acc, m) => ({
          mj: acc.mj + m.activeMjCount,
          holidays: acc.holidays + m.holidayCount,
        }),
        { mj: 0, holidays: 0 }
      ),
    [allMonths]
  );

  const handleDayPress = (dayInfo: DaySummary) => {
    setSelectedDateKey(dayInfo.dateKey);

    if (editable && dayInfo.isTueThu && onToggleHoliday) {
      onToggleHoliday(dayInfo.dateKey);
      return;
    }

    if (dayInfo.dayEvents.length === 1 && onSelectEvent) {
      onSelectEvent(dayInfo.dayEvents[0].id);
    }
  };

  const getCellClasses = (dayInfo: DaySummary): string => {
    const primaryEvent = getPrimaryEvent(dayInfo.dayEvents);
    const isSelected = selectedDateKey === dayInfo.dateKey;
    const isToday = dayInfo.dateKey === todayKey;

    if (dayInfo.isTueThu && dayInfo.isHoliday) {
      return `bg-ochre text-linen-ivory ${isSelected ? 'ring-2 ring-ink-obsidian ring-offset-1 ring-offset-linen-ivory' : isToday ? 'ring-2 ring-ochre-deep' : ''}`;
    }

    if (primaryEvent) {
      const style = getEventBadgeStyle(primaryEvent.kind);
      const arteRing = primaryEvent.kind === 'ARTE_Y_ASANA' ? 'ring-1 ring-terracotta-dark/40' : '';
      return `${style.bg} ${style.text} ${arteRing} ${isSelected ? 'ring-2 ring-ink-obsidian ring-offset-1 ring-offset-linen-ivory' : ''}`;
    }

    if (dayInfo.isActiveMj) {
      return `bg-eucalyptus text-linen-ivory ${isSelected ? 'ring-2 ring-ink-obsidian ring-offset-1 ring-offset-linen-ivory' : isToday ? 'ring-2 ring-eucalyptus-deep' : ''}`;
    }

    if (isToday) {
      return 'bg-travertine text-ink-obsidian ring-2 ring-terracotta font-semibold';
    }

    return isSelected
      ? 'bg-travertine text-ink-obsidian ring-1 ring-sand'
      : 'bg-linen-canvas/80 text-ink-earth hover:bg-travertine';
  };

  const getMiniDotClass = (dayInfo: DaySummary): string => {
    if (dayInfo.isTueThu && dayInfo.isHoliday) return 'bg-ochre';
    const primaryEvent = getPrimaryEvent(dayInfo.dayEvents);
    if (primaryEvent) {
      if (primaryEvent.kind === 'ARTE_Y_ASANA') {
        return 'bg-terracotta-dark ring-1 ring-terracotta-dark/40';
      }
      return getEventBadgeStyle(primaryEvent.kind).bg;
    }
    if (dayInfo.isActiveMj) return 'bg-eucalyptus';
    return 'bg-sand/55';
  };

  const buildDayAriaLabel = (dayInfo: DaySummary): string => {
    const parts = [`${dayInfo.day} ${MONTH_NAMES[lang][selectedMonth]} ${year}`];
    if (dayInfo.isTueThu) {
      parts.push(dayInfo.isHoliday ? copy.holiday : copy.activeClass);
    }
    for (const evt of dayInfo.dayEvents) {
      parts.push(evt.title);
    }
    return parts.join(' · ');
  };

  return (
    <section
      aria-label={`${copy.calendarTitle} ${year} · La Shaleta`}
      className="bg-linen-ivory border border-sand rounded-3xl shadow-card overflow-hidden"
    >
      {/* Dynamic Year Header */}
      <div className="px-4 pt-4 pb-3 border-b border-sand/70 bg-gradient-to-b from-linen-ivory to-linen-canvas/50">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <div className="w-8 h-8 rounded-full bg-travertine border border-sand flex items-center justify-center shrink-0">
              <CalendarDays className="w-4 h-4 text-terracotta" strokeWidth={1.8} />
            </div>
            <div className="min-w-0">
              <h2 className="font-serif text-[21px] leading-tight text-ink-obsidian truncate tabular-nums">
                {copy.calendarTitle} {year} · La Shaleta
              </h2>
              <p className="text-[11px] text-ink-stone tabular-nums">
                {yearTotals.mj} {copy.activeShort} · {yearTotals.holidays} {copy.holidaysShort}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => onYearChange(year - 1)}
              aria-label={copy.prevYear}
              className="w-9 h-9 rounded-full bg-travertine border border-sand flex items-center justify-center text-ink-obsidian active:scale-95 transition-transform"
            >
              <ChevronLeft className="w-4 h-4" strokeWidth={2} />
            </button>
            <button
              type="button"
              onClick={() => onYearChange(year + 1)}
              aria-label={copy.nextYear}
              className="w-9 h-9 rounded-full bg-travertine border border-sand flex items-center justify-center text-ink-obsidian active:scale-95 transition-transform"
            >
              <ChevronRight className="w-4 h-4" strokeWidth={2} />
            </button>
          </div>
        </div>

        {/* View Toggle Pills */}
        <div className="mt-3 p-1 rounded-full bg-travertine border border-sand/80 grid grid-cols-2 gap-1">
          <button
            type="button"
            aria-pressed={viewMode === 'month'}
            onClick={() => setViewMode('month')}
            className={`py-2 rounded-full text-[12px] font-semibold transition-all ${
              viewMode === 'month'
                ? 'bg-ink-obsidian text-linen-ivory shadow-sm'
                : 'text-ink-earth hover:text-ink-obsidian'
            }`}
          >
            {copy.monthView}
          </button>
          <button
            type="button"
            aria-pressed={viewMode === 'year'}
            onClick={() => setViewMode('year')}
            className={`py-2 rounded-full text-[12px] font-semibold transition-all ${
              viewMode === 'year'
                ? 'bg-ink-obsidian text-linen-ivory shadow-sm'
                : 'text-ink-earth hover:text-ink-obsidian'
            }`}
          >
            {copy.yearView}
          </button>
        </div>

        {/* Color Legend */}
        <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5 text-[10px] text-ink-earth">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-eucalyptus shrink-0" />
            {copy.activeClass}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-ochre shrink-0" />
            {copy.holiday}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-terracotta shrink-0" />
            {copy.retreat}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-eucalyptus-deep shrink-0" />
            {copy.sunday}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-full bg-terracotta-dark ring-1 ring-terracotta-dark/40 shrink-0" />
            {copy.arteYAsana}
          </span>
        </div>
      </div>

      {viewMode === 'month' ? (
        <div className="p-4 space-y-3.5">
          {/* Horizontal Ene..Dic Selector Pills */}
          <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-0.5">
            {MONTH_SHORT[lang].map((label, idx) => {
              const data = allMonths[idx];
              const isActive = idx === selectedMonth;
              const hasEvents = data.monthEvents.length > 0;
              return (
                <button
                  key={label}
                  type="button"
                  aria-pressed={isActive}
                  onClick={() => setSelectedMonth(idx)}
                  className={`relative shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                    isActive
                      ? 'bg-terracotta text-linen-ivory border-terracotta'
                      : 'bg-linen-canvas text-ink-earth border-sand hover:bg-travertine'
                  }`}
                >
                  {label}
                  {hasEvents && !isActive && (
                    <span className="inline-block w-1.5 h-1.5 rounded-full bg-terracotta ml-1 align-middle" />
                  )}
                </button>
              );
            })}
          </div>

          {/* Active Month Summary */}
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-serif text-[20px] leading-none text-ink-obsidian">
              {MONTH_NAMES[lang][selectedMonth]} {year}
            </h3>
            <div className="flex items-center gap-1.5 text-[10px] font-semibold tabular-nums">
              <span className="px-2 py-0.5 rounded-full bg-eucalyptus-soft text-eucalyptus-deep">
                {activeMonthData.activeMjCount} {copy.activeShort}
              </span>
              {activeMonthData.holidayCount > 0 && (
                <span className="px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep">
                  {activeMonthData.holidayCount} {copy.holidaysShort}
                </span>
              )}
            </div>
          </div>

          {/* Weekday Headers */}
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {WEEKDAY_HEADERS[lang].map((wd) => (
              <span
                key={wd}
                className="text-[10px] font-semibold uppercase tracking-wide text-ink-stone py-1"
              >
                {wd}
              </span>
            ))}
          </div>

          {/* Interactive Calendar Grid */}
          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: activeMonthData.leadingEmpty }).map((_, i) => (
              <div key={`empty-${i}`} className="min-h-[44px]" aria-hidden="true" />
            ))}

            {activeMonthData.days.map((dayInfo) => {
              const hasMultipleEvents = dayInfo.dayEvents.length > 1;
              const hasEventOnMj = dayInfo.isTueThu && dayInfo.dayEvents.length > 0;
              const isInteractive =
                (editable && dayInfo.isTueThu) ||
                dayInfo.dayEvents.length > 0 ||
                dayInfo.isTueThu;

              return (
                <button
                  key={dayInfo.dateKey}
                  type="button"
                  onClick={() => handleDayPress(dayInfo)}
                  aria-label={buildDayAriaLabel(dayInfo)}
                  aria-pressed={editable && dayInfo.isTueThu ? dayInfo.isHoliday : undefined}
                  disabled={!isInteractive}
                  className={`relative min-h-[44px] rounded-xl flex flex-col items-center justify-center transition-all tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-terracotta ${
                    isInteractive ? 'active:scale-95 cursor-pointer' : 'cursor-default'
                  } ${getCellClasses(dayInfo)}`}
                >
                  <span className={`text-[13px] leading-none font-semibold ${dayInfo.isTueThu && dayInfo.isHoliday ? 'line-through decoration-linen-ivory/75' : ''}`}>
                    {dayInfo.day}
                  </span>

                  {/* Tiny indicator row for secondary metadata (e.g., event on M/J day or multiple events) */}
                  {(hasEventOnMj || hasMultipleEvents || (dayInfo.isActiveMj && dayInfo.session)) && (
                    <span className="mt-1 flex items-center gap-0.5 leading-none">
                      {hasEventOnMj && (
                        <span className="w-1.5 h-1.5 rounded-full bg-linen-ivory/95 ring-1 ring-ink-obsidian/20" />
                      )}
                      {hasMultipleEvents && (
                        <>
                          <span className="w-1 h-1 rounded-full bg-linen-ivory/90" />
                          <span className="w-1 h-1 rounded-full bg-linen-ivory/90" />
                        </>
                      )}
                      {!hasEventOnMj && !hasMultipleEvents && dayInfo.isActiveMj && dayInfo.session && (
                        <span className="text-[8px] font-medium text-linen-ivory/90 tracking-tight">
                          {dayInfo.session.occupiedCount}/{dayInfo.session.capacity}
                        </span>
                      )}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {editable && (
            <p className="text-[11px] text-ink-stone bg-travertine/70 border border-sand/60 rounded-xl px-3 py-2 flex items-start gap-2">
              <Sparkles className="w-3.5 h-3.5 text-ochre shrink-0 mt-0.5" strokeWidth={1.8} />
              <span>{copy.editHint}</span>
            </p>
          )}

          {/* Selected Tue/Thu Quick Status Strip */}
          {selectedDayInfo && selectedDayInfo.isTueThu && (
            <div className="p-3 rounded-2xl bg-linen-canvas border border-sand flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[12px] font-semibold text-ink-obsidian">
                  {selectedDayInfo.dow === 2 ? copy.tuesday : copy.thursday}{' '}
                  {selectedDayInfo.day} {MONTH_NAMES[lang][selectedMonth]}
                </p>
                <p className="text-[11px] text-ink-stone tabular-nums">
                  {selectedDayInfo.isHoliday
                    ? copy.holidayDetail
                    : selectedDayInfo.session
                      ? `${copy.classActiveDetail} · ${selectedDayInfo.session.occupiedCount}/${selectedDayInfo.session.capacity} ${copy.spots}`
                      : copy.classActiveDetail}
                </p>
              </div>
              {editable && onToggleHoliday && (
                <button
                  type="button"
                  onClick={() => onToggleHoliday(selectedDayInfo.dateKey)}
                  className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border transition-colors ${
                    selectedDayInfo.isHoliday
                      ? 'bg-eucalyptus-soft text-eucalyptus-deep border-eucalyptus/40'
                      : 'bg-ochre-soft text-ochre-deep border-ochre/40'
                  }`}
                >
                  {selectedDayInfo.isHoliday ? copy.restoreClass : copy.markHoliday}
                </button>
              )}
            </div>
          )}

          {/* Events Below the Month Grid */}
          <div className="pt-1 border-t border-sand/60 space-y-2">
            <div className="flex items-center justify-between">
              <h4 className="text-[11px] font-semibold uppercase tracking-wider text-ink-stone">
                {copy.monthEventsHeading}
              </h4>
              <span className="text-[10px] text-ink-stone tabular-nums">
                {activeMonthData.monthEvents.length}{' '}
                {activeMonthData.monthEvents.length === 1 ? copy.eventSingular : copy.eventsLabel}
              </span>
            </div>

            {activeMonthData.monthEvents.length === 0 ? (
              <p className="text-[11px] text-ink-stone py-1">{copy.noMonthEvents}</p>
            ) : (
              <div className="space-y-1.5">
                {activeMonthData.monthEvents.map((evt) => {
                  const style = getEventBadgeStyle(evt.kind);
                  return (
                    <button
                      key={evt.id}
                      type="button"
                      onClick={() => onSelectEvent?.(evt.id)}
                      disabled={!onSelectEvent}
                      className="w-full text-left px-3 py-2.5 rounded-2xl bg-linen-canvas border border-sand flex items-center gap-2.5 hover:bg-travertine active:scale-[0.99] transition-all disabled:cursor-default"
                    >
                      <span className={`w-2.5 h-2.5 rounded-full shrink-0 ${style.dot}`} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5">
                          <p className="text-[12px] font-semibold text-ink-obsidian truncate">
                            {evt.title}
                          </p>
                          {!evt.isPublic && (
                            <span className="shrink-0 px-1.5 py-0.5 rounded-full text-[9px] font-semibold bg-travertine text-ink-stone border border-sand">
                              {copy.privateTag}
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-ink-stone tabular-nums">
                          {formatShortDateRange(evt.startDate, evt.endDate, lang)} ·{' '}
                          {copy[style.labelKey]}
                        </p>
                      </div>
                      {onSelectEvent && (
                        <ChevronRight className="w-4 h-4 text-ink-stone shrink-0" strokeWidth={1.8} />
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Full-Year 12-Month Overview */
        <div className="p-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
            {MONTH_NAMES[lang].map((monthName, monthIndex) => {
              const data = allMonths[monthIndex];
              const isCurrentMonth =
                year === today.getFullYear() && monthIndex === today.getMonth();

              return (
                <button
                  key={monthName}
                  type="button"
                  onClick={() => {
                    setSelectedMonth(monthIndex);
                    setViewMode('month');
                  }}
                  aria-label={`${monthName} ${year}: ${data.activeMjCount} ${copy.activeShort}, ${data.holidayCount} ${copy.holidaysShort}`}
                  className={`text-left p-2.5 rounded-2xl border transition-all active:scale-[0.98] ${
                    isCurrentMonth
                      ? 'bg-linen-ivory border-terracotta ring-1 ring-terracotta/25 shadow-sm'
                      : 'bg-linen-canvas border-sand hover:bg-travertine/70'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1 mb-2">
                    <span className="font-serif text-[15px] leading-none font-semibold text-ink-obsidian truncate">
                      {monthName}
                    </span>
                    {data.monthEvents.length > 0 && (
                      <span className="shrink-0 w-2 h-2 rounded-full bg-terracotta" />
                    )}
                  </div>

                  {/* Mini 7-column calendar mosaic */}
                  <div className="grid grid-cols-7 gap-[3px] mb-2">
                    {Array.from({ length: data.leadingEmpty }).map((_, i) => (
                      <span key={`m-e-${i}`} className="aspect-square" aria-hidden="true" />
                    ))}
                    {data.days.map((d) => (
                      <span
                        key={d.dateKey}
                        className={`aspect-square rounded-[3px] ${getMiniDotClass(d)}`}
                      />
                    ))}
                  </div>

                  {/* Monthly Counts */}
                  <div className="flex flex-wrap items-center gap-1 text-[9.5px] font-semibold tabular-nums">
                    <span className="px-1.5 py-0.5 rounded-full bg-eucalyptus-soft text-eucalyptus-deep">
                      {data.activeMjCount} {copy.activeShort}
                    </span>
                    {data.holidayCount > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-ochre-soft text-ochre-deep">
                        {data.holidayCount} {copy.holidaysShort}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </section>
  );
};
