import type { RegularSession, StudentRecord } from '../types/domain';
import { toDateKey } from './dateUtils';

export interface CalendarTueThuEntry {
  dateKey: string;
  dayOfWeek: 'TUE' | 'THU';
  monthKey: string;
}

export interface ActiveMonthSessionsSummary {
  count: number;
  totalHours: number;
  dates: string[];
}

export interface StudentMonthCalendarQuota {
  availableInCalendar: number;
  quotaCap: number;
  effectiveAvailable: number;
  usedCount: number;
  remaining: number;
}

function pad(n: number): string {
  return String(n).padStart(2, '0');
}

function parseYearMonth(yearMonth: string): { year: number; monthIndex: number } | null {
  const parts = yearMonth.split('-').map(Number);
  if (parts.length !== 2 || !parts[0] || !parts[1] || parts[1] < 1 || parts[1] > 12) {
    return null;
  }
  return { year: parts[0], monthIndex: parts[1] - 1 };
}

/**
 * Generates every real Tuesday and Thursday from January 1 to December 31
 * for any given year. Uses local noon dates to prevent DST/UTC day-shift bugs
 * and respects leap years natively.
 */
export function getYearTuesThurs(year: number): CalendarTueThuEntry[] {
  const entries: CalendarTueThuEntry[] = [];
  for (let monthIndex = 0; monthIndex < 12; monthIndex++) {
    const daysInMonth = new Date(year, monthIndex + 1, 0, 12, 0, 0).getDate();
    const monthKey = `${year}-${pad(monthIndex + 1)}`;
    for (let day = 1; day <= daysInMonth; day++) {
      const dt = new Date(year, monthIndex, day, 12, 0, 0);
      const dow = dt.getDay();
      if (dow === 2) {
        entries.push({ dateKey: toDateKey(dt), dayOfWeek: 'TUE', monthKey });
      } else if (dow === 4) {
        entries.push({ dateKey: toDateKey(dt), dayOfWeek: 'THU', monthKey });
      }
    }
  }
  return entries;
}

/**
 * Returns active Tuesday/Thursday sessions in a specific YYYY-MM month.
 * Uses generated non-cancelled, non-holiday sessions when present for that month,
 * or falls back to the real calendar Tue/Thu dates minus studio closures.
 */
export function getActiveSessionsInMonth(
  sessions: Pick<RegularSession, 'dateKey' | 'status' | 'durationHours' | 'dayOfWeek'>[],
  closures: string[],
  yearMonth: string
): ActiveMonthSessionsSummary {
  const closureSet = new Set(closures);
  const monthSessions = sessions.filter((s) => s.dateKey.startsWith(yearMonth));

  if (monthSessions.length > 0) {
    const seenDates = new Set<string>();
    const dates: string[] = [];
    let totalHours = 0;

    const sorted = [...monthSessions].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    for (const sess of sorted) {
      if (
        sess.status === 'CANCELLED_HOLIDAY' ||
        sess.status === 'CANCELLED_STUDIO' ||
        closureSet.has(sess.dateKey) ||
        seenDates.has(sess.dateKey)
      ) {
        continue;
      }
      seenDates.add(sess.dateKey);
      dates.push(sess.dateKey);
      const hours =
        typeof sess.durationHours === 'number' && Number.isFinite(sess.durationHours) && sess.durationHours > 0
          ? sess.durationHours
          : 1;
      totalHours += hours;
    }

    return {
      count: dates.length,
      totalHours: Math.round(totalHours * 100) / 100,
      dates,
    };
  }

  const parsed = parseYearMonth(yearMonth);
  if (!parsed) {
    return { count: 0, totalHours: 0, dates: [] };
  }

  const calendarDates = getYearTuesThurs(parsed.year)
    .filter((item) => item.monthKey === yearMonth && !closureSet.has(item.dateKey))
    .map((item) => item.dateKey);

  return {
    count: calendarDates.length,
    totalHours: calendarDates.length,
    dates: calendarDates,
  };
}

/**
 * Calculates a student's real-calendar quota availability for a YYYY-MM month,
 * supporting fixed Tuesday, fixed Thursday, 2-day (TUE+THU), and admin-only
 * flexible 1-day (`isAlternate`, max 4/month combined).
 */
