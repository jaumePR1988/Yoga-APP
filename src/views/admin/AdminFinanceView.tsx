import React, { useEffect, useMemo, useState } from 'react';
import { Bar, BarChart, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  AlertTriangle,
  Banknote,
  Building2,
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Plus,
  Smartphone,
  Trash2,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import {
  aggregateFinanceEntries,
  aggregateIncomeByPaymentMethod,
  calculateShaletaMonthlyMetrics,
  formatEur,
} from '../../domain/financeMath';
import { downloadFinanceCsv } from '../../domain/calendarExport';
import { getMonthLabel } from '../../domain/quotaRules';
import { useI18n } from '../../i18n/I18nContext';
import type { FinanceEntry, PaymentMethod } from '../../types/domain';
import { AnnualCalendarGrid } from '../../components/shared/AnnualCalendarGrid';
import { BottomSheet } from '../../components/shell/BottomSheet';

function shiftYearMonth(ym: string, deltaMonths: number): string {
  const [y, m] = ym.split('-').map(Number);
  const d = new Date(y, m - 1 + deltaMonths, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

const PAYMENT_METHOD_LABEL: Record<PaymentMethod, string> = {
  BIZUM_P2P: 'Bizum',
  CASH: 'Efectivo',
  BANK_TRANSFER: 'Transferencia',
};

export const AdminFinanceView: React.FC = () => {
  const { lang } = useI18n();
  const {
    state,
    addFinanceEntry,
    toggleFinanceEntryPaid,
    deleteFinanceEntry,
    toggleHolidayDate,
    generateYearSessions,
    toast,
  } = useAppState();
  const [period, setPeriod] = useState<'MONTHLY' | 'ANNUAL'>('MONTHLY');
  const [selectedMonth, setSelectedMonth] = useState<string>(() =>
    new Date().toISOString().slice(0, 7)
  );
  const [statusFilter, setStatusFilter] = useState<'PAID' | 'ALL' | 'PENDING'>('PAID');
  const [moduleFilter, setModuleFilter] = useState<string>('ALL');
  const [addOpen, setAddOpen] = useState(false);

  const [calYear, setCalYear] = useState<number>(
    () => state.settings.calendarYear || new Date().getFullYear()
  );

  useEffect(() => {
    if (state.settings.calendarYear) {
      setCalYear(state.settings.calendarYear);
    }
  }, [state.settings.calendarYear]);

  const [type, setType] = useState<'INCOME' | 'EXPENSE'>('EXPENSE');
  const [mod, setMod] = useState<FinanceEntry['module']>('OVERHEAD');
  const [desc, setDesc] = useState('');
  const [amountEur, setAmountEur] = useState('');
  const [payStatus, setPayStatus] = useState<'PAID' | 'PENDING'>('PAID');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('BIZUM_P2P');
  const [recurring, setRecurring] = useState(false);

  const selectedYear = Number(selectedMonth.slice(0, 4)) || new Date().getFullYear();

  const metrics = useMemo(
    () =>
      calculateShaletaMonthlyMetrics({
        sessions: state.sessions,
        students: state.students,
        financeEntries: state.financeEntries,
        closures: state.settings.closures,
        month: selectedMonth,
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
      selectedMonth,
    ]
  );

  const methodBreakdown = useMemo(
    () =>
      aggregateIncomeByPaymentMethod(state.financeEntries, {
        period,
        month: selectedMonth,
        year: selectedYear,
        module: moduleFilter,
      }),
    [state.financeEntries, period, selectedMonth, selectedYear, moduleFilter]
  );

  const summary = useMemo(
    () =>
      aggregateFinanceEntries(state.financeEntries, {
        period,
        month: selectedMonth,
        year: selectedYear,
        module: moduleFilter,
        statusFilter,
      }),
    [state.financeEntries, period, selectedMonth, selectedYear, moduleFilter, statusFilter]
  );

  const chartData = useMemo(() => {
    if (period === 'ANNUAL') {
      const byMonth: Record<string, { name: string; ingresos: number; gastos: number }> = {};
      for (const e of state.financeEntries) {
        if (e.accountingYear !== selectedYear) continue;
        if (moduleFilter !== 'ALL' && e.module !== moduleFilter) continue;
        if (statusFilter === 'PAID' && e.paymentStatus !== 'PAID') continue;
        if (statusFilter === 'PENDING' && e.paymentStatus !== 'PENDING') continue;
        if (!byMonth[e.accountingMonth]) {
          byMonth[e.accountingMonth] = { name: e.accountingMonth.slice(5), ingresos: 0, gastos: 0 };
        }
        if (e.type === 'INCOME') byMonth[e.accountingMonth].ingresos += e.amountCents / 100;
        else byMonth[e.accountingMonth].gastos += e.amountCents / 100;
      }
      return Object.entries(byMonth)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, v]) => v);
    }
    return Object.entries(summary.byModule).map(([k, v]) => ({
      name:
        k === 'SUNDAY_INDOOR'
          ? 'Sala'
          : k === 'SUNDAY_GALLECS'
            ? 'Gallecs'
            : k === 'ARTE_Y_ASANA'
              ? 'Arte'
              : k === 'OVERHEAD'
                ? 'Fijos'
                : k.charAt(0) + k.slice(1).toLowerCase(),
      ingresos: v.incomeCents / 100,
      gastos: v.expenseCents / 100,
    }));
  }, [state.financeEntries, period, selectedYear, moduleFilter, statusFilter, summary.byModule]);

  const visibleEntries = useMemo(() => {
    return state.financeEntries.filter((e) => {
      if (moduleFilter !== 'ALL' && e.module !== moduleFilter) return false;
      if (period === 'MONTHLY' && e.accountingMonth !== selectedMonth) return false;
      if (period === 'ANNUAL' && e.accountingYear !== selectedYear) return false;
      return true;
    });
  }, [state.financeEntries, moduleFilter, period, selectedMonth, selectedYear]);

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    const cents = Math.round(Number(amountEur.replace(',', '.')) * 100);
    if (!desc.trim() || !cents) return;
    addFinanceEntry({
      type,
      module: mod,
      category: type === 'EXPENSE' && recurring ? 'FIJO_RECURRENTE' : 'MANUAL',
      accountingMonth: selectedMonth,
      accountingYear: selectedYear,
      amountCents: cents,
      paymentStatus: payStatus,
      paymentMethod: type === 'INCOME' ? payMethod : undefined,
      isRecurring: type === 'EXPENSE' ? recurring : false,
      description: desc.trim(),
    });
    setDesc('');
    setAmountEur('');
    setPayStatus('PAID');
    setPayMethod('BIZUM_P2P');
    setRecurring(false);
    setAddOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* BIG alert banner if below 40 €/h net */}
      {metrics.belowMinHourlyThreshold && (
        <div
          role="alert"
          className="p-4 rounded-3xl bg-clay text-linen-ivory shadow-card space-y-2"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-5 h-5 shrink-0 mt-0.5" />
            <div>
              <p className="text-[10px] uppercase tracking-[0.14em] font-bold text-linen-ivory/85">
                Alerta · Rentabilidad Shaleta ({selectedMonth})
              </p>
              <p className="font-serif text-[21px] leading-tight">
                {formatEur(metrics.hourlyNetProfitCents, true)}/h neto — por debajo de{' '}
                {formatEur(state.settings.minHourlyProfitCents)}/h
              </p>
              <p className="text-[11px] text-linen-ivory/90 mt-1 tabular-nums">
                Faltan <strong>+{formatEur(metrics.shortfallCents, true)}</strong> en{' '}
                {getMonthLabel(selectedMonth, lang)} para cubrir el objetivo mínimo por hora.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Period Switcher */}
      <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
        {([
          ['MONTHLY', 'Mensual'],
          ['ANNUAL', 'Anual'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setPeriod(id)}
            className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
              period === id ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Month / Year Navigator */}
      <div className="flex items-center justify-between px-3 py-2 rounded-2xl bg-linen-ivory border border-sand">
        <button
          type="button"
          onClick={() => setSelectedMonth((m) => shiftYearMonth(m, period === 'ANNUAL' ? -12 : -1))}
          aria-label="Periodo anterior"
          className="w-8 h-8 rounded-full bg-travertine flex items-center justify-center text-ink-earth active:scale-95"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <span className="text-[13px] font-semibold text-ink-obsidian tabular-nums">
          {period === 'MONTHLY' ? getMonthLabel(selectedMonth, lang) : `Año ${selectedYear}`}
        </span>
        <button
          type="button"
          onClick={() => setSelectedMonth((m) => shiftYearMonth(m, period === 'ANNUAL' ? 12 : 1))}
          aria-label="Periodo siguiente"
          className="w-8 h-8 rounded-full bg-travertine flex items-center justify-center text-ink-earth active:scale-95"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Beneficio real por hora KPI card */}
      <div
        className={`p-4 rounded-3xl border shadow-card space-y-3 ${
          metrics.belowMinHourlyThreshold
            ? 'bg-clay-soft/65 border-clay/35'
            : 'bg-eucalyptus-soft/55 border-eucalyptus/35'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[10px] uppercase tracking-wider font-semibold text-ink-stone">
              Beneficio real por hora · Shaleta ({selectedMonth})
            </p>
            <p
              className={`font-serif text-[32px] leading-none tabular-nums mt-1 ${
                metrics.belowMinHourlyThreshold ? 'text-clay' : 'text-eucalyptus-deep'
              }`}
            >
              {formatEur(metrics.hourlyNetProfitCents, true)}
              <span className="text-[16px] font-sans font-semibold"> /h neto</span>
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
              metrics.belowMinHourlyThreshold
                ? 'bg-clay text-linen-ivory'
                : 'bg-eucalyptus text-linen-ivory'
            }`}
          >
            Mín. {formatEur(state.settings.minHourlyProfitCents)}/h
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2 text-[11px]">
          <div className="p-2.5 rounded-xl bg-linen-ivory/90 border border-sand/80">
            <p className="text-[9px] uppercase text-ink-stone">Horas realizadas / prog.</p>
            <p className="text-[13px] font-bold tabular-nums text-ink-obsidian">
              {metrics.totalHours} h · {metrics.activeSessionsCount} clases
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-linen-ivory/90 border border-sand/80">
            <p className="text-[9px] uppercase text-ink-stone">
              Coste sala ({formatEur(state.settings.hourlyRoomCostCents)}/h)
            </p>
            <p className="text-[13px] font-bold tabular-nums text-clay">
              {formatEur(metrics.dynamicRoomCostCents)}
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-linen-ivory/90 border border-sand/80">
            <p className="text-[9px] uppercase text-ink-stone">Alumnado Shaleta activo</p>
            <p className="text-[13px] font-bold tabular-nums text-ink-obsidian">
              {metrics.activeShaletaStudentsCount} · media {metrics.avgStudentsPerClass}/clase
            </p>
          </div>
          <div className="p-2.5 rounded-xl bg-linen-ivory/90 border border-sand/80">
            <p className="text-[9px] uppercase text-ink-stone">Ingresos Shaleta</p>
            <p className="text-[13px] font-bold tabular-nums text-eucalyptus-deep">
              {formatEur(metrics.shaletaIncomeCents)}
            </p>
          </div>
        </div>
      </div>

      {/* Status Mode Switcher (drives live KPI & Chart updates) */}
      <div className="grid grid-cols-3 p-1 rounded-2xl bg-travertine/80 border border-sand">
        {([
          ['PAID', 'Realizado'],
          ['ALL', 'Previsto'],
          ['PENDING', 'Pendiente'],
        ] as const).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setStatusFilter(id)}
            className={`py-1.5 rounded-xl text-[11px] font-semibold transition-all ${
              statusFilter === id ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Reactive Net Profit Hero Card */}
      <div className="p-4 rounded-3xl bg-linen-logo border border-sand shadow-card space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[11px] uppercase tracking-wider text-ink-stone font-semibold">
            {statusFilter === 'PAID'
              ? 'Beneficio realizado'
              : statusFilter === 'PENDING'
                ? 'Saldo pendiente'
                : 'Beneficio previsto total'}
          </span>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-bold tabular-nums ${
              summary.netCents >= 0
                ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                : 'bg-clay-soft text-clay'
            }`}
          >
            {summary.marginPercent}% margen
          </span>
        </div>
        <p className="font-serif text-[34px] leading-none tabular-nums text-ink-obsidian">
          {formatEur(summary.netCents)}
        </p>
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-sand/80 text-[12px]">
          <div>
            <p className="text-[10px] uppercase text-ink-stone">Ingresos</p>
            <p className="font-semibold tabular-nums text-eucalyptus-deep">
              {formatEur(summary.incomeCents)}
            </p>
            <p className="text-[10px] text-ink-stone tabular-nums">
              Pte: {formatEur(summary.pendingIncomeCents)}
            </p>
          </div>
          <div>
            <p className="text-[10px] uppercase text-ink-stone">Gastos</p>
            <p className="font-semibold tabular-nums text-clay">
              {formatEur(summary.expenseCents)}
            </p>
            <p className="text-[10px] text-ink-stone tabular-nums">
              Pte: {formatEur(summary.pendingExpenseCents)}
            </p>
          </div>
        </div>
      </div>

      {/* Income separated by Payment Method */}
      <div className="space-y-2">
        <div className="flex items-center justify-between px-0.5">
          <h3 className="font-serif text-[20px] text-ink-obsidian">
            Ingresos cobrados por método
          </h3>
          <span className="text-[11px] font-bold text-eucalyptus-deep tabular-nums">
            {formatEur(methodBreakdown.totalPaidIncomeCents)}
          </span>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <div className="p-3 rounded-2xl bg-terracotta-soft/55 border border-terracotta/25 space-y-1">
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-terracotta-dark">
              <Smartphone className="w-3.5 h-3.5" />
              <span>Bizum</span>
            </div>
            <p className="font-serif text-[21px] leading-none tabular-nums text-ink-obsidian">
              {formatEur(methodBreakdown.BIZUM_P2P)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-eucalyptus-soft/65 border border-eucalyptus/25 space-y-1">
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-eucalyptus-deep">
              <Banknote className="w-3.5 h-3.5" />
              <span>Efectivo</span>
            </div>
            <p className="font-serif text-[21px] leading-none tabular-nums text-ink-obsidian">
              {formatEur(methodBreakdown.CASH)}
            </p>
          </div>
          <div className="p-3 rounded-2xl bg-travertine border border-sand space-y-1">
            <div className="inline-flex items-center gap-1 text-[10px] font-semibold text-ink-earth">
              <Building2 className="w-3.5 h-3.5" />
              <span>Transf.</span>
            </div>
            <p className="font-serif text-[21px] leading-none tabular-nums text-ink-obsidian">
              {formatEur(methodBreakdown.BANK_TRANSFER)}
            </p>
          </div>
        </div>
      </div>

      {/* Module filters */}
      <div className="flex gap-1.5 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
        {[
          ['ALL', 'Todos'],
          ['SHALETA', 'Shaleta'],
          ['RETREAT', 'Retiros'],
          ['SUNDAY_INDOOR', 'Sala'],
          ['SUNDAY_GALLECS', 'Gallecs'],
          ['ARTE_Y_ASANA', 'Arte y Asana'],
          ['PRIVATE', 'Privados'],
          ['OVERHEAD', 'Fijos'],
        ].map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setModuleFilter(id)}
            className={`shrink-0 px-3 py-1.5 rounded-full text-[11px] font-semibold border ${
              moduleFilter === id
                ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                : 'bg-linen-ivory border-sand text-ink-earth'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* Live Reactive Chart */}
      <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand">
        {chartData.length === 0 ? (
          <p className="text-[12px] text-ink-stone text-center py-10">
            No hay movimientos en este filtro.
          </p>
        ) : (
          <div className="h-44 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <XAxis
                  dataKey="name"
                  tick={{ fontSize: 10, fill: '#5B544C' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 10, fill: '#6F685E' }}
                  axisLine={false}
                  tickLine={false}
                  width={34}
                />
                <Tooltip />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar dataKey="ingresos" name="Ingresos €" fill="#6E8268" radius={[6, 6, 0, 0]} />
                <Bar dataKey="gastos" name="Gastos €" fill="#B86B52" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </div>

      {/* Interactive Annual Calendar (recalculates 24 €/h room cost & 40 €/h profit live) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h3 className="font-serif text-[20px] text-ink-obsidian">
              Calendario {calYear} y festivos
            </h3>
            <p className="text-[10px] text-ink-stone">
              Toca un Martes o Jueves para marcar festivo y recalcular sala ({formatEur(state.settings.hourlyRoomCostCents)}/h)
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => generateYearSessions(calYear)}
          className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
        >
          <CalendarPlus className="w-3.5 h-3.5 text-terracotta" />
          <span>Generar clases del año {calYear}</span>
        </button>
        <AnnualCalendarGrid
          year={calYear}
          onYearChange={setCalYear}
          closures={state.settings.closures}
          sessions={state.sessions}
          events={state.events}
          editable
          onToggleHoliday={toggleHolidayDate}
          lang={lang}
        />
      </div>

      {/* Interactive Movements List */}
      <div className="flex items-center justify-between">
        <div>
          <h3 className="font-serif text-[20px] text-ink-obsidian">
            Movimientos ({visibleEntries.length})
          </h3>
          <p className="text-[10px] text-ink-stone">
            Toca el estado para actualizar el balance al instante
          </p>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              downloadFinanceCsv(
                visibleEntries,
                period === 'MONTHLY' ? selectedMonth : String(selectedYear)
              );
              toast('CSV contable descargado.', 'success');
            }}
            aria-label="Exportar CSV"
            className="px-2.5 py-1.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={() => setAddOpen(true)}
            className="px-3 py-1.5 rounded-full bg-terracotta text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir</span>
          </button>
        </div>
      </div>

      {visibleEntries.length === 0 ? (
        <div className="p-5 rounded-2xl bg-linen-ivory border border-sand text-center text-[12px] text-ink-stone">
          Sin movimientos registrados en este periodo.
        </div>
      ) : (
        <div className="space-y-2">
          {visibleEntries.map((e) => {
            const isPaid = e.paymentStatus === 'PAID';
            return (
              <div
                key={e.id}
                className="p-3 rounded-2xl bg-linen-ivory border border-sand flex items-center justify-between gap-2"
              >
                <button
                  type="button"
                  onClick={() => toggleFinanceEntryPaid(e.id)}
                  className="min-w-0 flex-1 text-left flex items-center gap-2.5 active:scale-[0.99]"
                >
                  <span
                    className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                      isPaid
                        ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                        : 'bg-ochre-soft text-ochre-deep'
                    }`}
                  >
                    {isPaid ? (
                      <CheckCircle2 className="w-4 h-4" />
                    ) : (
                      <Clock className="w-4 h-4" />
                    )}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[12px] font-semibold text-ink-obsidian truncate">
                      {e.description}
                    </p>
                    <p className="text-[10px] text-ink-stone">
                      {e.accountingMonth}
                      {e.type === 'INCOME' && e.paymentMethod
                        ? ` · ${PAYMENT_METHOD_LABEL[e.paymentMethod]}`
                        : ''}
                      {e.isRecurring ? ' · Recurrente' : ''} ·{' '}
                      <span
                        className={
                          isPaid ? 'text-eucalyptus-deep font-semibold' : 'text-ochre-deep font-semibold'
                        }
                      >
                        {isPaid ? 'Pagado' : 'Pendiente'}
                      </span>
                    </p>
                  </div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <span
                    className={`text-[13px] font-bold tabular-nums ${
                      e.type === 'INCOME' ? 'text-eucalyptus-deep' : 'text-clay'
                    }`}
                  >
                    {e.type === 'INCOME' ? '+' : '−'}
                    {formatEur(e.amountCents)}
                  </span>
                  <button
                    type="button"
                    onClick={() => deleteFinanceEntry(e.id)}
                    aria-label="Eliminar movimiento"
                    className="p-1.5 text-ink-stone hover:text-clay transition-colors"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* New Movement Sheet */}
      <BottomSheet open={addOpen} onClose={() => setAddOpen(false)} title="Nuevo movimiento">
        <form onSubmit={handleAdd} className="space-y-3">
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            {(['EXPENSE', 'INCOME'] as const).map((tp) => (
              <button
                key={tp}
                type="button"
                onClick={() => setType(tp)}
                className={`py-2 rounded-lg text-[12px] font-semibold ${
                  type === tp ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                }`}
              >
                {tp === 'EXPENSE' ? 'Gasto' : 'Ingreso'}
              </button>
            ))}
          </div>
          <select
            value={mod}
            onChange={(e) => setMod(e.target.value as FinanceEntry['module'])}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[12px]"
          >
            <option value="OVERHEAD">Fijo estudio (Alquiler, autónomo…)</option>
            <option value="SHALETA">Shaleta</option>
            <option value="RETREAT">Retiros</option>
            <option value="SUNDAY_INDOOR">Domingo Sala</option>
            <option value="SUNDAY_GALLECS">Domingo Gallecs</option>
            <option value="ARTE_Y_ASANA">Arte y Asana</option>
            <option value="PRIVATE">Privados</option>
          </select>
          <input
            required
            type="text"
            value={desc}
            onChange={(e) => setDesc(e.target.value)}
            placeholder="Concepto"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            required
            type="number"
            step="0.01"
            min="0"
            value={amountEur}
            onChange={(e) => setAmountEur(e.target.value)}
            placeholder="Importe (€)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums"
          />
          {type === 'INCOME' && (
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-ink-stone">Método de pago</span>
              <div className="grid grid-cols-3 p-1 rounded-xl bg-travertine border border-sand">
                {(['BIZUM_P2P', 'CASH', 'BANK_TRANSFER'] as PaymentMethod[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPayMethod(m)}
                    className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                      payMethod === m
                        ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                        : 'text-ink-stone'
                    }`}
                  >
                    {m === 'BANK_TRANSFER' ? 'Transf.' : PAYMENT_METHOD_LABEL[m]}
                  </button>
                ))}
              </div>
            </div>
          )}
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            {([
              ['PAID', 'Pagado / Cobrado'],
              ['PENDING', 'Pendiente'],
            ] as const).map(([st, label]) => (
              <button
                key={st}
                type="button"
                onClick={() => setPayStatus(st)}
                className={`py-1.5 rounded-lg text-[11px] font-semibold ${
                  payStatus === st
                    ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                    : 'text-ink-stone'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          {type === 'EXPENSE' && (
            <label className="flex items-center gap-2 text-[12px] text-ink-earth">
              <input
                type="checkbox"
                checked={recurring}
                onChange={(e) => setRecurring(e.target.checked)}
                className="accent-[#B86B52]"
              />
              <span>Marcar como gasto fijo recurrente mensual</span>
            </label>
          )}
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
          >
            Guardar en balance
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
