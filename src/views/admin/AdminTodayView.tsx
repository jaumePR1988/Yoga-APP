import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  Check,
  CloudRain,
  MessageCircle,
  Send,
  UserPlus,
  X,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  aggregateFinanceEntries,
  calculateShaletaMonthlyMetrics,
  formatEur,
} from '../../domain/financeMath';
import { formatHumanDate } from '../../domain/dateUtils';
import { buildWhatsAppUrl, daysUntilDate } from '../../domain/quotaRules';
import type { PaymentMethod } from '../../types/domain';
import { BottomSheet } from '../../components/shell/BottomSheet';

interface AdminTodayViewProps {
  onNavigateTab: (tab: 'today' | 'shaleta' | 'events' | 'finances' | 'studio') => void;
}

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  BIZUM_P2P: 'Bizum',
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia',
};

const PAYMENT_METHOD_BADGE: Record<PaymentMethod, string> = {
  BIZUM_P2P: 'bg-terracotta-soft text-terracotta-dark border-terracotta/30',
  CASH: 'bg-eucalyptus-soft text-eucalyptus-deep border-eucalyptus/30',
  BANK_TRANSFER: 'bg-travertine text-ink-earth border-sand',
};

export const AdminTodayView: React.FC<AdminTodayViewProps> = ({ onNavigateTab }) => {
  const {
    state,
    verifyPaymentSubmission,
    approveOrOverridePlanChange,
    cancelSundayEventAdmin,
    updateStudentAdmin,
    markStudentPaidAdmin,
    triggerMondayAutoReminders,
    convertInquiryToStudent,
    setRole,
  } = useAppState();

  const [quorumCancelId, setQuorumCancelId] = useState<string | null>(null);
  const [selectedMethods, setSelectedMethods] = useState<Record<string, PaymentMethod>>({});
  const currentMonth = new Date().toISOString().slice(0, 7);

  const metrics = useMemo(
    () =>
      calculateShaletaMonthlyMetrics({
        sessions: state.sessions,
        students: state.students,
        financeEntries: state.financeEntries,
        closures: state.settings.closures,
        month: currentMonth,
        hourlyRoomCostCents: state.settings.hourlyRoomCostCents,
        minHourlyProfitCents: state.settings.minHourlyProfitCents,
      }),
    [
      state.sessions,
      state.students,
      state.financeEntries,
      state.settings.closures,
      state.settings.hourlyRoomCostCents,
      state.settings.minHourlyProfitCents,
      currentMonth,
    ]
  );

  const pendingPayments = state.paymentSubmissions.filter(
    (p) => p.status === 'PENDING_VERIFICATION'
  );
  const unpaidStudents = state.students.filter(
    (s) =>
      (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS') &&
      s.monthlyPaymentStatus !== 'PAID'
  );
  const pendingPlanChanges = state.students.filter((s) => Boolean(s.pendingChange));
  const sundayAlerts = state.events.filter(
    (e) =>
      (e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS') &&
      e.status !== 'CANCELLED' &&
      ((e.confirmedCount < e.minParticipants && daysUntilDate(e.startDate) <= 3) ||
        e.rainAlertTriggered)
  );
  const nextSession = state.sessions.find((s) => s.status === 'SCHEDULED') ?? state.sessions[0];
  const monthlyPL = aggregateFinanceEntries(state.financeEntries, {
    period: 'MONTHLY',
    month: currentMonth,
    statusFilter: 'PAID',
  });

  const autoReminderSentThisMonth = state.settings.lastAutoReminderMonth === currentMonth;

  const getMethodForStudent = (studentId: string): PaymentMethod =>
    selectedMethods[studentId] ?? 'CASH';

  return (
    <div className="space-y-4">
      {/* BIG Prominent Hourly Profitability Alert (< 40 €/h net) */}
      {metrics.belowMinHourlyThreshold && (
        <section
          role="alert"
          className="p-4 rounded-3xl bg-clay text-linen-ivory shadow-card border border-clay/90 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <div className="w-9 h-9 rounded-2xl bg-linen-ivory/15 flex items-center justify-center shrink-0">
              <AlertTriangle className="w-5 h-5 text-linen-ivory" />
            </div>
            <div className="min-w-0">
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-linen-ivory/85">
                Alerta de rentabilidad · {currentMonth}
              </p>
              <h2 className="font-serif text-[22px] leading-tight text-linen-ivory">
                Por debajo de {formatEur(state.settings.minHourlyProfitCents)}/h neto
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="p-2.5 rounded-2xl bg-linen-ivory/12">
              <p className="text-[10px] uppercase tracking-wider text-linen-ivory/75">
                €/h neto real
              </p>
              <p className="font-serif text-[26px] leading-none tabular-nums mt-1">
                {formatEur(metrics.hourlyNetProfitCents, true)}/h
              </p>
              <p className="text-[10px] text-linen-ivory/80 mt-0.5 tabular-nums">
                Mín. objetivo: {formatEur(state.settings.minHourlyProfitCents)}/h
              </p>
            </div>
            <div className="p-2.5 rounded-2xl bg-linen-ivory/12">
              <p className="text-[10px] uppercase tracking-wider text-linen-ivory/75">
                Falta este mes
              </p>
              <p className="font-serif text-[26px] leading-none tabular-nums mt-1">
                +{formatEur(metrics.shortfallCents, true)}
              </p>
              <p className="text-[10px] text-linen-ivory/80 mt-0.5">
                para llegar a {formatEur(state.settings.minHourlyProfitCents)}/h
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
            <div className="p-2 rounded-xl bg-linen-ivory/10">
              <p className="text-linen-ivory/75">Horas activas</p>
              <p className="font-bold text-[12px] tabular-nums">
                {metrics.totalHours} h ({metrics.activeSessionsCount})
              </p>
            </div>
            <div className="p-2 rounded-xl bg-linen-ivory/10">
              <p className="text-linen-ivory/75">
                Sala ({formatEur(state.settings.hourlyRoomCostCents)}/h)
              </p>
              <p className="font-bold text-[12px] tabular-nums">
                {formatEur(metrics.dynamicRoomCostCents)}
              </p>
            </div>
            <div className="p-2 rounded-xl bg-linen-ivory/10">
              <p className="text-linen-ivory/75">Alumnado Shaleta</p>
              <p className="font-bold text-[12px] tabular-nums">
                {metrics.activeShaletaStudentsCount}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigateTab('finances')}
            className="w-full py-2.5 rounded-full bg-linen-ivory text-clay text-[12px] font-bold active:scale-[0.98]"
          >
            Revisar balance y calendario en Finanzas
          </button>
        </section>
      )}

      {/* KPI strip */}
      <div className="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          onClick={() => onNavigateTab('finances')}
          className="text-left p-3.5 rounded-2xl bg-linen-logo border border-sand shadow-card active:scale-[0.98]"
        >
          <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
            Balance mes
          </p>
          <p className="font-serif text-[26px] leading-tight text-ink-obsidian tabular-nums mt-0.5">
            {formatEur(monthlyPL.netCents)}
          </p>
          <p className="text-[10px] text-eucalyptus-deep font-medium tabular-nums">
            Cobrado {formatEur(monthlyPL.incomeCents)}
          </p>
        </button>
        <button
          type="button"
          onClick={() => onNavigateTab('shaleta')}
          className="text-left p-3.5 rounded-2xl bg-linen-ivory border border-sand shadow-card active:scale-[0.98]"
        >
          <p className="text-[10px] uppercase tracking-wider text-ink-stone font-semibold">
            Próxima clase
          </p>
          <p className="font-serif text-[26px] leading-tight text-ink-obsidian tabular-nums mt-0.5">
            {nextSession ? `${nextSession.occupiedCount}/${nextSession.capacity}` : '—'}
          </p>
          <p className="text-[10px] text-ochre-deep font-medium">
            {nextSession?.bookings.filter((b) => b.hasInjuryAlert).length ?? 0} alertas lesión
          </p>
        </button>
      </div>

      {/* Pending Bizum / Cash / Transfer verification queue */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-[22px] text-ink-obsidian">
            Por verificar (Bizum / Efectivo / Transf.)
          </h2>
          <span className="px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[11px] font-bold tabular-nums">
            {pendingPayments.length}
          </span>
        </div>
        {pendingPayments.length === 0 ? (
          <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
            Todo verificado al día.
          </p>
        ) : (
          pendingPayments.map((sub) => {
            const matchedStudent = sub.userId
              ? state.students.find((st) => st.id === sub.userId)
              : undefined;
            const isShaletaMonthly = sub.targetType === 'SHALETA_MONTHLY';
            const isShaletaUpgrade =
              isShaletaMonthly && matchedStudent?.plan === 'NONE';
            return (
              <div
                key={sub.referenceCode}
                className={`p-3.5 rounded-2xl shadow-card space-y-2.5 border ${
                  isShaletaMonthly
                    ? 'bg-eucalyptus-soft/45 border-eucalyptus/45'
                    : 'bg-linen-ivory border-ochre/35'
                }`}
              >
                <div className="flex items-center flex-wrap gap-1.5">
                  <span
                    className={`px-2 py-0.5 rounded-full border text-[10px] font-bold ${PAYMENT_METHOD_BADGE[sub.method]}`}
                  >
                    {PAYMENT_METHOD_LABEL[sub.method]}
                  </span>
                  {isShaletaUpgrade ? (
                    <span className="px-2 py-0.5 rounded-full bg-eucalyptus text-linen-ivory text-[10px] font-bold">
                      Alta / Paso a Miembro Shaleta
                    </span>
                  ) : isShaletaMonthly ? (
                    <span className="px-2 py-0.5 rounded-full bg-ochre text-linen-ivory text-[10px] font-bold">
                      Cuota mensual Shaleta · Efectivo
                    </span>
                  ) : null}
                </div>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                      {sub.studentName}
                    </p>
                    <p className="text-[11px] text-ink-earth">{sub.targetLabel}</p>
                    <p className="text-[10px] font-mono text-terracotta-dark mt-0.5">
                      {sub.referenceCode}
                    </p>
                  </div>
                  <span className="text-[15px] font-bold tabular-nums text-ink-obsidian shrink-0">
                    {formatEur(sub.amountCents)}
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => verifyPaymentSubmission(sub.referenceCode, true)}
                    className="flex-1 py-2 rounded-full bg-eucalyptus text-linen-ivory text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Confirmar cobro</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => verifyPaymentSubmission(sub.referenceCode, false)}
                    className="px-3.5 py-2 rounded-full bg-clay-soft text-clay text-[12px] font-semibold inline-flex items-center justify-center gap-1"
                  >
                    <X className="w-3.5 h-3.5" />
                    <span>Rechazar</span>
                  </button>
                </div>
              </div>
            );
          })
        )}
      </section>

      {/* Sunday quorum <7 / rain alerts */}
      {sundayAlerts.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-serif text-[21px] text-ink-obsidian">Alertas Domingos</h2>
          {sundayAlerts.map((evt) => (
            <div
              key={evt.id}
              className="p-3.5 rounded-2xl bg-clay-soft/75 border border-clay/30 space-y-2"
            >
              <div className="flex items-start gap-2">
                {evt.rainAlertTriggered ? (
                  <CloudRain className="w-4 h-4 text-clay shrink-0 mt-0.5" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-clay shrink-0 mt-0.5" />
                )}
                <div>
                  <p className="text-[12px] font-semibold text-ink-obsidian">{evt.title}</p>
                  <p className="text-[11px] text-ink-earth tabular-nums">
                    {evt.confirmedCount}/{evt.minParticipants} plazas confirmadas ·{' '}
                    {formatHumanDate(evt.startDate)}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setQuorumCancelId(evt.id)}
                className="w-full py-2 rounded-full bg-clay text-linen-ivory text-[11px] font-semibold"
              >
                Gestionar cancelación (Reembolso o Bono)
              </button>
            </div>
          ))}
        </section>
      )}

      {/* Lunes última semana automatic Push + 1-tap Paid & WhatsApp queue */}
      <section className="space-y-2.5">
        <div className="p-3.5 rounded-2xl bg-ochre-soft/65 border border-ochre/35 space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[10px] uppercase tracking-wider font-bold text-ochre-deep inline-flex items-center gap-1">
                <Bell className="w-3.5 h-3.5" />
                <span>Lunes última semana</span>
              </p>
              <h2 className="font-serif text-[21px] leading-tight text-ink-obsidian mt-0.5">
                Recordatorios de pago ({unpaidStudents.length})
              </h2>
            </div>
            <span
              className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                autoReminderSentThisMonth
                  ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                  : 'bg-linen-ivory text-ochre-deep border border-ochre/35'
              }`}
            >
              {autoReminderSentThisMonth ? `Enviado · ${currentMonth}` : 'Auto pendiente'}
            </span>
          </div>
          <p className="text-[11px] text-ink-earth">
            Estado Push automático:{' '}
            <strong className="tabular-nums">
              {state.settings.lastAutoReminderMonth
                ? `último envío ${state.settings.lastAutoReminderMonth}`
                : 'sin envíos registrados todavía'}
            </strong>
          </p>
          <button
            type="button"
            onClick={() => triggerMondayAutoReminders()}
            className="w-full py-2.5 rounded-full bg-ochre text-linen-ivory text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Lanzar recordatorio automático (Push + Avisos)</span>
          </button>
        </div>

        <div className="space-y-2">
          {unpaidStudents.length === 0 ? (
            <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
              Todas las cuotas mensuales Shaleta están al día.
            </p>
          ) : (
            unpaidStudents.map((st) => {
              const chosenMethod = getMethodForStudent(st.id);
              return (
                <div
                  key={st.id}
                  className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                        {st.fullName}
                      </p>
                      <p className="text-[11px] text-ochre-deep tabular-nums">
                        {formatEur(st.monthlyPriceCents)} ·{' '}
                        {st.monthlyPaymentStatus === 'OVERDUE'
                          ? 'Vencido'
                          : st.monthlyPaymentStatus === 'REMINDER_SENT'
                            ? 'Aviso enviado'
                            : 'Pendiente mes sig.'}
                      </p>
                    </div>
                    <a
                      href={buildWhatsAppUrl(
                        st.phoneE164,
                        `Hola ${st.fullName.split(' ')[0]}! Recordatorio de la última semana del mes: ponte en contacto con Laura para hacer el pago de la mensualidad de Shaleta (${formatEur(st.monthlyPriceCents)}) en efectivo y marca en la app que ya has pagado. ¡Gracias!`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() =>
                        updateStudentAdmin(st.id, { monthlyPaymentStatus: 'REMINDER_SENT' })
                      }
                      className="px-2.5 py-1.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center gap-1 shrink-0"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp</span>
                    </a>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <div className="flex-1 grid grid-cols-3 p-0.5 rounded-full bg-travertine border border-sand">
                      {(['CASH', 'BANK_TRANSFER', 'BIZUM_P2P'] as PaymentMethod[]).map((m) => (
                        <button
                          key={m}
                          type="button"
                          onClick={() =>
                            setSelectedMethods((prev) => ({ ...prev, [st.id]: m }))
                          }
                          className={`py-1 rounded-full text-[10px] font-semibold transition-all ${
                            chosenMethod === m
                              ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                              : 'text-ink-stone'
                          }`}
                        >
                          {m === 'BANK_TRANSFER' ? 'Transf.' : PAYMENT_METHOD_LABEL[m]}
                        </button>
                      ))}
                    </div>
                    <button
                      type="button"
                      onClick={() => markStudentPaidAdmin(st.id, chosenMethod)}
                      className="px-3 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold active:scale-95 shrink-0"
                    >
                      Pagado ✓
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </section>

      {/* New waitlist / visitor inquiries with 1-tap Convert to Student */}
      {state.inquiries.some((i) => i.status === 'NEW') && (
        <section className="space-y-2">
          <h2 className="font-serif text-[21px] text-ink-obsidian">
            Solicitudes nuevas ({state.inquiries.filter((i) => i.status === 'NEW').length})
          </h2>
          {state.inquiries
            .filter((i) => i.status === 'NEW')
            .slice(0, 4)
            .map((inq) => (
              <div
                key={inq.id}
                className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                      {inq.requesterName}
                    </p>
                    <p className="text-[11px] text-ink-earth line-clamp-2">{inq.message}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded-full bg-terracotta-soft text-terracotta-dark text-[10px] font-semibold shrink-0">
                    Nueva
                  </span>
                </div>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => convertInquiryToStudent(inq.id)}
                    className="flex-1 py-2 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold inline-flex items-center justify-center gap-1 active:scale-95"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Dar de alta en Shaleta</span>
                  </button>
                  {inq.phoneE164 && (
                    <a
                      href={buildWhatsAppUrl(
                        inq.phoneE164,
                        `Hola ${inq.requesterName.split(' ')[0]}! Gracias por tu interés en Shaleta.`
                      )}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-2 rounded-full bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5 text-eucalyptus-deep" />
                      <span>WA</span>
                    </a>
                  )}
                </div>
              </div>
            ))}
        </section>
      )}

      {/* Pending 1-month plan changes */}
      {pendingPlanChanges.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-serif text-[21px] text-ink-obsidian">
            Cambios / Bajas (1 mes aviso)
          </h2>
          {pendingPlanChanges.map((st) => (
            <div
              key={st.id}
              className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2"
            >
              <div>
                <p className="text-[13px] font-semibold text-ink-obsidian">{st.fullName}</p>
                <p className="text-[11px] text-ink-earth">
                  {st.pendingChange?.type === 'DOWNGRADE_2_TO_1'
                    ? `Cambio 2→1 día (mantiene ${st.pendingChange.targetDays.join('/')})`
                    : st.pendingChange?.type === 'UPGRADE_1_TO_2'
                      ? 'Subida 1→2 días (Martes y Jueves)'
                      : 'Baja mensual'}{' '}
                  · Efectivo:{' '}
                  <strong className="tabular-nums">{st.pendingChange?.effectiveMonth}</strong>
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => approveOrOverridePlanChange(st.id)}
                  className="flex-1 py-2 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold"
                >
                  Aplicar ahora
                </button>
                <button
                  type="button"
                  onClick={() => approveOrOverridePlanChange(st.id, undefined, true)}
                  className="px-3 py-2 rounded-full border border-sand text-[11px] text-ink-stone"
                >
                  Descartar
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      <button
        type="button"
        onClick={() => setRole('VISITOR')}
        className="w-full py-2.5 rounded-full border border-sand bg-linen-ivory text-[12px] text-ink-earth font-medium"
      >
        Ver vista pública (Visitante)
      </button>

      {/* Sunday Cancel Resolution Sheet */}
      <BottomSheet
        open={Boolean(quorumCancelId)}
        onClose={() => setQuorumCancelId(null)}
        title="Resolución cancelación domingo"
        subtitle="Elige cómo compensar a quienes ya habían pagado"
      >
        <div className="space-y-3">
          <button
            type="button"
            onClick={() => {
              if (quorumCancelId) cancelSundayEventAdmin(quorumCancelId, 'REFUND');
              setQuorumCancelId(null);
            }}
            className="w-full py-3.5 rounded-full bg-clay text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y registrar reembolso
          </button>
          <button
            type="button"
            onClick={() => {
              if (quorumCancelId) cancelSundayEventAdmin(quorumCancelId, 'VOUCHER');
              setQuorumCancelId(null);
            }}
            className="w-full py-3.5 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y emitir bono para próximo domingo
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
