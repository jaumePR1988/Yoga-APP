import type { RegularSession, StudentRecord, Weekday } from '../types/domain';

export const MONTH_NAMES_ES = [
  'enero',
  'febrero',
  'marzo',
  'abril',
  'mayo',
  'junio',
  'julio',
  'agosto',
  'septiembre',
  'octubre',
  'noviembre',
  'diciembre',
];

export const MONTH_NAMES_CA = [
  'gener',
  'febrer',
  'març',
  'abril',
  'maig',
  'juny',
  'juliol',
  'agost',
  'setembre',
  'octubre',
  'novembre',
  'desembre',
];

export function getMonthLabel(yearMonth: string, lang: 'es' | 'ca' = 'es'): string {
  const [y, m] = yearMonth.split('-').map(Number);
  if (!y || !m) return yearMonth;
  const names = lang === 'ca' ? MONTH_NAMES_CA : MONTH_NAMES_ES;
  const label = names[m - 1] ?? '';
  return `${label.charAt(0).toUpperCase()}${label.slice(1)} ${y}`;
}

/**
 * Full-calendar-month 1-month advance notice rule:
 * Request made on ANY day of month M -> month M+1 remains billed at current rate ->
 * change or cancellation takes effect on the 1st of month M+2.
 */
export function calculateEffectiveMonth(requestDate: Date = new Date()): {
  effectiveMonth: string; // YYYY-MM
  noticeBillingMonth: string; // YYYY-MM
  effectiveDateLabelEs: string;
  effectiveDateLabelCa: string;
} {
  const year = requestDate.getFullYear();
  const month = requestDate.getMonth(); // 0..11

  const noticeDate = new Date(year, month + 1, 1);
  const effDate = new Date(year, month + 2, 1);

  const fmtYm = (d: Date) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;

  return {
    noticeBillingMonth: fmtYm(noticeDate),
    effectiveMonth: fmtYm(effDate),
    effectiveDateLabelEs: `1 de ${MONTH_NAMES_ES[effDate.getMonth()]} de ${effDate.getFullYear()}`,
    effectiveDateLabelCa: `1 de ${MONTH_NAMES_CA[effDate.getMonth()]} de ${effDate.getFullYear()}`,
  };
}

export function getMonthlyQuotaCap(plan: StudentRecord['plan']): number {
  if (plan === 'PLAN_2_DAYS') return 8;
  if (plan === 'PLAN_1_DAY') return 4;
  return 0;
}

export function getWeekdayCap(student: StudentRecord, day: Weekday): number {
  if (student.plan === 'PLAN_1_DAY' && student.isAlternate) return 4;
  if (!student.assignedDays.includes(day)) return 0;
  return 4;
}

export interface BookingEligibility {
  allowed: boolean;
  mode: 'QUOTA' | 'FIFTH_WEEK_DROP_IN' | 'NON_ASSIGNED_DROP_IN' | 'ALREADY_BOOKED' | 'FULL' | 'CLOSED';
  reasonEs: string;
  reasonCa: string;
  priceCents: number;
}

export function checkRegularBookingEligibility(
  student: StudentRecord,
  session: RegularSession,
  dropInCents = 1000
): BookingEligibility {
  if (session.status !== 'SCHEDULED') {
    return {
      allowed: false,
      mode: 'CLOSED',
      reasonEs: 'Sesión no disponible',
      reasonCa: 'Sessió no disponible',
      priceCents: 0,
    };
  }

  const existing = session.bookings.find(
    (b) =>
      b.studentId === student.id &&
      (b.status === 'CONFIRMED' || b.status === 'PENDING_VERIFICATION' || b.status === 'ATTENDED')
  );
  if (existing) {
    return {
      allowed: false,
      mode: 'ALREADY_BOOKED',
      reasonEs: existing.status === 'PENDING_VERIFICATION' ? 'Pendiente de verificar' : 'Plaza ya reservada',
      reasonCa: existing.status === 'PENDING_VERIFICATION' ? 'Pendent de verificar' : 'Plaça ja reservada',
      priceCents: 0,
    };
  }

  if (session.occupiedCount >= session.capacity) {
    return {
      allowed: false,
      mode: 'FULL',
      reasonEs: 'Aforo completo (14/14)',
      reasonCa: 'Aforament complet (14/14)',
      priceCents: 0,
    };
  }

  if (student.plan === 'NONE') {
    return {
      allowed: false,
      mode: 'CLOSED',
      reasonEs: 'Activa tu tarifa Shaleta para reservar clases M/J',
      reasonCa: 'Activa la teva tarifa Shaleta per reservar classes Dm/Dj',
      priceCents: 0,
    };
  }

  if (student.plan === 'PLAN_1_DAY' && student.isAlternate) {
    const totalUsed =
      (student.sessionsUsedByWeekday.TUE || 0) + (student.sessionsUsedByWeekday.THU || 0);
    if (totalUsed >= 4) {
      const priceLabel = Math.round(dropInCents / 100);
      return {
        allowed: true,
        mode: 'FIFTH_WEEK_DROP_IN',
        reasonEs: `Has completado tus 4 sesiones del mes. Puedes reservar esta sesión extra como clase suelta (${priceLabel} €).`,
        reasonCa: `Has completat les 4 sessions del mes. Pots reservar aquesta sessió extra com a classe solta (${priceLabel} €).`,
        priceCents: dropInCents,
      };
    }

    return {
      allowed: true,
      mode: 'QUOTA',
      reasonEs: 'Incluida en tu tarifa mensual',
      reasonCa: 'Inclosa a la teva tarifa mensual',
      priceCents: 0,
    };
  }

  if (student.plan === 'PLAN_1_DAY' || student.plan === 'PLAN_2_DAYS') {
    const isAssigned = student.assignedDays.includes(session.dayOfWeek);
    if (!isAssigned) {
      return {
        allowed: false,
        mode: 'NON_ASSIGNED_DROP_IN',
        reasonEs: 'Solo puedes reservar tu día asignado',
        reasonCa: 'Només pots reservar el teu dia assignat',
        priceCents: dropInCents,
      };
    }

    const usedOnDay = student.sessionsUsedByWeekday[session.dayOfWeek] || 0;
    if (usedOnDay >= 4) {
      const priceLabel = Math.round(dropInCents / 100);
      return {
        allowed: true,
        mode: 'FIFTH_WEEK_DROP_IN',
        reasonEs: `Has completado tus 4 sesiones del mes. Puedes reservar esta 5ª sesión como clase suelta (${priceLabel} €).`,
        reasonCa: `Has completat les 4 sessions del mes. Pots reservar aquesta 5a sessió com a classe solta (${priceLabel} €).`,
        priceCents: dropInCents,
      };
    }

    return {
      allowed: true,
      mode: 'QUOTA',
      reasonEs: 'Incluida en tu tarifa mensual',
      reasonCa: 'Inclosa a la teva tarifa mensual',
      priceCents: 0,
    };
  }

  // Drop-in plan
  return {
    allowed: true,
    mode: 'NON_ASSIGNED_DROP_IN',
    reasonEs: 'Reserva como clase suelta',
    reasonCa: 'Reserva com a classe solta',
    priceCents: dropInCents,
  };
}

