export type Language = 'es' | 'ca';

export type AppRole = 'VISITOR' | 'STUDENT' | 'COACH' | 'COFOUNDER' | 'ADMIN';

export type Weekday = 'TUE' | 'THU';

export type ShaletaPlan = 'NONE' | 'PLAN_1_DAY' | 'PLAN_2_DAYS' | 'DROP_IN';

export type EventKind =
  | 'RETREAT'
  | 'SUNDAY_INDOOR'
  | 'SUNDAY_GALLECS'
  | 'ARTE_Y_ASANA'
  | 'PRIVATE_EVENT';

export type EventStatus =
  | 'DRAFT'
  | 'OPEN'
  | 'QUORUM_MET'
  | 'FULL'
  | 'CONFIRMED'
  | 'COMPLETED'
  | 'CANCELLED';

export type PaymentTrack = 'MANUAL_ASSISTED' | 'GATEWAY';

export type PaymentMethod = 'BIZUM_P2P' | 'CASH' | 'BANK_TRANSFER';

export type PaymentStatus =
  | 'UPCOMING'
  | 'REMINDER_SENT'
  | 'PENDING_VERIFICATION'
  | 'PAID'
  | 'PARTIAL'
  | 'OVERDUE'
  | 'REJECTED'
  | 'REFUNDED'
  | 'CREDIT_ISSUED'
  | 'COVERED_BY_TRANSFER';

export interface BilingualText {
  es: string;
  ca: string;
}

export interface NormativaSection {
  id: string;
  title: BilingualText;
  body: BilingualText;
}

export interface StudioLocation {
  publicArea: string;
  exactName: string;
  address: string;
  googleMapsUrl: string;
  accessNotes: string;
}

export interface StudioSettings {
  id: string;
  studioName: string;
  founderName: string;
  tagline: BilingualText;
  pricing: {
    plan1DayCents: number;
    plan2DaysCents: number;
    dropInCents: number;
  };
  regularSchedule: {
    days: Weekday[];
    startTime: string;
    durationMin: number;
    capacity: number;
  };
  whatsappContactE164: string;
  bizumPhone: string;
  bankIban: string;
  bankHolder: string;
  studioLocation: StudioLocation;
  closures: string[];
  defaultRetreatMinProfitCents: number;
  hourlyRoomCostCents: number; // default 2400 (24 €/h)
  minHourlyProfitCents: number; // default 4000 (40 €/h)
  materialPdfUrl: string; // e.g. /docs/material-shaleta-2026-2027.pdf
  materialImageUrl: string; // e.g. /docs/material-shaleta-2026-2027.png
  calendarYear: number;
  cofounderEmail?: string;
  lastAutoReminderMonth?: string; // YYYY-MM
  normativaSections: NormativaSection[];
  updatedAt: string;
}

export interface PendingPlanChange {
  type: 'DOWNGRADE_2_TO_1' | 'CANCEL' | 'UPGRADE_1_TO_2';
  targetPlan: ShaletaPlan;
  targetDays: Weekday[];
  requestedAt: string;
  effectiveMonth: string; // YYYY-MM
  adminOverride?: boolean;
  reason?: string;
}

export interface StudentRecord {
  id: string;
  uid?: string;
  avatarUrl?: string;
  fullName: string;
  email: string;
  phoneE164: string;
  role: 'STUDENT' | 'COACH' | 'COFOUNDER' | 'ADMIN';
  plan: ShaletaPlan;
  assignedDays: Weekday[];
  isAlternate?: boolean; // Laura-only: flexible 1-day Tue or Thu flag (max 4/month)
  requestedPlan?: ShaletaPlan;
  requestedDays?: Weekday[];
  monthlyPriceCents: number;
  monthlyPaymentStatus: PaymentStatus;
  monthlyPaymentMonth: string; // YYYY-MM
  sessionsUsedByWeekday: { TUE: number; THU: number };
  bookedSessionIds: string[];
  extraDropInSessionIds: string[];
  pendingChange?: PendingPlanChange | null;
  injuries: string;
  medicalNotes: string;
  dietaryIntolerances: string[];
  dietaryNotes: string;
  adminNotes: string; // Laura-only
  reminderSentAt?: string;
  active: boolean;
  createdAt: string;
}

export interface SessionBooking {
  id: string;
  sessionId: string;
  studentId: string;
  studentName: string;
  bookingType: ShaletaPlan;
  status:
    | 'CONFIRMED'
    | 'PENDING_VERIFICATION'
    | 'ABSENCE_NOTIFIED'
    | 'ATTENDED'
    | 'NO_SHOW'
    | 'CANCELLED_BY_STUDIO';
  hasInjuryAlert: boolean;
  injurySafetyNote: string;
  quotaConsumed: boolean;
  isFifthWeekDropIn: boolean;
  paymentReference?: string;
  checkedInAt?: string;
  createdAt: string;
}