export function getStudentMonthCalendarQuota(
  student: StudentRecord,
  sessions: Pick<RegularSession, 'dateKey' | 'status' | 'dayOfWeek' | 'bookings'>[],
  closures: string[],
  yearMonth: string
): StudentMonthCalendarQuota {
  if (student.plan !== 'PLAN_1_DAY' && student.plan !== 'PLAN_2_DAYS') {
    return {
      availableInCalendar: 0,
      quotaCap: 0,
      effectiveAvailable: 0,
      usedCount: 0,
      remaining: 0,
    };
  }

  const closureSet = new Set(closures);
  const monthSessions = sessions.filter((s) => s.dateKey.startsWith(yearMonth));

  let availableTue = 0;
  let availableThu = 0;

  if (monthSessions.length > 0) {
    const seenDates = new Set<string>();
    for (const sess of monthSessions) {
      if (
        sess.status === 'CANCELLED_HOLIDAY' ||
        sess.status === 'CANCELLED_STUDIO' ||
        closureSet.has(sess.dateKey) ||
        seenDates.has(sess.dateKey)
      ) {
        continue;
      }
      seenDates.add(sess.dateKey);
      if (sess.dayOfWeek === 'TUE') availableTue += 1;
      if (sess.dayOfWeek === 'THU') availableThu += 1;
    }
  } else {
    const parsed = parseYearMonth(yearMonth);
    if (parsed) {
      for (const item of getYearTuesThurs(parsed.year)) {
        if (item.monthKey !== yearMonth || closureSet.has(item.dateKey)) continue;
        if (item.dayOfWeek === 'TUE') availableTue += 1;
        if (item.dayOfWeek === 'THU') availableThu += 1;
      }
    }
  }

  const countBookingsForMonth = (days: Set<'TUE' | 'THU'>): number => {
    let total = 0;
    for (const sess of monthSessions) {
      if (!days.has(sess.dayOfWeek) || !sess.bookings) continue;
      const hasBooking = sess.bookings.some(
        (b) =>
          b.studentId === student.id &&
          b.quotaConsumed &&
          b.status !== 'CANCELLED_BY_STUDIO'
      );
      if (hasBooking) total += 1;
    }
    return total;
  };

  const isCurrentBillingMonth = student.monthlyPaymentMonth === yearMonth;
  let availableInCalendar = 0;
  let quotaCap = 0;
  let usedCount = 0;

  if (student.plan === 'PLAN_2_DAYS') {
    quotaCap = 8;
    availableInCalendar = availableTue + availableThu;
    usedCount = isCurrentBillingMonth
      ? (student.sessionsUsedByWeekday.TUE || 0) + (student.sessionsUsedByWeekday.THU || 0)
      : countBookingsForMonth(new Set(['TUE', 'THU']));
  } else if (student.isAlternate) {
    quotaCap = 4;
    availableInCalendar = availableTue + availableThu;
    usedCount = isCurrentBillingMonth
      ? (student.sessionsUsedByWeekday.TUE || 0) + (student.sessionsUsedByWeekday.THU || 0)
      : countBookingsForMonth(new Set(['TUE', 'THU']));
  } else {
    quotaCap = 4;
    const assignedDay = student.assignedDays[0];
    if (assignedDay === 'TUE') {
      availableInCalendar = availableTue;
      usedCount = isCurrentBillingMonth
        ? student.sessionsUsedByWeekday.TUE || 0
        : countBookingsForMonth(new Set(['TUE']));
    } else if (assignedDay === 'THU') {
      availableInCalendar = availableThu;
      usedCount = isCurrentBillingMonth
        ? student.sessionsUsedByWeekday.THU || 0
        : countBookingsForMonth(new Set(['THU']));
    } else {
      availableInCalendar = 0;
      usedCount = 0;
    }
  }

  const effectiveAvailable = Math.min(availableInCalendar, quotaCap);
  const remaining = Math.max(0, effectiveAvailable - usedCount);

  return {
    availableInCalendar,
    quotaCap,
    effectiveAvailable,
    usedCount,
    remaining,
  };
}

/**
 * Returns true if the given date (default: today) is the last Monday of its calendar month,
 * i.e. Monday and adding 7 days lands in the following month.
 */
export function isLastMondayOfMonth(date: Date = new Date()): boolean {
  const localNoon = new Date(date.getFullYear(), date.getMonth(), date.getDate(), 12, 0, 0);
  if (localNoon.getDay() !== 1) return false;
  const nextWeek = new Date(
    localNoon.getFullYear(),
    localNoon.getMonth(),
    localNoon.getDate() + 7,
    12,
    0,
    0
  );
  return nextWeek.getMonth() !== localNoon.getMonth();
}
