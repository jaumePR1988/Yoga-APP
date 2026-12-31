import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  MapPin,
  Sparkles,
  Sun,
  Trees,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { useI18n } from '../../i18n/I18nContext';
import { formatEur } from '../../domain/financeMath';
import {
  formatHumanDate,
  formatMonthYearLabel,
  getUpcomingPollMonthKey,
} from '../../domain/dateUtils';
import type { StudioEvent } from '../../types/domain';
import type { CheckoutPayload } from '../shell/HybridCheckoutSheet';

interface SundayMonthlyPollCardProps {
  onCheckout: (payload: CheckoutPayload) => void;
  onSelectEvent?: (evt: StudioEvent) => void;
  filterKind?: 'ALL' | 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS';
}

export const SundayMonthlyPollCard: React.FC<SundayMonthlyPollCardProps> = ({
  onCheckout,
  onSelectEvent,
  filterKind = 'ALL',
}) => {
  const { state, role, activeStudent, toggleSundayInterest, toast } = useAppState();
  const { lang } = useI18n();

  const sundayEvents = useMemo(() => {
    return state.events
      .filter((e) => {
        if (e.kind !== 'SUNDAY_INDOOR' && e.kind !== 'SUNDAY_GALLECS') return false;
        if (e.status === 'CANCELLED') return false;
        if (filterKind !== 'ALL' && e.kind !== filterKind) return false;
        return true;
      })
      .sort((a, b) => a.startDate.localeCompare(b.startDate));
  }, [state.events, filterKind]);

  const months = useMemo(() => {
    const keys = new Set<string>();
    for (const evt of sundayEvents) {
      keys.add(evt.startDate.slice(0, 7));
    }
    return Array.from(keys).sort();
  }, [sundayEvents]);

  const defaultMonth = useMemo(() => {
    const upcoming = getUpcomingPollMonthKey();
    if (months.includes(upcoming)) return upcoming;
    return months[0] ?? upcoming;
  }, [months]);

  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth);
  const activeMonth = months.includes(selectedMonth) ? selectedMonth : defaultMonth;
  const activeMonthIdx = months.indexOf(activeMonth);

  const monthEvents = useMemo(
    () => sundayEvents.filter((e) => e.startDate.startsWith(activeMonth)),
    [sundayEvents, activeMonth]
  );

  // Saved guest identity for Visitor role so voting multiple Sundays is 1-tap after first entry
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [savedGuest, setSavedGuest] = useState<{
    fullName: string;
    phoneE164: string;
    email?: string;
  } | null>(null);
  const [pendingVoteEventId, setPendingVoteEventId] = useState<string | null>(null);

  if (sundayEvents.length === 0) {
    return null;
  }

  const handleVote = (evt: StudioEvent) => {
    if (role === 'VISITOR') {
      if (savedGuest) {
        toggleSundayInterest(evt.id, savedGuest);
        return;
      }
      setPendingVoteEventId(evt.id);
      return;
    }
    toggleSundayInterest(evt.id);
  };

  const handleGuestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = guestName.trim();
    const cleanPhone = guestPhone.trim();
    if (!cleanName || cleanPhone.replace(/\D/g, '').length < 7) {
      toast('Introduce tu nombre y WhatsApp para registrar tu voto.', 'warning');
      return;
    }
    const guest = {
      fullName: cleanName,
      phoneE164: cleanPhone,
      email: guestEmail.trim() || undefined,
    };
    setSavedGuest(guest);
    if (pendingVoteEventId) {
      toggleSundayInterest(pendingVoteEventId, guest);
    }
    setPendingVoteEventId(null);
  };

  const openCheckoutForSunday = (evt: StudioEvent) => {
    onCheckout({
      title: evt.title,
      targetType: evt.kind === 'SUNDAY_GALLECS' ? 'SUNDAY_GALLECS' : 'SUNDAY_INDOOR',
      targetId: evt.id,
      amountCents: evt.priceCents,
      totalAgreedCents: evt.priceCents,
      requireNoCancelConsent: true,
      defaultStudentName: role === 'VISITOR' ? savedGuest?.fullName || guestName.trim() || undefined : activeStudent.fullName,
      defaultStudentPhone:
        role === 'VISITOR'
          ? savedGuest?.phoneE164 || guestPhone.trim() || undefined
          : activeStudent.phoneE164,
      defaultStudentEmail:
        role === 'VISITOR'
          ? savedGuest?.email || guestEmail.trim() || undefined
          : activeStudent.email,
    });
  };

  const monthLabel = formatMonthYearLabel(activeMonth, lang);
  const myVotesCount = monthEvents.filter((evt) =>
    evt.participants.some((p) => {
      if (p.rosterStatus === 'CANCELLED' || p.rosterStatus === 'TRANSFERRED_OUT') return false;
      if (role === 'VISITOR') {
        return Boolean(savedGuest?.phoneE164 && p.phoneE164 === savedGuest.phoneE164);
      }
      return p.userId === activeStudent.id;
    })
  ).length;

  return (
    <section
      aria-label={`Encuesta de Domingos · ${monthLabel}`}
      className="rounded-3xl bg-linen-ivory border border-terracotta/30 shadow-card overflow-hidden"
    >
      {/* Header */}
      <div className="p-4 pb-3 bg-gradient-to-br from-terracotta-soft/75 via-linen-ivory to-ochre-soft/55 border-b border-sand/70 space-y-2">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-linen-ivory/90 border border-terracotta/30 text-terracotta-dark text-[10px] font-semibold uppercase tracking-wider">
              <Sparkles className="w-3 h-3 shrink-0" />
              <span>Encuesta mensual · Domingos</span>
            </span>
            <h2 className="font-serif text-[23px] leading-tight text-ink-obsidian mt-1.5">
              Encuesta de Domingos · {monthLabel}
            </h2>
          </div>

          {months.length > 1 && (
            <div className="flex items-center gap-1 shrink-0 pt-0.5">
              <button
                type="button"
                aria-label="Mes anterior"
                disabled={activeMonthIdx <= 0}
                onClick={() => setSelectedMonth(months[activeMonthIdx - 1])}
                className="w-7 h-7 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth disabled:opacity-35"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label="Mes siguiente"
                disabled={activeMonthIdx >= months.length - 1}
                onClick={() => setSelectedMonth(months[activeMonthIdx + 1])}
                className="w-7 h-7 rounded-full bg-linen-ivory border border-sand flex items-center justify-center text-ink-earth disabled:opacity-35"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>
          )}
        </div>

        <p className="text-[11.5px] text-ink-earth leading-snug">
          Marca los domingos que te van bien (como antes en WhatsApp). Mínimo 7 personas: si no se
          llega, no se hace y devolvemos el pago. Al llegar a 7, el pago es obligatorio.
        </p>

        <div className="flex flex-wrap items-center gap-2 text-[10.5px] text-ink-stone">
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-eucalyptus" />
            Plazas pagadas / verif.
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="w-2 h-2 rounded-full bg-ochre/80" />
            En encuesta
          </span>
          {myVotesCount > 0 && (
            <span className="ml-auto font-semibold text-eucalyptus-deep tabular-nums">
              {myVotesCount} {myVotesCount === 1 ? 'domingo marcado' : 'domingos marcados'}
            </span>
          )}
        </div>
      </div>

      {/* Inline quick-identity form for Visitor role */}
      {role === 'VISITOR' && pendingVoteEventId && (
        <form
          onSubmit={handleGuestSubmit}
          className="m-3 p-3.5 rounded-2xl bg-ochre-soft/75 border border-ochre/35 space-y-2.5"
        >
          <p className="text-[11.5px] font-semibold text-ochre-deep">
            Déjanos tu nombre y WhatsApp una sola vez para votar en la encuesta del mes:
          </p>
          <input
            type="text"
            required
            value={guestName}
            onChange={(e) => setGuestName(e.target.value)}
            placeholder="Nombre y apellidos"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px] text-ink-obsidian focus:outline-none focus:border-terracotta"
          />
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <input
              type="tel"
              required
              value={guestPhone}
              onChange={(e) => setGuestPhone(e.target.value)}
              placeholder="WhatsApp (+34...)"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px] text-ink-obsidian focus:outline-none focus:border-terracotta"
            />
            <input
              type="email"
              value={guestEmail}
              onChange={(e) => setGuestEmail(e.target.value)}
              placeholder="Correo (opcional)"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px] text-ink-obsidian focus:outline-none focus:border-terracotta"
            />
          </div>
          <div className="flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
            >
              Guardar y votar
            </button>
            <button
              type="button"
              onClick={() => setPendingVoteEventId(null)}
              className="px-4 py-2 rounded-full bg-linen-ivory border border-sand text-[12px] font-medium text-ink-earth"
            >
              Cancelar
            </button>
          </div>
        </form>
      )}

      {/* Sunday Rows */}
      <div className="divide-y divide-sand/60">
        {monthEvents.map((evt) => {
          const isIndoor = evt.kind === 'SUNDAY_INDOOR';
          const me = evt.participants.find((p) => {
            if (p.rosterStatus === 'CANCELLED' || p.rosterStatus === 'TRANSFERRED_OUT') return false;
            if (role === 'VISITOR') {
              return Boolean(savedGuest?.phoneE164 && p.phoneE164 === savedGuest.phoneE164);
            }
            return p.userId === activeStudent.id;
          });
          const paidCount = evt.participants.filter(
            (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'PENDING_VERIFICATION'
          ).length;
          const interestedCount = evt.participants.filter(
            (p) => p.rosterStatus === 'INTERESTED'
          ).length;
          const pollTotal = paidCount + interestedCount;
          const minQ = evt.minParticipants || 7;
          const missing = Math.max(0, minQ - pollTotal);
          const quorumReached = pollTotal >= minQ || evt.status === 'QUORUM_MET';
          const quorumPct = Math.min(100, Math.round((pollTotal / minQ) * 100));
          const paidPct = Math.min(100, Math.round((paidCount / minQ) * 100));
          const isFull = evt.maxParticipants !== null && evt.occupiedCount >= evt.maxParticipants;

          return (
            <div key={evt.id} className="p-3.5 space-y-2.5">
              {/* Row Top: Date, venue pill, price */}
              <div className="flex items-start justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onSelectEvent?.(evt)}
                  className="text-left min-w-0 flex-1 active:opacity-80"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[12.5px] font-bold text-ink-obsidian tabular-nums">
                      {formatHumanDate(evt.startDate, lang)}
                    </span>
                    <span className="inline-flex items-center gap-0.5 text-[11px] text-ink-stone tabular-nums">
                      <Clock className="w-3 h-3" />
                      {evt.startTime}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[9.5px] font-bold ${
                        isIndoor
                          ? 'bg-terracotta-soft text-terracotta-dark'
                          : 'bg-eucalyptus-soft text-eucalyptus-deep'
                      }`}
                    >
                      {isIndoor ? <Sun className="w-2.5 h-2.5" /> : <Trees className="w-2.5 h-2.5" />}
                      {isIndoor ? 'Sala' : 'Gallecs'}
                    </span>
                  </div>
                  <p className="text-[13px] font-semibold text-ink-obsidian mt-0.5 leading-snug truncate">
                    {evt.title}
                  </p>
                  <p className="text-[10.5px] text-ink-stone flex items-center gap-1 truncate mt-0.5">
                    <MapPin className="w-3 h-3 text-terracotta shrink-0" />
                    <span className="truncate">{evt.location.publicArea}</span>
                  </p>
                </button>

                <div className="text-right shrink-0 space-y-1">
                  <span className="block text-[12px] font-bold tabular-nums text-ink-obsidian">
                    {formatEur(evt.priceCents)}
                  </span>
                  <span
                    className={`inline-block px-2 py-0.5 rounded-full text-[9.5px] font-bold whitespace-nowrap ${
                      quorumReached
                        ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                        : missing === 1
                          ? 'bg-terracotta-soft text-terracotta-dark'
                          : 'bg-ochre-soft text-ochre-deep'
                    }`}
                  >
                    {quorumReached
                      ? '¡Mín. 7 alcanzado!'
                      : missing === 1
                        ? '¡Falta 1!'
                        : `Faltan ${missing}`}
                  </span>
                </div>
              </div>

              {/* Dual-tone Quorum Bar */}
              <div className="space-y-1">
                <div className="flex items-center justify-between text-[10.5px] text-ink-stone tabular-nums">
                  <span>
                    <strong className="text-eucalyptus-deep">{paidCount}</strong> plazas pagadas ·{' '}
                    <strong className="text-ochre-deep">{interestedCount}</strong> en encuesta / mín.{' '}
                    {minQ}
                  </span>
                  <span className="font-semibold text-ink-earth">
                    {pollTotal}/{minQ}
                    {evt.maxParticipants ? ` · máx. ${evt.maxParticipants}` : ''}
                  </span>
                </div>
                <div className="relative h-2 rounded-full bg-travertine overflow-hidden">
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-ochre/70 transition-all"
                    style={{ width: `${quorumPct}%` }}
                  />
                  <div
                    className="absolute inset-y-0 left-0 rounded-full bg-eucalyptus transition-all"
                    style={{ width: `${paidPct}%` }}
                  />
                </div>
              </div>

              {/* Row Actions */}
              {me && me.rosterStatus !== 'INTERESTED' ? (
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-eucalyptus-soft text-eucalyptus-deep text-[11px] font-semibold">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>
                      {me.rosterStatus === 'PENDING_VERIFICATION'
                        ? 'Pago en verificación'
                        : me.rosterStatus === 'ABSENCE_NO_REFUND'
                          ? 'Ausencia comunicada'
                          : 'Plaza confirmada'}
                    </span>
                  </span>
                  {onSelectEvent && (
                    <button
                      type="button"
                      onClick={() => onSelectEvent(evt)}
                      className="text-[11px] font-semibold text-terracotta-dark underline"
                    >
                      Ver detalle
                    </button>
                  )}
                </div>
              ) : me?.rosterStatus === 'INTERESTED' && quorumReached ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => openCheckoutForSunday(evt)}
                    className="flex-1 py-2 px-3 rounded-full bg-terracotta text-linen-ivory text-[11.5px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
                  >
                    {isFull
                      ? 'Plazas completas'
                      : `¡Somos ≥${minQ}! Pagar ahora (${formatEur(evt.priceCents)})`}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleVote(evt)}
                    className="px-3 py-2 rounded-full border border-sand bg-travertine text-[11px] font-medium text-ink-stone shrink-0 active:scale-95"
                  >
                    Quitar voto
                  </button>
                </div>
              ) : me?.rosterStatus === 'INTERESTED' ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleVote(evt)}
                    className="flex-1 py-2 px-3 rounded-full bg-eucalyptus-soft border border-eucalyptus/40 text-eucalyptus-deep text-[11.5px] font-semibold active:scale-[0.98]"
                  >
                    ✓ Me va bien
                  </button>
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => openCheckoutForSunday(evt)}
                    className="px-3.5 py-2 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold shrink-0 disabled:opacity-45 active:scale-[0.98]"
                  >
                    Pagar ya ({formatEur(evt.priceCents)})
                  </button>
                </div>
              ) : !quorumReached ? (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => handleVote(evt)}
                    className="flex-1 py-2 px-3 rounded-full bg-ochre-soft border border-ochre/45 text-ochre-deep text-[11.5px] font-semibold active:scale-[0.98]"
                  >
                    Me va bien (encuesta)
                  </button>
                  <button
                    type="button"
                    disabled={isFull}
                    onClick={() => openCheckoutForSunday(evt)}
                    className="px-3.5 py-2 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold shrink-0 disabled:opacity-45 active:scale-[0.98]"
                  >
                    Pagar ya ({formatEur(evt.priceCents)})
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={isFull}
                  onClick={() => openCheckoutForSunday(evt)}
                  className="w-full py-2.5 px-3 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold disabled:opacity-45 active:scale-[0.98]"
                >
                  {isFull
                    ? 'Plazas completas'
                    : `Reservar y pagar (${formatEur(evt.priceCents)})`}
                </button>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
};