export interface RegularSession {
  id: string; // YYYY-MM-DD
  dateKey: string;
  billingMonth: string; // YYYY-MM
  dayOfWeek: Weekday;
  startTime: string;
  endTime: string;
  coachId: string;
  coachName: string;
  capacity: number; // 14
  occupiedCount: number;
  confirmedCount: number;
  pendingVerificationCount: number;
  status: 'SCHEDULED' | 'COMPLETED' | 'CANCELLED_HOLIDAY' | 'CANCELLED_STUDIO';
  notes: string;
  practiceNote?: string;
  extraMaterial?: string[];
  durationHours?: number; // default 1
  bookings: SessionBooking[];
}

export interface RetreatHouseRoom {
  roomId: string;
  label: string;
  capacity: number;
  bedConfig: string;
  hasPrivateBath: boolean;
  supplementCents: number;
}

export interface RetreatHouse {
  id: string;
  name: string;
  region: string;
  address: string;
  googleMapsUrl: string;
  contactName: string;
  contactPhoneE164: string;
  pricingModel: 'WHOLE_HOUSE' | 'PER_PERSON';
  wholeHouseTotalCents: number;
  ratePerPersonCents: number;
  rateUnit: 'PER_STAY' | 'PER_NIGHT';
  organizersPayPerPerson: boolean;
  maxCapacity: number;
  rooms: RetreatHouseRoom[];
  notes: string;
  imageUrl: string;
}

export interface EventExpense {
  id: string;
  label: string;
  category:
    | 'ACCOMMODATION'
    | 'ROOM_RENT'
    | 'FOOD'
    | 'MATERIALS'
    | 'COLLABORATOR'
    | 'MARKETING'
    | 'INSURANCE'
    | 'OTHER';
  costMode: 'FIXED' | 'PER_PERSON';
  includesOrganizers: boolean;
  estimatedAmountCents: number;
  paidAmountCents: number;
  paymentStatus: 'PENDING' | 'PARTIAL' | 'PAID';
  notes?: string;
}

export interface EventScheduleItem {
  id: string;
  dayIndex: number; // 1..N
  dayLabel: string;
  startTime: string;
  endTime: string;
  title: string;
  description: string;
  category: 'YOGA' | 'MEAL' | 'WORKSHOP' | 'FREE_TIME' | 'LOGISTICS';
}

export interface EventCanvaAsset {
  type: 'CANVA_EMBED' | 'IMAGE' | 'PDF';
  title: string;
  url: string;
  previewImageUrl?: string;
}

export interface EventRoomAssignment {
  roomId: string;
  label: string;
  capacity: number;
  bedConfig: string;
  hasPrivateBath: boolean;
  supplementCents: number;
  assignedParticipantIds: string[];
}

export interface TransferRequest {
  friendName: string;
  friendPhoneE164: string;
  friendDietaryNotes?: string;
  requestedAt: string;
  status: 'PENDING_ADMIN' | 'APPROVED' | 'REJECTED';
}

/** Operational participant record — safe for COACH (zero billing fields) */
export interface EventParticipantOp {
  id: string;
  eventId: string;
  userId?: string;
  fullName: string;
  phoneE164: string;
  rosterStatus:
    | 'INTERESTED'
    | 'CONFIRMED'
    | 'PENDING_VERIFICATION'
    | 'ABSENCE_NO_REFUND'
    | 'TRANSFERRED_OUT'
    | 'CANCELLED';
  refundPending?: boolean;
  hasInjuryAlert: boolean;
  injurySafetyNote: string;
  dietaryIntolerances: string[];
  dietaryNotes: string;
  roomId?: string;
  checkedIn: boolean;
  transferredFromName?: string;
  transferCount: number;
  transferRequest?: TransferRequest | null;
  createdAt: string;
}

/** Billing participant record — ADMIN and owner ONLY (100% blocked for COACH) */
export interface EventParticipantBilling {
  participantId: string;
  eventId: string;
  userId?: string;
  agreedPriceCents: number;
  roomSupplementCents: number;
  depositPaidCents: number;
  balancePaidCents: number;
  refundedCents: number;
  balanceDueCents: number;
  paymentStatus: PaymentStatus;
  paymentTrack?: PaymentTrack;
  paymentMethod?: PaymentMethod;
  paymentReference?: string;
  balanceReminderSentAt?: string;
  transferredOut?: boolean;
}

