import type { Weekday } from '../types/domain';

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

/** Parse YYYY-MM-DD at local noon to avoid DST/UTC day-shift bugs. */
export function parseDateKey(dateKey: string): Date {
  const parts = dateKey.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) {
    return new Date();
  }
  return new Date(parts[0], parts[1] - 1, parts[2], 12, 0, 0);
}

export function toDateKey(d: Date): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function getWeekdayFromDateKey(dateKey: string): number {
  return parseDateKey(dateKey).getDay(); // 0 = Sun, 1 = Mon, ... 6 = Sat
}

export function isSunday(dateKey: string): boolean {
  return getWeekdayFromDateKey(dateKey) === 0;
}

/** Returns the next date (including today if minDaysAhead===0 and matching) matching targetDow (0=Sun..6=Sat). */
export function getNextWeekday(from: Date, targetDow: number, minDaysAhead = 1): string {
  const base = new Date(from.getFullYear(), from.getMonth(), from.getDate() + minDaysAhead, 12, 0, 0);
  const diff = (targetDow - base.getDay() + 7) % 7;
  base.setDate(base.getDate() + diff);
  return toDateKey(base);
}

/** Always returns a real Friday -> Sunday range at least minDaysAhead days from `from`. */
export function getNextWeekendRange(
  from: Date,
  minDaysAhead = 18
): { startDate: string; endDate: string } {
  const friKey = getNextWeekday(from, 5, minDaysAhead);
  const fri = parseDateKey(friKey);
  const sun = new Date(fri.getFullYear(), fri.getMonth(), fri.getDate() + 2, 12, 0, 0);
  return { startDate: friKey, endDate: toDateKey(sun) };
}

/** Snaps any dateKey to itself if Sunday, or the next upcoming Sunday. */
export function nearestSunday(dateKey: string): string {
  const d = parseDateKey(dateKey);
  const dow = d.getDay();
  if (dow === 0) return dateKey;
  d.setDate(d.getDate() + (7 - dow));
  return toDateKey(d);
}

/** Finds the real 1st Tuesday of the next month (always an actual Tuesday on the calendar). */
export function getFirstTuesdayOfNextMonth(year: number, monthIndex: number): string {
  const d = new Date(year, monthIndex + 1, 1, 12, 0, 0);
  const diff = (2 - d.getDay() + 7) % 7;
  d.setDate(d.getDate() + diff);
  return toDateKey(d);
}

const SHORT_DAYS = {
  es: ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'],
  ca: ['Dg', 'Dl', 'Dm', 'Dc', 'Dj', 'Dv', 'Ds'],
};

const LONG_DAYS = {
  es: ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'],
  ca: ['Diumenge', 'Dilluns', 'Dimarts', 'Dimecres', 'Dijous', 'Divendres', 'Dissabte'],
};

const SHORT_MONTHS = {
  es: ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'],
  ca: ['gen', 'feb', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'oct', 'nov', 'des'],
};

export function formatWeekdayLong(dateKey: string, lang: 'es' | 'ca' = 'es'): string {
  const d = parseDateKey(dateKey);
  return LONG_DAYS[lang][d.getDay()];
}

export function formatHumanDate(dateKey: string, lang: 'es' | 'ca' = 'es'): string {
  if (!dateKey) return '';
  const d = parseDateKey(dateKey);
  return `${SHORT_DAYS[lang][d.getDay()]} ${d.getDate()} ${SHORT_MONTHS[lang][d.getMonth()]}`;
}

export function formatHumanDateRange(
  startDate: string,
  endDate?: string,
  lang: 'es' | 'ca' = 'es'
): string {
  if (!startDate) return '';
  if (!endDate || endDate === startDate) {
    return formatHumanDate(startDate, lang);
  }
  const s = parseDateKey(startDate);
  const e = parseDateKey(endDate);
  if (s.getMonth() === e.getMonth() && s.getFullYear() === e.getFullYear()) {
    return `${SHORT_DAYS[lang][s.getDay()]} ${s.getDate()} – ${SHORT_DAYS[lang][e.getDay()]} ${e.getDate()} ${SHORT_MONTHS[lang][e.getMonth()]}`;
  }
  return `${formatHumanDate(startDate, lang)} – ${formatHumanDate(endDate, lang)}`;
}

export function weekdayCodeFromDateKey(dateKey: string, fallback: Weekday = 'TUE'): Weekday {
  const dow = getWeekdayFromDateKey(dateKey);
  if (dow === 4) return 'THU';
  if (dow === 2) return 'TUE';
  return fallback;
}

const LONG_MONTHS = {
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

/** Returns all real Sunday date keys (YYYY-MM-DD) in a given YYYY-MM month, ascending. */
export function getSundaysInMonth(yearMonth: string): string[] {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return [];
  }
  const monthIndex = month - 1;
  const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
  const sundays: string[] = [];
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day, 12, 0, 0);
    if (dt.getDay() === 0) {
      sundays.push(toDateKey(dt));
    }
  }
  return sundays;
}

/** Shifts a YYYY-MM string by deltaMonths (can be negative or positive). */
export function shiftYearMonth(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month)) {
    const now = new Date();
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}`;
  }
  const dt = new Date(year, month - 1 + deltaMonths, 1, 12, 0, 0);
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}`;
}

/** Returns current month if at least 2 Sundays remain from `from`, otherwise next month. */
export function getUpcomingPollMonthKey(from: Date = new Date()): string {
  const todayKey = toDateKey(from);
  const currentYm = `${from.getFullYear()}-${pad(from.getMonth() + 1)}`;
  const remainingSundays = getSundaysInMonth(currentYm).filter((d) => d >= todayKey);
  if (remainingSundays.length >= 2) {
    return currentYm;
  }
  return shiftYearMonth(currentYm, 1);
}

/** Formats YYYY-MM as capitalized "Enero 2027" / "Gener 2027". */
export function formatMonthYearLabel(yearMonth: string, lang: 'es' | 'ca' = 'es'): string {
  const [yStr, mStr] = yearMonth.split('-');
  const year = Number(yStr);
  const month = Number(mStr);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) {
    return yearMonth;
  }
  return `${LONG_MONTHS[lang][month - 1]} ${year}`;
}