export function isLastWeekOfMonth(date: Date = new Date()): boolean {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  return date.getDate() >= lastDay - 7;
}

export function daysUntilDate(dateStr: string, fromDate: Date = new Date()): number {
  const target = new Date(`${dateStr}T12:00:00`);
  const diffMs = target.getTime() - fromDate.getTime();
  return Math.ceil(diffMs / (1000 * 60 * 60 * 24));
}

export function buildWhatsAppUrl(phoneE164: string, message: string): string {
  const digits = (phoneE164 || '').replace(/[^\d]/g, '');
  if (!digits) return `https://wa.me/?text=${encodeURIComponent(message)}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

export function generatePaymentReference(prefix: string, name: string): string {
  const cleanName = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]/g, '')
    .toUpperCase()
    .slice(0, 6) || 'ALU';
  const suffix = Math.random().toString(36).substring(2, 5).toUpperCase();
  return `SHALETA-${prefix.toUpperCase()}-${cleanName}-${suffix}`;
}

/**
 * Filters regular classes so that:
 * - All upcoming / today sessions are shown chronologically.
 * - Completed / past sessions only show those from the current Sunday-to-Sunday week,
 *   capped at most to the last 3 completed sessions.
 */
export function filterVisibleRegularSessions(
  sessions: RegularSession[],
  now: Date = new Date()
): { upcoming: RegularSession[]; recentCompleted: RegularSession[]; all: RegularSession[] } {
  const pad = (n: number) => String(n).padStart(2, '0');
  const toKey = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const todayKey = toKey(now);
  // Sunday-to-Sunday window for the current week
  const startOfWeek = new Date(now.getFullYear(), now.getMonth(), now.getDate() - now.getDay());
  const endOfWeek = new Date(startOfWeek.getFullYear(), startOfWeek.getMonth(), startOfWeek.getDate() + 7);
  const weekStartKey = toKey(startOfWeek);
  const weekEndKey = toKey(endOfWeek);

  const sorted = [...sessions].sort((a, b) => a.dateKey.localeCompare(b.dateKey));
  const upcoming: RegularSession[] = [];
  const pastAll: RegularSession[] = [];

  for (const s of sorted) {
    if (s.status === 'CANCELLED_STUDIO') {
      const [h = 21, min = 0] = (s.endTime || '21:00').split(':').map(Number);
      const [y, mo, da] = s.dateKey.split('-').map(Number);
      const endDt = new Date(y, mo - 1, da, h, min, 0);
      if (endDt.getTime() <= now.getTime()) {
        // Automatically disappear once the cancelled session's date & time has passed
        continue;
      }
      upcoming.push(s);
      continue;
    }
    const isCompleted = s.status === 'COMPLETED' || s.dateKey < todayKey;
    if (isCompleted) {
      pastAll.push(s);
    } else {
      upcoming.push(s);
    }
  }

  const pastInWeek = pastAll.filter((s) => s.dateKey >= weekStartKey && s.dateKey <= weekEndKey);
  const recentCompleted = (pastInWeek.length > 0 ? pastInWeek : pastAll).slice(-3);

  return {
    upcoming,
    recentCompleted,
    all: [...upcoming, ...recentCompleted.reverse()],
  };
}
