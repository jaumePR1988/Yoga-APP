import type {
  EventExpense,
  FinanceEntry,
  RegularSession,
  StudioEvent,
  StudentRecord,
} from '../types/domain';
import { getActiveSessionsInMonth } from './annualCalendar';

export interface EventFinancialAnalysis {
  fixedCostsCents: number;
  houseFixedCents: number;
  variableCostPerPaxCents: number;
  houseVariablePerPaxCents: number;
  effectiveUnitPriceNetCents: number;
  unitContributionMarginCents: number;
  viable: boolean;
  breakEvenCostsPax: number | null; // null if not viable
  breakEvenMinProfitPax: number | null; // null if not viable
  targetMinProfitCents: number;
  suggestedPriceExactCents: number;
  suggestedPriceRoundedCents: number; // rounded up to nearest 5€
  sensitivityRows: {
    pax: number;
    label: string;
    totalCostCents: number;
    revenueCents: number;
    netProfitCents: number;
  }[];
  activeCount: number;
  contractedRevenueCents: number;
  collectedRevenueCents: number;
  pendingBalanceCents: number;
  projectedTotalCostCents: number;
  expensesPaidCents: number;
  expensesPendingCents: number;
  collaboratorShareCents: number;
  projectedNetProfitCents: number;
  projectedOwnerProfitCents: number;
  cashPositionCents: number;
  health: 'RED' | 'AMBER' | 'GREEN';
  canCoverCostsWithinCap: boolean;
  canHitMinProfitWithinCap: boolean;
}

