import type { FinanceEntry } from '../types/domain';

/**
 * Generates and triggers download of an iCalendar (.ics) file
 * compatible with Apple Calendar (iOS/macOS) and Google Calendar (Android/Web).
 */
export function downloadIcsEvent(opts: {
  id: string;
  title: string;
  description: string;
  location: string;
  dateKey: string; // YYYY-MM-DD
  endDateKey?: string;
  startTime: string; // HH:mm
  endTime: string; // HH:mm
}): void {
  const fmt = (dateStr: string, timeStr: string) => {
    const d = dateStr.replace(/-/g, '');
    const t = timeStr.replace(/:/g, '').padEnd(4, '0') + '00';
    return `${d}T${t}`;
  };

  const escapeIcs = (str: string) =>
    (str || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/,/g, '\\,').replace(/;/g, '\\;');

  const dtStart = fmt(opts.dateKey, opts.startTime || '10:00');
  const dtEnd = fmt(opts.endDateKey || opts.dateKey, opts.endTime || '11:00');
  const dtStamp = new Date().toISOString().replace(/[-:]/g, '').split('.')[0] + 'Z';

  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Shaleta Laura Griera//Yoga App//ES',
    'CALSCALE:GREGORIAN',
    'BEGIN:VEVENT',
    `UID:${opts.id}@shaleta.app`,
    `DTSTAMP:${dtStamp}`,
    `DTSTART:${dtStart}`,
    `DTEND:${dtEnd}`,
    `SUMMARY:${escapeIcs(opts.title)}`,
    `DESCRIPTION:${escapeIcs(opts.description)}`,
    `LOCATION:${escapeIcs(opts.location)}`,
    'END:VEVENT',
    'END:VCALENDAR',
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shaleta-${opts.dateKey}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Shares an event via native mobile Web Share API, falling back to clipboard copy.
 */
export async function shareEventNative(opts: {
  title: string;
  text: string;
  url?: string;
}): Promise<'shared' | 'copied' | 'cancelled'> {
  const shareUrl = opts.url || (typeof window !== 'undefined' ? window.location.href : '');
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({ title: opts.title, text: opts.text, url: shareUrl });
      return 'shared';
    } catch {
      return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(`${opts.title}\n${opts.text}\n${shareUrl}`);
    return 'copied';
  } catch {
    return 'cancelled';
  }
}

/**
 * Exports filtered finance entries as a semicolon-separated UTF-8 BOM CSV
 * ready for Excel / Spanish gestoría accounting.
 */
export function downloadFinanceCsv(entries: FinanceEntry[], filenameLabel: string): void {
  const header = ['Mes', 'Año', 'Tipo', 'Módulo', 'Concepto', 'Estado', 'Importe (EUR)'];
  const esc = (v: string) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const rows = entries.map((e) => {
    const signedEur = ((e.type === 'INCOME' ? e.amountCents : -e.amountCents) / 100)
      .toFixed(2)
      .replace('.', ',');
    return [
      e.accountingMonth,
      String(e.accountingYear),
      e.type === 'INCOME' ? 'Ingreso' : 'Gasto',
      e.module,
      e.description,
      e.paymentStatus === 'PAID' ? 'Pagado' : 'Pendiente',
      signedEur,
    ]
      .map(esc)
      .join(';');
  });

  const csvContent = '\uFEFF' + [header.map(esc).join(';'), ...rows].join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `shaleta-finanzas-${filenameLabel}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
