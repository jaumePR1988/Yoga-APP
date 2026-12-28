import React, { useState } from 'react';
import {
  AlertTriangle,
  Check,
  CloudRain,
  MessageCircle,
  X,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { aggregateFinanceEntries, formatEur } from '../../domain/financeMath';
import { buildWhatsAppUrl, daysUntilDate } from '../../domain/quotaRules';
import { BottomSheet } from '../../components/shell/BottomSheet';

interface AdminTodayViewProps {
  onNavigateTab: (tab: 'today' | 'shaleta' | 'events' | 'finances' | 'studio') => void;
}

export const AdminTodayView: React.FC<AdminTodayViewProps> = ({ onNavigateTab }) => {
  const {
    state,
    verifyPaymentSubmission,
    approveOrOverridePlanChange,
    cancelSundayEventAdmin,
    updateStudentAdmin,
    setRole,
  } = useAppState();

  const [quorumCancelId, setQuorumCancelId] = useState<string | null>(null);
  const currentMonth = new Date().toISOString().slice(0, 7);

  const pendingPayments = state.paymentSubmissions.filter(
    (p) => p.status === 'PENDING_VERIFICATION'
  );
  const unpaidStudents = state.students.filter(
    (s) => s.plan !== 'DROP_IN' && s.plan !== 'NONE' && s.monthlyPaymentStatus !== 'PAID'
  );
  const pendingPlanChanges = state.students.filter((s) => Boolean(s.pendingChange));
  const sundayAlerts = state.events.filter(
    (e) =>
      (e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS') &&
      e.status !== 'CANCELLED' &&
      (e.confirmedCount < e.minParticipants && daysUntilDate(e.startDate) <= 3 || e.rainAlertTriggered)
  );
  const nextSession = state.sessions.find((s) => s.status === 'SCHEDULED') ?? state.sessions[0];
  const monthlyPL = aggregateFinanceEntries(state.financeEntries, {
    period: 'MONTHLY',
    month: currentMonth,
    statusFilter: 'PAID',
  });

  return (
    <div className="space-y-4">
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

      {/* Pending Bizum / Transfer verification queue */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="font-serif text-[22px] text-ink-obsidian">Por verificar (Bizum / Transf.)</h2>
          <span className="px-2 py-0.5 rounded-full bg-ochre-soft text-ochre-deep text-[11px] font-bold tabular-nums">
            {pendingPayments.length}
          </span>
        </div>
        {pendingPayments.length === 0 ? (
          <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
            Todo verificado al día.
          </p>
        ) : (
          pendingPayments.map((sub) => (
            <div
              key={sub.referenceCode}
              className="p-3.5 rounded-2xl bg-linen-ivory border border-ochre/35 shadow-card space-y-2.5"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink-obsidian truncate">{sub.studentName}</p>
                  <p className="text-[11px] text-ink-earth">{sub.targetLabel}</p>
                  <p className="text-[10px] font-mono text-terracotta-dark mt-0.5">{sub.referenceCode}</p>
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
          ))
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
                    {evt.confirmedCount}/{evt.minParticipants} mín. confirmadas · Fecha: {evt.startDate}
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

      {/* Last-week payment reminders with 1-tap Paid & WhatsApp */}
      <section className="space-y-2">
        <h2 className="font-serif text-[21px] text-ink-obsidian">
          Recordatorios de pago ({unpaidStudents.length})
        </h2>
        <div className="space-y-2">
          {unpaidStudents.length === 0 ? (
            <p className="text-[12px] text-ink-stone p-3 rounded-2xl bg-linen-ivory border border-sand">
              Todas las cuotas mensuales están al día.
            </p>
          ) : (
            unpaidStudents.map((st) => (
              <div
                key={st.id}
                className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-ink-obsidian truncate">{st.fullName}</p>
                  <p className="text-[11px] text-ochre-deep tabular-nums">
                    {formatEur(st.monthlyPriceCents)} ·{' '}
                    {st.monthlyPaymentStatus === 'OVERDUE'
                      ? 'Vencido'
                      : st.monthlyPaymentStatus === 'REMINDER_SENT'
                        ? 'Aviso enviado'
                        : 'Pendiente mes sig.'}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => updateStudentAdmin(st.id, { monthlyPaymentStatus: 'PAID' })}
                    className="px-2.5 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold active:scale-95"
                  >
                    Pagada ✓
                  </button>
                  <a
                    href={buildWhatsAppUrl(
                      st.phoneE164,
                      `Hola ${st.fullName.split(' ')[0]}! Recordatorio cariñoso de la última semana del mes: la cuota de Shaleta (${formatEur(st.monthlyPriceCents)}) para el mes siguiente ya está disponible por Bizum o transferencia. ¡Gracias!`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={() => updateStudentAdmin(st.id, { monthlyPaymentStatus: 'REMINDER_SENT' })}
                    className="px-2.5 py-1.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>Avisar</span>
                  </a>
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Pending 1-month plan changes */}
      {pendingPlanChanges.length > 0 && (
        <section className="space-y-2">
          <h2 className="font-serif text-[21px] text-ink-obsidian">Cambios / Bajas (1 mes aviso)</h2>
          {pendingPlanChanges.map((st) => (
            <div key={st.id} className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
              <div>
                <p className="text-[13px] font-semibold text-ink-obsidian">{st.fullName}</p>
                <p className="text-[11px] text-ink-earth">
                  {st.pendingChange?.type === 'DOWNGRADE_2_TO_1'
                    ? `Cambio 2→1 día (mantiene ${st.pendingChange.targetDays.join('/')})`
                    : st.pendingChange?.type === 'UPGRADE_1_TO_2'
                      ? 'Subida 1→2 días (Martes y Jueves)'
                      : 'Baja mensual'}{' '}
                  · Efectivo: <strong className="tabular-nums">{st.pendingChange?.effectiveMonth}</strong>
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
        subtitle="Elige cómo compensar a las personas pagadas"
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