export function formatEur(cents: number, includeDecimals = false): string {
  const value = cents / 100;
  return new Intl.NumberFormat('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: includeDecimals ? 2 : value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function netPriceAfterTaxAndFees(
  grossPriceCents: number,
  includeTaxAndFees: boolean,
  ivaRate = 0.21,
  gatewayFeeRate = 0.015,
  gatewayFeeFixedCents = 25
): number {
  if (!includeTaxAndFees) return grossPriceCents;
  const exIva = grossPriceCents / (1 + ivaRate);
  const fee = grossPriceCents * gatewayFeeRate + gatewayFeeFixedCents;
  return Math.max(0, Math.round(exIva - fee));
}

export function calculateEventFinancials(
  event: StudioEvent,
  options?: { targetHeadcount?: number; targetProfitCents?: number }
): EventFinancialAnalysis {
  const house = event.houseSnapshot;
  const nights = Math.max(1, event.nights || 1);
  const orgCount = Math.max(0, event.organizersCount || 0);

  let houseFixedCents = 0;
  let houseVariablePerPaxCents = 0;

  if (house && event.kind === 'RETREAT') {
    if (house.pricingModel === 'WHOLE_HOUSE') {
      houseFixedCents = house.wholeHouseTotalCents;
    } else {
      const unitRate =
        house.rateUnit === 'PER_NIGHT'
          ? house.ratePerPersonCents * nights
          : house.ratePerPersonCents;
      houseVariablePerPaxCents = unitRate;
      if (house.organizersPayPerPerson) {
        houseFixedCents += orgCount * unitRate;
      }
    }
  }

  let fixedCostsCents = houseFixedCents;
  let variableCostPerPaxCents = houseVariablePerPaxCents;

  if (event.kind === 'SUNDAY_INDOOR' && event.roomCostCents > 0) {
    const hasRoomRentExpense = event.expenses.some((e) => e.category === 'ROOM_RENT');
    if (!hasRoomRentExpense) {
      fixedCostsCents += event.roomCostCents;
    }
  }

  const fixedCollaboratorCents =
    event.collaboratorMode === 'FIXED' ? Math.max(0, event.collaboratorValue) : 0;
  const hasCollaboratorExpense = event.expenses.some((e) => e.category === 'COLLABORATOR');
  if (fixedCollaboratorCents > 0 && !hasCollaboratorExpense) {
    fixedCostsCents += fixedCollaboratorCents;
  }

  for (const exp of event.expenses as EventExpense[]) {
    if (exp.costMode === 'FIXED') {
      fixedCostsCents += exp.estimatedAmountCents;
    } else {
      variableCostPerPaxCents += exp.estimatedAmountCents;
      if (exp.includesOrganizers) {
        fixedCostsCents += orgCount * exp.estimatedAmountCents;
      }
    }
  }

  const activeParticipants = event.participants.filter(
    (p) =>
      p.rosterStatus === 'CONFIRMED' ||
      p.rosterStatus === 'PENDING_VERIFICATION' ||
      p.rosterStatus === 'ABSENCE_NO_REFUND'
  );
  const confirmedOrNoRefund = event.participants.filter(
    (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'ABSENCE_NO_REFUND'
  );
  const activeCount = activeParticipants.length;

  let contractedRevenueCents = 0;
  let collectedRevenueCents = 0;
  let pendingBalanceCents = 0;

  for (const p of event.participants) {
    const b = event.participantBilling[p.id];
    if (!b) continue;
    if (b.transferredOut || b.paymentStatus === 'COVERED_BY_TRANSFER') {
      // Single source of truth: count original payer's collected amount only once
      if (b.transferredOut) {
        collectedRevenueCents += b.depositPaidCents + b.balancePaidCents - b.refundedCents;
        contractedRevenueCents += b.agreedPriceCents + b.roomSupplementCents;
      }
      continue;
    }
    if (
      p.rosterStatus === 'CONFIRMED' ||
      p.rosterStatus === 'PENDING_VERIFICATION' ||
      p.rosterStatus === 'ABSENCE_NO_REFUND'
    ) {
      contractedRevenueCents += b.agreedPriceCents + b.roomSupplementCents;
      collectedRevenueCents += b.depositPaidCents + b.balancePaidCents - b.refundedCents;
      pendingBalanceCents += Math.max(
        0,
        b.agreedPriceCents + b.roomSupplementCents - b.depositPaidCents - b.balancePaidCents
      );
    } else if (p.rosterStatus === 'CANCELLED') {
      const kept = Math.max(0, b.depositPaidCents + b.balancePaidCents - b.refundedCents);
      contractedRevenueCents += kept;
      collectedRevenueCents += kept;
    }
  }

  const effectiveUnitPriceNetCents = netPriceAfterTaxAndFees(
    event.priceCents,
    event.includeTaxAndFees,
    event.ivaRate,
    event.gatewayFeeRate,
    event.gatewayFeeFixedCents
  );

  const unitContributionMarginCents = effectiveUnitPriceNetCents - variableCostPerPaxCents;
  const viable = unitContributionMarginCents > 0;
  const targetMinProfitCents =
    options?.targetProfitCents ??
    event.targetMinProfitCents ??
    (event.kind === 'RETREAT' ? 30000 : 0);

  const breakEvenCostsPax = viable
    ? fixedCostsCents <= 0
      ? 0
      : Math.ceil(fixedCostsCents / unitContributionMarginCents)
    : null;

  const breakEvenMinProfitPax = viable
    ? Math.ceil((fixedCostsCents + targetMinProfitCents) / unitContributionMarginCents)
    : null;

  const maxCap = event.maxParticipants ?? Math.max(12, activeCount + 4);
  const estPax = Math.max(1, options?.targetHeadcount ?? (activeCount > 0 ? activeCount : Math.min(maxCap, 10)));

  const requiredNetPerPax =
    variableCostPerPaxCents + (fixedCostsCents + targetMinProfitCents) / estPax;
  const suggestedPriceExactCents = event.includeTaxAndFees
    ? Math.ceil(
        ((requiredNetPerPax + event.gatewayFeeFixedCents) * (1 + event.ivaRate)) /
          Math.max(0.5, 1 - event.gatewayFeeRate * (1 + event.ivaRate))
      )
    : Math.ceil(requiredNetPerPax);

  const suggestedPriceRoundedCents = Math.ceil(suggestedPriceExactCents / 500) * 500;

  const effectiveContractedNetCents = event.includeTaxAndFees
    ? Math.round(
        (contractedRevenueCents / (1 + event.ivaRate)) -
          contractedRevenueCents * event.gatewayFeeRate -
          confirmedOrNoRefund.length * event.gatewayFeeFixedCents
      )
    : contractedRevenueCents;

  const projectedTotalCostCents = fixedCostsCents + activeCount * variableCostPerPaxCents;
  const expensesPaidCents = event.expenses.reduce((sum, e) => sum + (e.paidAmountCents || 0), 0);
  const expensesPendingCents = Math.max(0, projectedTotalCostCents - expensesPaidCents);

  const projectedNetProfitCents = effectiveContractedNetCents - projectedTotalCostCents;
  const collaboratorShareCents =
    event.collaboratorMode === 'PERCENT' && projectedNetProfitCents > 0
      ? Math.round((projectedNetProfitCents * event.collaboratorValue) / 100)
      : 0;
  const projectedOwnerProfitCents = projectedNetProfitCents - collaboratorShareCents;
  const cashPositionCents = collectedRevenueCents - expensesPaidCents;

  let health: 'RED' | 'AMBER' | 'GREEN' = 'RED';
  if (projectedOwnerProfitCents >= targetMinProfitCents && projectedOwnerProfitCents >= 0) {
    health = 'GREEN';
  } else if (projectedOwnerProfitCents >= 0) {
    health = 'AMBER';
  }

  const sensitivityPoints = [
    { label: 'Mín.', pax: Math.max(4, Math.floor(maxCap * 0.6)) },
    { label: 'Est.', pax: estPax },
    { label: 'Lleno', pax: maxCap },
  ];

  const sensitivityRows = sensitivityPoints.map((pt) => {
    const rev = pt.pax * effectiveUnitPriceNetCents;
    const cost = fixedCostsCents + pt.pax * variableCostPerPaxCents;
    return {
      pax: pt.pax,
      label: pt.label,
      totalCostCents: cost,
      revenueCents: rev,
      netProfitCents: rev - cost,
    };
  });

  return {
    fixedCostsCents,
    houseFixedCents,
    variableCostPerPaxCents,
    houseVariablePerPaxCents,
    effectiveUnitPriceNetCents,
    unitContributionMarginCents,
    viable,
    breakEvenCostsPax,
    breakEvenMinProfitPax,
    targetMinProfitCents,
    suggestedPriceExactCents,
    suggestedPriceRoundedCents,
    sensitivityRows,
    activeCount,
    contractedRevenueCents,
    collectedRevenueCents,
    pendingBalanceCents,
    projectedTotalCostCents,
    expensesPaidCents,
    expensesPendingCents,
    collaboratorShareCents,
    projectedNetProfitCents,
    projectedOwnerProfitCents,
    cashPositionCents,
    health,
    canCoverCostsWithinCap:
      breakEvenCostsPax !== null && (event.maxParticipants === null || breakEvenCostsPax <= event.maxParticipants),
    canHitMinProfitWithinCap:
      breakEvenMinProfitPax !== null &&
      (event.maxParticipants === null || breakEvenMinProfitPax <= event.maxParticipants),
  };
}

export interface PeriodPLSummary {
  incomeCents: number;
  expenseCents: number;
  netCents: number;
  marginPercent: number;
  paidIncomeCents: number;
  pendingIncomeCents: number;
  paidExpenseCents: number;
  pendingExpenseCents: number;
  realizedNetCents: number;
  byModule: Record<string, { incomeCents: number; expenseCents: number; netCents: number }>;
}

export function aggregateFinanceEntries(
  entries: FinanceEntry[],
  filter: {
    period: 'MONTHLY' | 'ANNUAL';
    month?: string; // YYYY-MM
    year?: number;
    module?: string; // 'ALL' or module name
    statusFilter?: 'ALL' | 'PAID' | 'PENDING';
  }
): PeriodPLSummary {
  const periodFiltered = entries.filter((e) => {
    if (filter.module && filter.module !== 'ALL' && e.module !== filter.module) return false;
    if (filter.period === 'MONTHLY' && filter.month && e.accountingMonth !== filter.month) return false;
    if (filter.period === 'ANNUAL' && filter.year && e.accountingYear !== filter.year) return false;
    return true;
  });

  let paidIncomeCents = 0;
  let pendingIncomeCents = 0;
  let paidExpenseCents = 0;
  let pendingExpenseCents = 0;

  for (const e of periodFiltered) {
    if (e.type === 'INCOME') {
      if (e.paymentStatus === 'PAID') paidIncomeCents += e.amountCents;
      else pendingIncomeCents += e.amountCents;
    } else {
      if (e.paymentStatus === 'PAID') paidExpenseCents += e.amountCents;
      else pendingExpenseCents += e.amountCents;
    }
  }

  const activeEntries = periodFiltered.filter((e) => {
    if (filter.statusFilter === 'PAID') return e.paymentStatus === 'PAID';
    if (filter.statusFilter === 'PENDING') return e.paymentStatus === 'PENDING';
    return true;
  });

  let incomeCents = 0;
  let expenseCents = 0;
  const byModule: Record<string, { incomeCents: number; expenseCents: number; netCents: number }> = {};

  for (const e of activeEntries) {
    if (!byModule[e.module]) {
      byModule[e.module] = { incomeCents: 0, expenseCents: 0, netCents: 0 };
    }
    if (e.type === 'INCOME') {
      incomeCents += e.amountCents;
      byModule[e.module].incomeCents += e.amountCents;
    } else {
      expenseCents += e.amountCents;
      byModule[e.module].expenseCents += e.amountCents;
    }
    byModule[e.module].netCents = byModule[e.module].incomeCents - byModule[e.module].expenseCents;
  }

  const netCents = incomeCents - expenseCents;
  const realizedNetCents = paidIncomeCents - paidExpenseCents;
  const marginPercent = incomeCents > 0 ? Math.round((netCents / incomeCents) * 100) : 0;

  return {
    incomeCents,
    expenseCents,
    netCents,
    marginPercent,
    paidIncomeCents,
    pendingIncomeCents,
    paidExpenseCents,
    pendingExpenseCents,
    realizedNetCents,
    byModule,
  };
}

export interface ShaletaMonthlyMetricsInput {
  sessions: RegularSession[];
  students: StudentRecord[];
  financeEntries: FinanceEntry[];
  closures: string[];
  month: string; // YYYY-MM
  hourlyRoomCostCents?: number; // default 2400
  minHourlyProfitCents?: number; // default 4000
}

export interface ShaletaMonthlyMetrics {
  activeSessionsCount: number;
  totalHours: number;
  dynamicRoomCostCents: number;
  shaletaIncomeCents: number;
  netProfitCents: number;
  hourlyNetProfitCents: number;
  belowMinHourlyThreshold: boolean;
  activeShaletaStudentsCount: number;
  avgStudentsPerClass: number;
  shortfallCents: number;
}

export function calculateShaletaMonthlyMetrics({
  sessions,
  students,
  financeEntries,
  closures,
  month,
  hourlyRoomCostCents = 2400,
  minHourlyProfitCents = 4000,
}: ShaletaMonthlyMetricsInput): ShaletaMonthlyMetrics {
  const { count: activeSessionsCount, totalHours, dates } = getActiveSessionsInMonth(
    sessions,
    closures,
    month
  );
  const dynamicRoomCostCents = Math.round(totalHours * hourlyRoomCostCents);

  const shaletaIncomeCents = financeEntries
    .filter(
      (e) =>
        e.type === 'INCOME' &&
        e.module === 'SHALETA' &&
        e.accountingMonth === month
    )
    .reduce((sum, e) => sum + e.amountCents, 0);

  const netProfitCents = shaletaIncomeCents - dynamicRoomCostCents;
  const hourlyNetProfitCents = totalHours > 0 ? Math.round(netProfitCents / totalHours) : 0;
  const belowMinHourlyThreshold =
    totalHours > 0 ? hourlyNetProfitCents < minHourlyProfitCents : false;

  const activeShaletaStudentsCount = students.filter(
    (s) =>
      s.active &&
      s.role === 'STUDENT' &&
      (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS')
  ).length;

  const activeDateSet = new Set(dates);
  const matchingSessions = sessions.filter((s) => activeDateSet.has(s.dateKey));
  const avgStudentsPerClass =
    matchingSessions.length > 0
      ? Math.round(
          (matchingSessions.reduce((sum, s) => sum + (s.occupiedCount || 0), 0) /
            matchingSessions.length) *
            10
        ) / 10
      : 0;

  const shortfallCents =
    totalHours > 0
      ? Math.max(0, Math.round(totalHours * minHourlyProfitCents - netProfitCents))
      : 0;

  return {
    activeSessionsCount,
    totalHours,
    dynamicRoomCostCents,
    shaletaIncomeCents,
    netProfitCents,
    hourlyNetProfitCents,
    belowMinHourlyThreshold,
    activeShaletaStudentsCount,
    avgStudentsPerClass,
    shortfallCents,
  };
}

export interface PaymentMethodBreakdown {
  BIZUM_P2P: number;
  CASH: number;
  BANK_TRANSFER: number;
  totalPaidIncomeCents: number;
}

export function aggregateIncomeByPaymentMethod(
  entries: FinanceEntry[],
  opts?: {
    period?: 'MONTHLY' | 'ANNUAL';
    month?: string; // YYYY-MM
    year?: number;
    module?: string; // 'ALL' or module name
  }
): PaymentMethodBreakdown {
  const result: PaymentMethodBreakdown = {
    BIZUM_P2P: 0,
    CASH: 0,
    BANK_TRANSFER: 0,
    totalPaidIncomeCents: 0,
  };

  for (const e of entries) {
    if (e.type !== 'INCOME' || e.paymentStatus !== 'PAID') continue;
    if (opts?.module && opts.module !== 'ALL' && e.module !== opts.module) continue;
    if (opts?.period === 'MONTHLY' && opts.month && e.accountingMonth !== opts.month) continue;
    if (opts?.period === 'ANNUAL' && opts.year && e.accountingYear !== opts.year) continue;

    result.totalPaidIncomeCents += e.amountCents;
    if (e.paymentMethod === 'BIZUM_P2P') {
      result.BIZUM_P2P += e.amountCents;
    } else if (e.paymentMethod === 'CASH') {
      result.CASH += e.amountCents;
    } else if (e.paymentMethod === 'BANK_TRANSFER') {
      result.BANK_TRANSFER += e.amountCents;
    }
  }

  return result;
}