export interface StudioEvent {
  id: string;
  kind: EventKind;
  isPublic: boolean;
  title: string;
  summary: string;
  description: string;
  coverImageUrl: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;   // YYYY-MM-DD
  startTime: string;
  endTime: string;
  nights: number;
  accountingMonth: string; // YYYY-MM
  status: EventStatus;
  minParticipants: number;
  maxParticipants: number | null; // null = configurable/open for Gallecs
  occupiedCount: number;
  confirmedCount: number;
  pendingVerificationCount: number;
  priceCents: number;
  depositCents: number;
  targetMinProfitCents: number;
  roomCostCents: number; // Sunday Indoor room cost
  includeTaxAndFees: boolean;
  ivaRate: number; // e.g. 0.21
  gatewayFeeRate: number; // e.g. 0.015
  gatewayFeeFixedCents: number; // e.g. 25
  collaboratorMode: 'NONE' | 'FIXED' | 'PERCENT';
  collaboratorValue: number; // cents if FIXED, 0..100 if PERCENT
  cofounderAccessEnabled?: boolean;
  cofounderEmail?: string;
  cofounderName?: string;
  organizersCount: number;
  houseId?: string;
  houseSnapshot?: RetreatHouse | null;
  location: StudioLocation;
  locationVisibility: 'PUBLIC' | 'ENROLLED_ONLY';
  canvaAsset?: EventCanvaAsset | null;
  assignedCoachIds: string[];
  coachNames: string[];
  rainAlertTriggered?: boolean;
  cancellationPolicy: 'NO_CANCELLATION' | 'NON_REFUNDABLE_DEPOSIT' | 'CUSTOM';
  rooms: EventRoomAssignment[];
  scheduleItems: EventScheduleItem[];
  expenses: EventExpense[];
  participants: EventParticipantOp[];
  participantBilling: Record<string, EventParticipantBilling>;
  createdAt: string;
}

export interface PaymentSubmission {
  id: string; // referenceCode
  referenceCode: string;
  userId?: string;
  studentName: string;
  studentPhoneE164: string;
  targetType:
    | 'SHALETA_MONTHLY'
    | 'SHALETA_DROP_IN'
    | 'SHALETA_FIFTH_WEEK'
    | 'SUNDAY_INDOOR'
    | 'SUNDAY_GALLECS'
    | 'RETREAT_DEPOSIT'
    | 'RETREAT_BALANCE'
    | 'ARTE_Y_ASANA_DEPOSIT'
    | 'ARTE_Y_ASANA_BALANCE';
  targetId: string;
  targetLabel: string;
  participantId?: string;
  accountingMonth: string;
  amountCents: number;
  track: PaymentTrack;
  method: PaymentMethod;
  status:
    | 'PENDING_VERIFICATION'
    | 'VERIFIED_PAID'
    | 'REJECTED'
    | 'REFUNDED'
    | 'CREDIT_ISSUED';
  whatsappReceiptSent: boolean;
  gatewayTxId?: string;
  createdAt: string;
  verifiedAt?: string;
}

export interface FinanceEntry {
  id: string;
  type: 'INCOME' | 'EXPENSE';
  module:
    | 'SHALETA'
    | 'RETREAT'
    | 'SUNDAY_INDOOR'
    | 'SUNDAY_GALLECS'
    | 'ARTE_Y_ASANA'
    | 'PRIVATE'
    | 'OVERHEAD';
  category: string;
  accountingMonth: string; // YYYY-MM
  accountingYear: number;
  amountCents: number;
  paymentStatus: 'PAID' | 'PENDING';
  paymentMethod?: PaymentMethod;
  isRecurring?: boolean;
  description: string;
  sourceId?: string;
  createdAt: string;
}

export interface ServiceInquiry {
  id: string;
  serviceType: 'PRIVATE_WORKSHOP' | 'PRIVATE_CLASS';
  requesterName: string;
  email: string;
  phoneE164: string;
  preferredDates: string;
  estimatedPax: number;
  locationPreference: string;
  message: string;
  status: 'NEW' | 'CONTACTED' | 'QUOTED' | 'CONFIRMED' | 'ARCHIVED';
  quotedAmountCents?: number;
  createdAt: string;
}

export interface GalleryItem {
  id: string;
  title: BilingualText;
  caption: BilingualText;
  category: 'SHALETA' | 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS' | 'RETREAT' | 'ARTE_Y_ASANA' | 'PRIVATE';
  imageUrl: string;
  published: boolean;
  sortOrder: number;
}

export interface AppNotification {
  id: string;
  recipientScope: 'ALL_STUDENTS' | 'STUDENT' | 'ADMIN' | 'COACH_GROUP';
  recipientId?: string;
  title: string;
  body: string;
  kind:
    | 'PAYMENT_REMINDER'
    | 'BALANCE_REMINDER'
    | 'GROUP_ANNOUNCEMENT'
    | 'PLAN_CHANGE_STATUS'
    | 'QUORUM_ALERT'
    | 'SYSTEM';
  senderRole: AppRole;
  senderName: string;
  read: boolean;
  createdAt: string;
}

export interface SundayVoucherCredit {
  id: string;
  studentId: string;
  studentName: string;
  originEventId: string;
  originEventTitle: string;
  amountCents: number;
  status: 'AVAILABLE' | 'REDEEMED';
  createdAt: string;
}

export interface ShaletaState {
  settings: StudioSettings;
  students: StudentRecord[];
  sessions: RegularSession[];
  houses: RetreatHouse[];
  events: StudioEvent[];
  paymentSubmissions: PaymentSubmission[];
  financeEntries: FinanceEntry[];
  inquiries: ServiceInquiry[];
  gallery: GalleryItem[];
  notifications: AppNotification[];
  vouchers: SundayVoucherCredit[];
}
