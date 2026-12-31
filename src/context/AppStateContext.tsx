import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, ADMIN_EMAIL } from '../firebase/client';
import {
  fetchPublicCatalog,
  fetchUserRoleAndProfile,
  loadAdminStateFromFirestore,
  saveFinanceEntryToFirestore,
  saveGalleryItemToFirestore,
  saveHouseToFirestore,
  saveInquiryToFirestore,
  saveNotificationToFirestore,
  savePaymentSubmissionToFirestore,
  saveRegisteredUserProfile,
  saveStudioSettingsToFirestore,
  seedFullStateToFirestore,
} from '../firebase/firestoreRepo';
import { signInWithEmail, signUpWithEmail } from '../firebase/auth';
import { createSeedState } from '../data/seedData';
import {
  getActiveSessionsInMonth,
  getYearTuesThurs,
  isLastMondayOfMonth,
} from '../domain/annualCalendar';
import { calculateEffectiveMonth, generatePaymentReference } from '../domain/quotaRules';
import {
  formatHumanDate,
  formatMonthYearLabel,
  weekdayCodeFromDateKey,
} from '../domain/dateUtils';
import type {
  AppNotification,
  AppRole,
  EventExpense,
  EventParticipantOp,
  EventRoomAssignment,
  EventScheduleItem,
  FinanceEntry,
  GalleryItem,
  PaymentMethod,
  PaymentSubmission,
  PaymentTrack,
  RegularSession,
  RetreatHouse,
  ServiceInquiry,
  ShaletaPlan,
  ShaletaState,
  StudioEvent,
  StudioSettings,
  StudentRecord,
  SundayVoucherCredit,
  Weekday,
} from '../types/domain';

function computeDurationHours(startTime: string, endTime: string): number {
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  if (
    !Number.isFinite(sh) ||
    !Number.isFinite(sm) ||
    !Number.isFinite(eh) ||
    !Number.isFinite(em)
  ) {
    return 1;
  }
  const diff = (eh * 60 + em - (sh * 60 + sm)) / 60;
  if (diff <= 0) return 1;
  return Math.round(diff * 100) / 100;
}

function paymentMethodLabel(method: PaymentMethod): string {
  if (method === 'BIZUM_P2P') return 'Bizum';
  if (method === 'CASH') return 'Efectivo';
  return 'Transferencia';
}

function syncAutoRoomCostEntry(
  sessions: RegularSession[],
  closures: string[],
  yearMonth: string,
  hourlyRoomCostCents: number,
  existingEntries: FinanceEntry[]
): FinanceEntry[] {
  const summary = getActiveSessionsInMonth(sessions, closures, yearMonth);
  const sourceId = `auto-room-${yearMonth}`;
  const amountCents = Math.round(summary.totalHours * hourlyRoomCostCents);
  const rateLabel =
    hourlyRoomCostCents % 100 === 0
      ? String(hourlyRoomCostCents / 100)
      : (hourlyRoomCostCents / 100).toFixed(2);
  const description = `Alquiler sala Shaleta (${summary.count} sesiones · ${summary.totalHours} h × ${rateLabel} €/h)`;
  const accountingYear = Number(yearMonth.slice(0, 4)) || new Date().getFullYear();

  const existing = existingEntries.find((f) => f.sourceId === sourceId);
  const withoutDupes = existingEntries.filter((f) => f.sourceId !== sourceId);

  const syncedEntry: FinanceEntry = existing
    ? {
        ...existing,
        type: 'EXPENSE',
        module: 'SHALETA',
        category: 'COSTES_SALA',
        accountingMonth: yearMonth,
        accountingYear,
        amountCents,
        sourceId,
        isRecurring: true,
        description,
      }
    : {
        id: `fin-auto-room-${yearMonth}`,
        type: 'EXPENSE',
        module: 'SHALETA',
        category: 'COSTES_SALA',
        accountingMonth: yearMonth,
        accountingYear,
        amountCents,
        paymentStatus: 'PENDING',
        isRecurring: true,
        description,
        sourceId,
        createdAt: new Date().toISOString(),
      };

  return [syncedEntry, ...withoutDupes];
}

function resolveCoachDisplayName(
  coachId: string | undefined,
  founderName: string,
  students: StudentRecord[]
): string {
  if (!coachId || coachId === 'admin-laura' || coachId === 'coach-laura') {
    return founderName;
  }
  if (coachId === 'coach-ina') {
    return 'Ina Morales';
  }
  const match = students.find((s) => s.id === coachId || s.uid === coachId);
  return match?.fullName || founderName;
}

function mergeFetchedProfile(
  students: StudentRecord[],
  profile: StudentRecord,
  uid: string
): { nextStudents: StudentRecord[]; activeId: string } {
  const idx = students.findIndex(
    (s) =>
      s.id === profile.id ||
      s.uid === uid ||
      (profile.email && s.email.toLowerCase() === profile.email.toLowerCase())
  );
  if (idx >= 0) {
    const existing = students[idx];
    const stableId = existing.id;
    const merged: StudentRecord = {
      ...existing,
      ...profile,
      id: stableId,
      uid,
      bookedSessionIds:
        existing.bookedSessionIds.length > 0
          ? existing.bookedSessionIds
          : profile.bookedSessionIds,
      monthlyPaymentMonth: existing.monthlyPaymentMonth || profile.monthlyPaymentMonth,
    };
    return {
      nextStudents: students.map((s, i) => (i === idx ? merged : s)),
      activeId: stableId,
    };
  }
  const inserted: StudentRecord = { ...profile, uid };
  return {
    nextStudents: [inserted, ...students],
    activeId: inserted.id,
  };
}

interface AppContextValue {
  state: ShaletaState;
  role: AppRole;
  setRole: (role: AppRole) => void;
  authUser: User | null;
  isAdminAuthenticated: boolean;
  firestoreSynced: boolean;
  activeStudentId: string;
  switchDemoStudent: (studentId: string) => void;
  activeStudent: StudentRecord;
  activeCoachId: string;
  lastWeekPreview: boolean;
  setLastWeekPreview: (v: boolean) => void;
  toast: (msg: string, tone?: 'calm' | 'success' | 'warning' | 'alert') => void;
  toastItem: { id: number; msg: string; tone: 'calm' | 'success' | 'warning' | 'alert' } | null;
  syncSeedToCloud: () => Promise<void>;

  // Real auth & account actions
  registerUserAccount: (args: {
    fullName: string;
    email: string;
    password: string;
    phoneE164: string;
    dietaryIntolerances: string[];
    dietaryNotes: string;
    injuries: string;
    medicalNotes: string;
    wantsShaleta: boolean;
    requestedPlan?: 'PLAN_1_DAY' | 'PLAN_2_DAYS';
    requestedDay?: Weekday;
  }) => Promise<{ ok: boolean; error?: string; role: AppRole }>;
  loginUserAccount: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; role?: AppRole }>;

  // Student / Public actions
  bookRegularSession: (sessionId: string, studentId?: string, isDropIn?: boolean) => void;
  notifySessionAbsence: (sessionId: string, studentId?: string) => void;
  requestPlanChange: (
    studentId: string,
    type: 'DOWNGRADE_2_TO_1' | 'CANCEL' | 'UPGRADE_1_TO_2',
    targetDays: Weekday[],
    reason: string
  ) => void;
  requestUpgradeToShaleta: (
    plan: 'PLAN_1_DAY' | 'PLAN_2_DAYS',
    fixedDay: Weekday,
    method: PaymentMethod
  ) => PaymentSubmission;
  updateStudentHealth: (
    studentId: string,
    patch: { injuries?: string; medicalNotes?: string; dietaryIntolerances?: string[]; dietaryNotes?: string }
  ) => void;
  updateStudentAvatar: (studentId: string, avatarUrl: string) => void;
  submitHybridPayment: (args: {
    targetType: PaymentSubmission['targetType'];
    targetId: string;
    targetLabel: string;
    amountCents: number;
    track: PaymentTrack;
    method: PaymentMethod;
    referenceCode?: string;
    whatsappSent?: boolean;
    gatewayTxId?: string;
    studentName?: string;
    studentPhone?: string;
    userId?: string;
    dietaryIntolerances?: string[];
    dietaryNotes?: string;
    roomId?: string;
    agreedPriceCents?: number;
    isBalancePayment?: boolean;
  }) => PaymentSubmission;
  toggleSundayInterest: (
    eventId: string,
    guestInfo?: { fullName: string; phoneE164: string; email?: string; dietaryIntolerances?: string[] }
  ) => void;
  notifySundayAbsenceNoRefund: (eventId: string, participantId: string) => void;
  requestSundayTransfer: (
    eventId: string,
    participantId: string,
    friendName: string,
    friendPhoneE164: string,
    friendDietaryNotes?: string
  ) => void;
  updateParticipantIntolerances: (
    eventId: string,
    participantId: string,
    intolerances: string[],
    notes: string
  ) => void;
  submitPrivateInquiry: (
    inquiry: Omit<ServiceInquiry, 'id' | 'status' | 'createdAt'>
  ) => void;

  // Coach + Admin actions
  toggleSessionCheckIn: (sessionId: string, bookingId: string) => void;
  markAllSessionPresent: (sessionId: string) => void;
  updateSessionPracticeNote: (sessionId: string, practiceNote: string) => void;
  completeRegularSession: (sessionId: string, practiceNote?: string) => void;
  generateNextMonthSessions: () => void;
  generateYearSessions: (year: number) => void;
  toggleHolidayDate: (dateKey: string) => void;
  addExtraRegularSession: (dateKey: string, startTime: string, endTime: string, coachId?: string) => void;
  updateSessionLogistics: (
    sessionId: string,
    patch: { coachId?: string; coachName?: string; extraMaterial?: string[]; notifyAttendees?: boolean }
  ) => void;
  rescheduleRegularSession: (
    sessionId: string,
    patch: { dateKey: string; startTime: string; endTime: string; notes: string; notifyAll: boolean }
  ) => void;
  cancelRegularSession: (sessionId: string, reason: string, notifyAll: boolean) => void;
  updateStudentProfile: (
    studentId: string,
    patch: { phoneE164?: string; dietaryIntolerances?: string[]; dietaryNotes?: string }
  ) => void;
  duplicateEvent: (eventId: string) => void;
  toggleEventCheckIn: (eventId: string, participantId: string) => void;
  sendNotification: (notif: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => void;
  markAllNotificationsRead: () => void;

  // Admin-only actions
  verifyPaymentSubmission: (refCode: string, approve: boolean) => void;
  markStudentPaidAdmin: (studentId: string, method: PaymentMethod) => void;
  approveOrOverridePlanChange: (studentId: string, effectiveMonth?: string, reject?: boolean) => void;
  addStudent: (student: Omit<StudentRecord, 'id' | 'createdAt' | 'bookedSessionIds' | 'extraDropInSessionIds' | 'sessionsUsedByWeekday'>) => void;
  updateStudentAdmin: (studentId: string, patch: Partial<StudentRecord>) => void;
  setUserRoleAdmin: (studentId: string, role: StudentRecord['role']) => void;
  setArteCofounderAccess: (eventId: string, enabled: boolean, email?: string, name?: string) => void;
  addDropInToSession: (sessionId: string, name: string, phone: string, injuryNote?: string, method?: PaymentMethod) => void;
  sendBatchPaymentReminders: () => number;
  triggerMondayAutoReminders: () => number;
  convertInquiryToStudent: (inquiryId: string) => void;
  upsertRetreatHouse: (house: RetreatHouse) => void;
  deleteRetreatHouse: (houseId: string) => void;
  upsertEvent: (evt: StudioEvent) => void;
  addParticipantToEventAdmin: (
    eventId: string,
    payload: {
      existingStudentId?: string;
      fullName: string;
      phoneE164: string;
      dietaryIntolerances?: string[];
      dietaryNotes?: string;
      injuries?: string;
      paymentMethod: PaymentMethod;
      paymentMode: 'PAID' | 'DEPOSIT' | 'PENDING' | 'INTERESTED';
      amountCents?: number;
    }
  ) => void;
  requestSundayMandatoryPayment: (eventId: string) => void;
  cancelSundayWithRefunds: (eventId: string) => void;
  createMonthlySundayPoll: (args: {
    yearMonth: string;
    sundayConfigs: {
      dateKey: string;
      kind: 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS';
      enabled: boolean;
      title?: string;
      startTime?: string;
      endTime?: string;
      priceCents?: number;
    }[];
    notifyStudents?: boolean;
  }) => number;
  updateEventFinancialsConfig: (
    eventId: string,
    patch: Partial<Pick<StudioEvent, 'priceCents' | 'depositCents' | 'targetMinProfitCents' | 'roomCostCents' | 'includeTaxAndFees' | 'collaboratorMode' | 'collaboratorValue' | 'organizersCount' | 'houseSnapshot' | 'houseId' | 'nights' | 'maxParticipants' | 'minParticipants' | 'location' | 'locationVisibility' | 'canvaAsset' | 'rainAlertTriggered' | 'isPublic'>>
  ) => void;
  upsertEventExpense: (eventId: string, expense: EventExpense) => void;
  deleteEventExpense: (eventId: string, expenseId: string) => void;
  toggleEventExpensePaid: (eventId: string, expenseId: string) => void;
  assignParticipantRoom: (eventId: string, participantId: string, roomId: string) => void;
  markParticipantBalancePaid: (eventId: string, participantId: string, method?: PaymentMethod) => void;
  upsertScheduleItem: (eventId: string, item: EventScheduleItem) => void;
  deleteScheduleItem: (eventId: string, itemId: string) => void;
  transferSundaySpotAdmin: (
    eventId: string,
    oldParticipantId: string,
    friendName: string,
    friendPhoneE164: string,
    friendDietaryNotes?: string
  ) => void;
  cancelSundayEventAdmin: (eventId: string, resolution: 'REFUND' | 'VOUCHER') => void;
  updateInquiryStatus: (inquiryId: string, status: ServiceInquiry['status'], quotedAmountCents?: number) => void;
  addFinanceEntry: (entry: Omit<FinanceEntry, 'id' | 'createdAt'>) => void;
  toggleFinanceEntryPaid: (entryId: string) => void;
  deleteFinanceEntry: (entryId: string) => void;
  updateStudioSettings: (settings: StudioSettings) => void;
  upsertGalleryItem: (item: GalleryItem) => void;
  deleteGalleryItem: (id: string) => void;
}

const AppStateContext = createContext<AppContextValue | null>(null);

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [state, setState] = useState<ShaletaState>(() => createSeedState());
  const [role, setRole] = useState<AppRole>('VISITOR');
  const [activeStudentId, setActiveStudentId] = useState<string>('stu-anna');
  const [activeCoachId, setActiveCoachId] = useState<string>('coach-ina');
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [firestoreSynced, setFirestoreSynced] = useState(false);
  const [lastWeekPreview, setLastWeekPreview] = useState(true); // enables demo preview of last-week reminder banner
  const autoReminderFiredRef = useRef<string | null>(null);
  const studentsRef = useRef<StudentRecord[]>(state.students);
  studentsRef.current = state.students;
  const [toastItem, setToastItem] = useState<{
    id: number;
    msg: string;
    tone: 'calm' | 'success' | 'warning' | 'alert';
  } | null>(null);

  const isAdminAuthenticated =
    Boolean(authUser) && authUser?.email === ADMIN_EMAIL && Boolean(authUser?.emailVerified);

  const switchDemoStudent = useCallback((studentId: string) => {
    setActiveStudentId(studentId);
  }, []);

  const toast = useCallback(
    (msg: string, tone: 'calm' | 'success' | 'warning' | 'alert' = 'calm') => {
      const id = Date.now() + Math.floor(Math.random() * 100);
      setToastItem({ id, msg, tone });
      window.setTimeout(() => {
        setToastItem((curr) => (curr?.id === id ? null : curr));
      }, 3400);
    },
    []
  );

  // Sync Firebase auth and load Firestore catalog/admin state when available
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setAuthUser(user);
      if (user && user.email === ADMIN_EMAIL && user.emailVerified) {
        try {
          const loaded = await loadAdminStateFromFirestore();
          if (loaded.events && loaded.events.length > 0) {
            setState((prev) => ({
              ...prev,
              ...loaded,
              settings: loaded.settings ?? prev.settings,
              gallery: loaded.gallery && loaded.gallery.length > 0 ? loaded.gallery : prev.gallery,
            }));
            setFirestoreSynced(true);
          } else {
            // First sign-in on brand new DB -> auto-seed shaleta-db with initial data
            const seed = createSeedState();
            await seedFullStateToFirestore(seed, user.uid);
            setState(seed);
            setFirestoreSynced(true);
          }
        } catch (e) {
          console.warn('Firestore initial load skipped:', e);
        }
      } else {
        if (user) {
          const matchLocalStudent = () => {
            if (!user.email) return;
            const lowerEmail = user.email.toLowerCase();
            const localMatch = studentsRef.current.find(
              (s) => s.email.toLowerCase() === lowerEmail
            );
            if (localMatch) {
              if (localMatch.role === 'COACH') {
                setActiveCoachId(localMatch.id);
              } else {
                setActiveStudentId(localMatch.id);
              }
            }
          };
          try {
            const fetched = await fetchUserRoleAndProfile(user.uid);
            if (fetched?.profile) {
              const profile = fetched.profile;
              const { activeId } = mergeFetchedProfile(studentsRef.current, profile, user.uid);
              setState((prev) => ({
                ...prev,
                students: mergeFetchedProfile(prev.students, profile, user.uid).nextStudents,
              }));
              if (fetched.role === 'STUDENT' || fetched.role === 'COFOUNDER') {
                setActiveStudentId(activeId);
              } else if (fetched.role === 'COACH') {
                setActiveCoachId(user.uid);
              }
            } else {
              matchLocalStudent();
            }
          } catch (e) {
            console.warn('User profile load skipped (offline/demo safe):', e);
            matchLocalStudent();
          }
        }

        // Load public catalog when non-admin or signed out (non-blocking fallback to seed)
        try {
          const pub = await fetchPublicCatalog();
          if (pub.events.length > 0) {
            setState((prev) => ({
              ...prev,
              settings: pub.settings ?? prev.settings,
              gallery: pub.gallery.length > 0 ? pub.gallery : prev.gallery,
            }));
            setFirestoreSynced(true);
          }
        } catch {
          // stay on in-memory catalog gracefully before rules/seed are active
        }
      }
    });
    return () => unsub();
  }, []);

  const syncSeedToCloud = useCallback(async () => {
    if (!authUser || authUser.email !== ADMIN_EMAIL) {
      toast('Inicia sesión con Google (cuenta Laura/Admin) para sincronizar con la nube.', 'warning');
      return;
    }
    await seedFullStateToFirestore(state, authUser.uid);
    setFirestoreSynced(true);
    toast('Datos de Shaleta sincronizados en la nube.', 'success');
  }, [authUser, state, toast]);

  const activeStudent = useMemo(() => {
    return state.students.find((s) => s.id === activeStudentId) ?? state.students[0];
  }, [state.students, activeStudentId]);

  const registerUserAccount = useCallback(
    async (args: {
      fullName: string;
      email: string;
      password: string;
      phoneE164: string;
      dietaryIntolerances: string[];
      dietaryNotes: string;
      injuries: string;
      medicalNotes: string;
      wantsShaleta: boolean;
      requestedPlan?: 'PLAN_1_DAY' | 'PLAN_2_DAYS';
      requestedDay?: Weekday;
    }): Promise<{ ok: boolean; error?: string; role: AppRole }> => {
      const cleanName = args.fullName.trim();
      const cleanEmail = args.email.trim().toLowerCase();
      const cleanPhone = args.phoneE164.trim();

      if (!cleanName) {
        return { ok: false, error: 'Introduce tu nombre completo.', role: 'VISITOR' };
      }
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        return { ok: false, error: 'Introduce un correo electrónico válido.', role: 'VISITOR' };
      }
      if (args.password.length < 6) {
        return {
          ok: false,
          error: 'La contraseña debe tener al menos 6 caracteres.',
          role: 'VISITOR',
        };
      }
      if (!cleanPhone || cleanPhone.replace(/\D/g, '').length < 7) {
        return { ok: false, error: 'Introduce un número de WhatsApp válido.', role: 'VISITOR' };
      }

      const authRes = await signUpWithEmail(cleanEmail, args.password, cleanName);
      if (!authRes.user && authRes.errorMessage) {
        const msg = authRes.errorMessage;
        const isPreviewFallback =
          msg.includes('no está habilitado') || msg.includes('No hay conexión');
        if (!isPreviewFallback) {
          return { ok: false, error: msg, role: 'VISITOR' };
        }
        // Check duplicate email in local demo state when auth falls back
        if (state.students.some((s) => s.email.toLowerCase() === cleanEmail)) {
          return {
            ok: false,
            error: 'Ya existe una cuenta registrada con este correo electrónico.',
            role: 'VISITOR',
          };
        }
      }

      const now = new Date();
      const nowIso = now.toISOString();
      const ym = nowIso.slice(0, 7);
      const studentId = authRes.user?.uid ?? `stu-${Date.now()}`;
      const requestedPlan: 'PLAN_1_DAY' | 'PLAN_2_DAYS' | undefined = args.wantsShaleta
        ? (args.requestedPlan ?? 'PLAN_1_DAY')
        : undefined;
      const requestedDays: Weekday[] | undefined = args.wantsShaleta
        ? requestedPlan === 'PLAN_2_DAYS'
          ? ['TUE', 'THU']
          : [args.requestedDay ?? 'TUE']
        : undefined;

      // Always plan: 'NONE' initially and NEVER isAlternate on self-registration
      const baseStudent: StudentRecord = {
        id: studentId,
        ...(authRes.user?.uid ? { uid: authRes.user.uid } : {}),
        fullName: cleanName,
        email: cleanEmail,
        phoneE164: cleanPhone,
        role: 'STUDENT',
        plan: 'NONE',
        assignedDays: [],
        ...(requestedPlan ? { requestedPlan } : {}),
        ...(requestedDays ? { requestedDays } : {}),
        monthlyPriceCents: 0,
        monthlyPaymentStatus: 'UPCOMING',
        monthlyPaymentMonth: '',
        sessionsUsedByWeekday: { TUE: 0, THU: 0 },
        bookedSessionIds: [],
        extraDropInSessionIds: [],
        pendingChange: null,
        injuries: args.injuries.trim(),
        medicalNotes: args.medicalNotes.trim(),
        dietaryIntolerances: args.dietaryIntolerances,
        dietaryNotes: args.dietaryNotes.trim(),
        adminNotes: '',
        active: true,
        createdAt: nowIso,
      };

      if (authRes.user) {
        try {
          await saveRegisteredUserProfile(authRes.user.uid, baseStudent);
        } catch (e) {
          console.warn('Firestore profile save skipped (demo/rules fallback):', e);
        }
      }

      const localStudent: StudentRecord = {
        ...baseStudent,
        monthlyPaymentStatus: args.wantsShaleta ? 'PENDING_VERIFICATION' : 'UPCOMING',
        monthlyPaymentMonth: ym,
      };

      let pendingSub: PaymentSubmission | null = null;
      let inquiryForLaura: ServiceInquiry | null = null;
      let adminNotif: AppNotification | null = null;

      if (args.wantsShaleta && requestedPlan && requestedDays) {
        const refCode = generatePaymentReference('SHALE', cleanName);
        const amountCents =
          requestedPlan === 'PLAN_2_DAYS'
            ? state.settings.pricing.plan2DaysCents
            : state.settings.pricing.plan1DayCents;
        const planText =
          requestedPlan === 'PLAN_2_DAYS'
            ? '2 días/semana (Martes y Jueves)'
            : `1 día/semana (${requestedDays[0] === 'THU' ? 'Jueves' : 'Martes'})`;

        pendingSub = {
          id: refCode,
          referenceCode: refCode,
          userId: studentId,
          studentName: cleanName,
          studentPhoneE164: cleanPhone,
          targetType: 'SHALETA_MONTHLY',
          targetId: studentId,
          targetLabel: `Alta Shaleta · ${planText}`,
          accountingMonth: ym,
          amountCents,
          track: 'MANUAL_ASSISTED',
          method: 'CASH',
          status: 'PENDING_VERIFICATION',
          whatsappReceiptSent: false,
          createdAt: nowIso,
        };

        inquiryForLaura = {
          id: `inq-reg-${Date.now()}`,
          serviceType: 'PRIVATE_CLASS',
          requesterName: cleanName,
          email: cleanEmail,
          phoneE164: cleanPhone,
          preferredDates: planText,
          estimatedPax: 1,
          locationPreference: 'Shaleta · Mollet',
          message: `Nueva alta solicitando plaza en Shaleta (${planText}). Concepto pendiente: ${refCode}.`,
          status: 'NEW',
          createdAt: nowIso,
        };

        adminNotif = {
          id: `not-reg-${Date.now()}`,
          recipientScope: 'ADMIN',
          title: 'Nueva solicitud de plaza Shaleta',
          body: `${cleanName} se ha registrado y solicita ${planText}. Confirma el pago (${refCode}) para activar su tarifa.`,
          kind: 'PLAN_CHANGE_STATUS',
          senderRole: 'STUDENT',
          senderName: cleanName,
          read: false,
          createdAt: nowIso,
        };
      }

      setState((prev) => ({
        ...prev,
        students: [
          localStudent,
          ...prev.students.filter(
            (s) => s.id !== localStudent.id && s.email.toLowerCase() !== cleanEmail
          ),
        ],
        paymentSubmissions: pendingSub
          ? [pendingSub, ...prev.paymentSubmissions]
          : prev.paymentSubmissions,
        inquiries: inquiryForLaura ? [inquiryForLaura, ...prev.inquiries] : prev.inquiries,
        notifications: adminNotif ? [adminNotif, ...prev.notifications] : prev.notifications,
      }));

      if (inquiryForLaura) {
        saveInquiryToFirestore(inquiryForLaura).catch(() => {});
      }
      if (pendingSub && authRes.user) {
        savePaymentSubmissionToFirestore(pendingSub).catch(() => {});
      }

      setActiveStudentId(studentId);
      setRole('STUDENT');
      toast(
        args.wantsShaleta
          ? 'Cuenta creada. Laura revisará tu solicitud de plaza en Shaleta.'
          : '¡Te damos la bienvenida a Shaleta! Ya puedes explorar retiros, domingos y talleres.',
        'success'
      );

      return { ok: true, role: 'STUDENT' };
    },
    [state.settings.pricing, state.students, toast]
  );

  const loginUserAccount = useCallback(
    async (
      email: string,
      password: string
    ): Promise<{ ok: boolean; error?: string; role?: AppRole }> => {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !password) {
        return { ok: false, error: 'Introduce tu correo electrónico y tu contraseña.' };
      }

      const authRes = await signInWithEmail(cleanEmail, password);
      if (authRes.user) {
        if (authRes.user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) {
          setRole('ADMIN');
          toast('Hola, Laura.', 'success');
          return { ok: true, role: 'ADMIN' };
        }

        try {
          const fetched = await fetchUserRoleAndProfile(authRes.user.uid);
          if (fetched) {
            if (fetched.profile) {
              const profile = fetched.profile;
              const { activeId } = mergeFetchedProfile(studentsRef.current, profile, authRes.user.uid);
              setState((prev) => ({
                ...prev,
                students: mergeFetchedProfile(prev.students, profile, authRes.user!.uid).nextStudents,
              }));
              if (fetched.role === 'STUDENT' || fetched.role === 'COFOUNDER') {
                setActiveStudentId(activeId);
              }
              if (fetched.role === 'COACH') {
                setActiveCoachId(authRes.user.uid);
              }
              const nextRole: AppRole = fetched.role;
              setRole(nextRole);
              toast(`Te damos la bienvenida, ${fetched.fullName || authRes.user.displayName || 'Shaleta'}.`, 'success');
              return { ok: true, role: nextRole };
            }
            const localMatchByEmail = state.students.find((s) => s.email.toLowerCase() === cleanEmail);
            if (localMatchByEmail) {
              if (localMatchByEmail.role === 'COACH') {
                setActiveCoachId(localMatchByEmail.id);
              } else {
                setActiveStudentId(localMatchByEmail.id);
              }
              setRole(localMatchByEmail.role);
              toast(`Te damos la bienvenida, ${localMatchByEmail.fullName}.`, 'success');
              return { ok: true, role: localMatchByEmail.role };
            }
            if (fetched.role === 'COACH') {
              setActiveCoachId(authRes.user.uid);
            }
            const nextRole: AppRole = fetched.role;
            setRole(nextRole);
            toast(`Te damos la bienvenida, ${fetched.fullName || authRes.user.displayName || 'Shaleta'}.`, 'success');
            return { ok: true, role: nextRole };
          }
        } catch (e) {
          console.warn('fetchUserRoleAndProfile skipped:', e);
        }

        // Fallback to local state email lookup
        const localMatch = state.students.find((s) => s.email.toLowerCase() === cleanEmail);
        if (localMatch) {
          if (localMatch.role === 'COACH') {
            setActiveCoachId(localMatch.id);
          } else {
            setActiveStudentId(localMatch.id);
          }
          setRole(localMatch.role);
          toast(`Te damos la bienvenida, ${localMatch.fullName}.`, 'success');
          return { ok: true, role: localMatch.role };
        }

        // Unknown authenticated user: create isolated profile record so a stale demo studentId never leaks
        const nowIso = new Date().toISOString();
        const fallbackStudent: StudentRecord = {
          id: authRes.user.uid,
          uid: authRes.user.uid,
          fullName: authRes.user.displayName || cleanEmail.split('@')[0],
          email: cleanEmail,
          phoneE164: '',
          role: 'STUDENT',
          plan: 'NONE',
          assignedDays: [],
          monthlyPriceCents: 0,
          monthlyPaymentStatus: 'UPCOMING',
          monthlyPaymentMonth: nowIso.slice(0, 7),
          sessionsUsedByWeekday: { TUE: 0, THU: 0 },
          bookedSessionIds: [],
          extraDropInSessionIds: [],
          pendingChange: null,
          injuries: '',
          medicalNotes: '',
          dietaryIntolerances: [],
          dietaryNotes: '',
          adminNotes: '',
          active: true,
          createdAt: nowIso,
        };
        setState((prev) => ({
          ...prev,
          students: [
            fallbackStudent,
            ...prev.students.filter((s) => s.id !== fallbackStudent.id),
          ],
        }));
        setActiveStudentId(authRes.user.uid);
        setRole('STUDENT');
        toast(`Te damos la bienvenida, ${fallbackStudent.fullName}.`, 'success');
        return { ok: true, role: 'STUDENT' };
      }

      const msg = authRes.errorMessage || 'No se pudo iniciar sesión.';
      const isPreviewFallback =
        msg.includes('no está habilitado') || msg.includes('No hay conexión');
      if (isPreviewFallback) {
        const localMatch = state.students.find((s) => s.email.toLowerCase() === cleanEmail);
        if (localMatch) {
          if (localMatch.role === 'COACH') {
            setActiveCoachId(localMatch.id);
          } else {
            setActiveStudentId(localMatch.id);
          }
          setRole(localMatch.role);
          toast(`Acceso local · ${localMatch.fullName}`, 'success');
          return { ok: true, role: localMatch.role };
        }
      }
      return { ok: false, error: msg };
    },
    [state.students, toast]
  );

  // --- Student / Public mutations ---
  const bookRegularSession = useCallback(
    (sessionId: string, studentId?: string, isDropIn = false) => {
      const targetId = studentId ?? activeStudent.id;
      setState((prev) => {
        const student = prev.students.find((s) => s.id === targetId);
        const session = prev.sessions.find((s) => s.id === sessionId);
        if (!student || !session) return prev;
        if (session.occupiedCount >= session.capacity) {
          toast('Aforo completo (14/14).', 'warning');
          return prev;
        }
        const newBooking = {
          id: `${sessionId}_${targetId}_${Date.now()}`,
          sessionId,
          studentId: student.id,
          studentName: student.fullName,
          bookingType: isDropIn ? ('DROP_IN' as const) : student.plan,
          status: 'CONFIRMED' as const,
          hasInjuryAlert: Boolean(student.injuries),
          injurySafetyNote: student.injuries,
          quotaConsumed: !isDropIn,
          isFifthWeekDropIn: isDropIn,
          createdAt: new Date().toISOString(),
        };

        return {
          ...prev,
          sessions: prev.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  occupiedCount: s.occupiedCount + 1,
                  confirmedCount: s.confirmedCount + 1,
                  bookings: [...s.bookings, newBooking],
                }
              : s
          ),
          students: prev.students.map((st) => {
            if (st.id !== targetId) return st;
            if (isDropIn) {
              return {
                ...st,
                extraDropInSessionIds: [...st.extraDropInSessionIds, sessionId],
              };
            }
            return {
              ...st,
              sessionsUsedByWeekday: {
                ...st.sessionsUsedByWeekday,
                [session.dayOfWeek]: (st.sessionsUsedByWeekday[session.dayOfWeek] || 0) + 1,
              },
              bookedSessionIds: [...st.bookedSessionIds, sessionId],
            };
          }),
        };
      });
      toast('Plaza reservada correctamente.', 'success');
    },
    [activeStudent.id, toast]
  );

  const notifySessionAbsence = useCallback(
    (sessionId: string, studentId?: string) => {
      const targetId = studentId ?? activeStudent.id;
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) => {
          if (s.id !== sessionId) return s;
          let freed = 0;
          const bookings = s.bookings.map((b) => {
            if (b.studentId === targetId && b.status === 'CONFIRMED') {
              freed = 1;
              return { ...b, status: 'ABSENCE_NOTIFIED' as const };
            }
            return b;
          });
          // IMPORTANT: NO recovery — student's usedByWeekday is NOT decremented!
          return {
            ...s,
            occupiedCount: Math.max(0, s.occupiedCount - freed),
            confirmedCount: Math.max(0, s.confirmedCount - freed),
            bookings,
          };
        }),
      }));
      toast('Ausencia registrada. Las clases perdidas no se reembolsan ni se recuperan.', 'calm');
    },
    [activeStudent.id, toast]
  );

  const requestPlanChange = useCallback(
    (
      studentId: string,
      type: 'DOWNGRADE_2_TO_1' | 'CANCEL' | 'UPGRADE_1_TO_2',
      targetDays: Weekday[],
      reason: string
    ) => {
      const { effectiveMonth } = calculateEffectiveMonth(new Date());
      const targetPlan: ShaletaPlan =
        type === 'CANCEL' ? 'NONE' : type === 'DOWNGRADE_2_TO_1' ? 'PLAN_1_DAY' : 'PLAN_2_DAYS';
      const now = new Date();
      const upgradeEff = `${now.getFullYear()}-${String(now.getMonth() + 2 > 12 ? 1 : now.getMonth() + 2).padStart(2, '0')}`;

      setState((prev) => ({
        ...prev,
        students: prev.students.map((st) =>
          st.id === studentId
            ? {
                ...st,
                pendingChange: {
                  type,
                  targetPlan,
                  targetDays,
                  requestedAt: new Date().toISOString().slice(0, 10),
                  effectiveMonth: type === 'UPGRADE_1_TO_2' ? upgradeEff : effectiveMonth,
                  reason,
                },
              }
            : st
        ),
        notifications: [
          {
            id: `not-${Date.now()}`,
            recipientScope: 'ADMIN',
            title: type === 'CANCEL' ? 'Solicitud de baja recibida' : 'Solicitud de cambio de tarifa',
            body: `Trámite con 1 mes de antelación (${type === 'UPGRADE_1_TO_2' ? upgradeEff : effectiveMonth}).`,
            kind: 'PLAN_CHANGE_STATUS',
            senderRole: 'STUDENT',
            senderName: prev.students.find((s) => s.id === studentId)?.fullName ?? 'Miembro',
            read: false,
            createdAt: new Date().toISOString(),
          },
          ...prev.notifications,
        ],
      }));
      toast('Solicitud enviada con aviso de 1 mes natural completo.', 'success');
    },
    [toast]
  );

  const requestUpgradeToShaleta = useCallback(
    (plan: 'PLAN_1_DAY' | 'PLAN_2_DAYS', fixedDay: Weekday, method: PaymentMethod): PaymentSubmission => {
      const safeMethod: PaymentMethod = 'CASH';
      const requestedDays: Weekday[] = plan === 'PLAN_2_DAYS' ? ['TUE', 'THU'] : [fixedDay];
      const amountCents =
        plan === 'PLAN_2_DAYS'
          ? state.settings.pricing.plan2DaysCents
          : state.settings.pricing.plan1DayCents;
      const planLabel =
        plan === 'PLAN_2_DAYS'
          ? 'Tarifa Shaleta 2 días/semana (Martes y Jueves)'
          : `Tarifa Shaleta 1 día/semana (${fixedDay === 'THU' ? 'Jueves' : 'Martes'})`;
      const refCode = generatePaymentReference('SHALE', activeStudent.fullName);
      const nowIso = new Date().toISOString();
      const ym = nowIso.slice(0, 7);

      const submission: PaymentSubmission = {
        id: refCode,
        referenceCode: refCode,
        userId: activeStudent.id,
        studentName: activeStudent.fullName,
        studentPhoneE164: activeStudent.phoneE164,
        targetType: 'SHALETA_MONTHLY',
        targetId: activeStudent.id,
        targetLabel: planLabel,
        accountingMonth: ym,
        amountCents,
        track: 'MANUAL_ASSISTED',
        method: safeMethod,
        status: 'PENDING_VERIFICATION',
        whatsappReceiptSent: false,
        createdAt: nowIso,
      };

      setState((prev) => ({
        ...prev,
        students: prev.students.map((st) =>
          st.id === activeStudent.id
            ? {
                ...st,
                requestedPlan: plan,
                requestedDays,
                monthlyPaymentStatus: 'PENDING_VERIFICATION',
              }
            : st
        ),
        paymentSubmissions: [submission, ...prev.paymentSubmissions],
        notifications: [
          {
            id: `not-upg-${Date.now()}`,
            recipientScope: 'ADMIN',
            title: 'Solicitud de alta en Shaleta',
            body: `${activeStudent.fullName} solicita ${planLabel} vía ${paymentMethodLabel(safeMethod)} (${refCode}).`,
            kind: 'PLAN_CHANGE_STATUS',
            senderRole: 'STUDENT',
            senderName: activeStudent.fullName,
            read: false,
            createdAt: nowIso,
          },
          ...prev.notifications,
        ],
      }));

      if (isAdminAuthenticated) savePaymentSubmissionToFirestore(submission).catch(() => {});
      toast('Solicitud enviada. Laura activará tu tarifa Shaleta al validar el pago.', 'success');
      return submission;
    },
    [activeStudent, isAdminAuthenticated, state.settings.pricing, toast]
  );

  const updateStudentHealth = useCallback(
    (
      studentId: string,
      patch: { injuries?: string; medicalNotes?: string; dietaryIntolerances?: string[]; dietaryNotes?: string }
    ) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, ...patch } : s)),
        sessions: prev.sessions.map((sess) => ({
          ...sess,
          bookings: sess.bookings.map((b) =>
            b.studentId === studentId && patch.injuries !== undefined
              ? { ...b, hasInjuryAlert: Boolean(patch.injuries), injurySafetyNote: patch.injuries }
              : b
          ),
        })),
      }));
      toast('Ficha de bienestar actualizada.', 'success');
    },
    [toast]
  );

  const updateStudentAvatar = useCallback(
    (studentId: string, avatarUrl: string) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === studentId ? { ...s, avatarUrl: avatarUrl || undefined } : s
        ),
      }));
      toast(avatarUrl ? 'Foto de perfil actualizada.' : 'Foto de perfil eliminada.', 'success');
    },
    [toast]
  );

  const submitHybridPayment = useCallback(
    (args: {
      targetType: PaymentSubmission['targetType'];
      targetId: string;
      targetLabel: string;
      amountCents: number;
      track: PaymentTrack;
      method: PaymentMethod;
      referenceCode?: string;
      whatsappSent?: boolean;
      gatewayTxId?: string;
      studentName?: string;
      studentPhone?: string;
      userId?: string;
      dietaryIntolerances?: string[];
      dietaryNotes?: string;
      roomId?: string;
      agreedPriceCents?: number;
      isBalancePayment?: boolean;
    }): PaymentSubmission => {
      const refCode =
        args.referenceCode ||
        generatePaymentReference(args.targetType.slice(0, 5), args.studentName || activeStudent.fullName);
      const isInstant = false; // Direct P2P Bizum / Cash / Bank Transfer always wait for Laura's validation
      const nowIso = new Date().toISOString();
      const ym = nowIso.slice(0, 7);
      const effectiveUserId = args.userId ?? (role === 'VISITOR' ? undefined : activeStudent.id);

      const isShaletaTarget =
        args.targetType === 'SHALETA_MONTHLY' ||
        args.targetType === 'SHALETA_DROP_IN' ||
        args.targetType === 'SHALETA_FIFTH_WEEK';
      const effectiveMethod: PaymentMethod =
        isShaletaTarget && role !== 'ADMIN' ? 'CASH' : args.method;

      const submission: PaymentSubmission = {
        id: refCode,
        referenceCode: refCode,
        userId: effectiveUserId,
        studentName: args.studentName ?? activeStudent.fullName,
        studentPhoneE164: args.studentPhone ?? activeStudent.phoneE164,
        targetType: args.targetType,
        targetId: args.targetId,
        targetLabel: args.targetLabel,
        accountingMonth: ym,
        amountCents: args.amountCents,
        track: 'MANUAL_ASSISTED',
        method: effectiveMethod,
        status: 'PENDING_VERIFICATION',
        whatsappReceiptSent: Boolean(args.whatsappSent),
        gatewayTxId: args.gatewayTxId,
        createdAt: nowIso,
      };

      setState((prev) => {
        let nextSessions = prev.sessions;
        let nextEvents = prev.events;
        let nextStudents = prev.students;
        const nextFinance = prev.financeEntries;
        const targetStudent = effectiveUserId
          ? prev.students.find((s) => s.id === effectiveUserId)
          : undefined;

        // If 5th-week / drop-in booking
        if (args.targetType === 'SHALETA_FIFTH_WEEK' || args.targetType === 'SHALETA_DROP_IN') {
          const targetSid = effectiveUserId ?? `guest-${Date.now()}`;
          nextSessions = prev.sessions.map((s) => {
            if (s.id !== args.targetId) return s;
            const b = {
              id: `${s.id}_${targetSid}_${Date.now()}`,
              sessionId: s.id,
              studentId: targetSid,
              studentName: submission.studentName,
              bookingType: 'DROP_IN' as const,
              status: isInstant ? ('CONFIRMED' as const) : ('PENDING_VERIFICATION' as const),
              hasInjuryAlert: Boolean(targetStudent?.injuries),
              injurySafetyNote: targetStudent?.injuries ?? '',
              quotaConsumed: false,
              isFifthWeekDropIn: args.targetType === 'SHALETA_FIFTH_WEEK',
              paymentReference: refCode,
              createdAt: nowIso,
            };
            return {
              ...s,
              occupiedCount: s.occupiedCount + 1,
              confirmedCount: s.confirmedCount + (isInstant ? 1 : 0),
              pendingVerificationCount: s.pendingVerificationCount + (isInstant ? 0 : 1),
              bookings: [...s.bookings, b],
            };
          });
        }

        // If Shaleta monthly fee
        if (args.targetType === 'SHALETA_MONTHLY' && effectiveUserId) {
          nextStudents = prev.students.map((st) =>
            st.id === effectiveUserId
              ? { ...st, monthlyPaymentStatus: isInstant ? 'PAID' : 'PENDING_VERIFICATION' }
              : st
          );
        }

        // If Event deposit / balance / Sunday
        if (
          args.targetType === 'SUNDAY_INDOOR' ||
          args.targetType === 'SUNDAY_GALLECS' ||
          args.targetType === 'RETREAT_DEPOSIT' ||
          args.targetType === 'RETREAT_BALANCE' ||
          args.targetType === 'ARTE_Y_ASANA_DEPOSIT' ||
          args.targetType === 'ARTE_Y_ASANA_BALANCE'
        ) {
          nextEvents = prev.events.map((evt) => {
            if (evt.id !== args.targetId) return evt;
            const existingP = evt.participants.find(
              (p) =>
                (effectiveUserId && p.userId === effectiveUserId) ||
                (!effectiveUserId && p.phoneE164 && p.phoneE164 === submission.studentPhoneE164)
            );

            if (args.isBalancePayment && existingP) {
              const prevB = evt.participantBilling[existingP.id];
              if (!prevB) return evt;
              return {
                ...evt,
                participantBilling: {
                  ...evt.participantBilling,
                  [existingP.id]: {
                    ...prevB,
                    paymentStatus: 'PENDING_VERIFICATION' as const,
                    paymentMethod: args.method,
                    paymentReference: refCode,
                  },
                },
              };
            }

            if (existingP && existingP.rosterStatus === 'INTERESTED') {
              const totalAgreed = args.agreedPriceCents ?? evt.priceCents;
              const prevB = evt.participantBilling[existingP.id];
              const updatedB = {
                participantId: existingP.id,
                eventId: evt.id,
                userId: existingP.userId,
                agreedPriceCents: prevB?.agreedPriceCents ?? totalAgreed,
                roomSupplementCents: prevB?.roomSupplementCents ?? 0,
                depositPaidCents: prevB?.depositPaidCents ?? 0,
                balancePaidCents: prevB?.balancePaidCents ?? 0,
                refundedCents: prevB?.refundedCents ?? 0,
                balanceDueCents: prevB?.agreedPriceCents ?? totalAgreed,
                paymentStatus: 'PENDING_VERIFICATION' as const,
                paymentTrack: 'MANUAL_ASSISTED' as const,
                paymentMethod: args.method,
                paymentReference: refCode,
              };
              return {
                ...evt,
                occupiedCount: evt.occupiedCount + 1,
                pendingVerificationCount: evt.pendingVerificationCount + 1,
                participants: evt.participants.map((p) =>
                  p.id === existingP.id
                    ? {
                        ...p,
                        fullName: submission.studentName,
                        phoneE164: submission.studentPhoneE164,
                        rosterStatus: 'PENDING_VERIFICATION' as const,
                      }
                    : p
                ),
                participantBilling: { ...evt.participantBilling, [existingP.id]: updatedB },
              };
            }

            if (existingP) return evt;

            const pid = `p-${Date.now()}`;
            const totalAgreed = args.agreedPriceCents ?? evt.priceCents;
            const newP: EventParticipantOp = {
              id: pid,
              eventId: evt.id,
              userId: effectiveUserId,
              fullName: submission.studentName,
              phoneE164: submission.studentPhoneE164,
              rosterStatus: 'PENDING_VERIFICATION',
              hasInjuryAlert: Boolean(targetStudent?.injuries),
              injurySafetyNote: targetStudent?.injuries ?? '',
              dietaryIntolerances: args.dietaryIntolerances ?? targetStudent?.dietaryIntolerances ?? [],
              dietaryNotes: args.dietaryNotes ?? '',
              roomId: args.roomId,
              checkedIn: false,
              transferCount: 0,
              createdAt: nowIso,
            };
            const newB = {
              participantId: pid,
              eventId: evt.id,
              userId: newP.userId,
              agreedPriceCents: totalAgreed,
              roomSupplementCents: 0,
              depositPaidCents: 0,
              balancePaidCents: 0,
              refundedCents: 0,
              balanceDueCents: totalAgreed,
              paymentStatus: 'PENDING_VERIFICATION' as const,
              paymentTrack: 'MANUAL_ASSISTED' as const,
              paymentMethod: args.method,
              paymentReference: refCode,
            };
            return {
              ...evt,
              occupiedCount: evt.occupiedCount + 1,
              pendingVerificationCount: evt.pendingVerificationCount + 1,
              participants: [...evt.participants, newP],
              participantBilling: { ...evt.participantBilling, [pid]: newB },
            };
          });
        }

        const nextNotifs: AppNotification[] = isShaletaTarget
          ? [
              {
                id: `not-shaleta-cash-${Date.now()}`,
                recipientScope: 'ADMIN',
                title: 'Pago en efectivo reportado · Shaleta',
                body: `${submission.studentName} ha marcado que ya ha pagado en efectivo (${(submission.amountCents / 100).toFixed(0)} € · ${submission.targetLabel}). Confírmalo en Hoy.`,
                kind: 'PAYMENT_REMINDER',
                senderRole: 'STUDENT',
                senderName: submission.studentName,
                read: false,
                createdAt: nowIso,
              },
              ...prev.notifications,
            ]
          : prev.notifications;

        return {
          ...prev,
          sessions: nextSessions,
          events: nextEvents,
          students: nextStudents,
          paymentSubmissions: [submission, ...prev.paymentSubmissions],
          notifications: nextNotifs,
          financeEntries: nextFinance,
        };
      });

      if (isAdminAuthenticated) savePaymentSubmissionToFirestore(submission).catch(() => {});
      return submission;
    },
    [activeStudent, isAdminAuthenticated, role]
  );

  const toggleSundayInterest = useCallback(
    (
      eventId: string,
      guestInfo?: { fullName: string; phoneE164: string; email?: string; dietaryIntolerances?: string[] }
    ) => {
      let toastMsg = '';
      let toastTone: 'calm' | 'success' | 'warning' = 'success';
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;

        const isGuest = Boolean(guestInfo && (!guestInfo.phoneE164 || role === 'VISITOR'));
        const userId = isGuest ? undefined : activeStudent.id;
        const phone = guestInfo?.phoneE164?.trim() || activeStudent.phoneE164;
        const fullName = guestInfo?.fullName?.trim() || activeStudent.fullName;

        const existing = evt.participants.find(
          (p) =>
            (userId && p.userId === userId) ||
            (phone && p.phoneE164 === phone && p.rosterStatus !== 'CANCELLED' && p.rosterStatus !== 'TRANSFERRED_OUT')
        );

        if (existing && existing.rosterStatus !== 'INTERESTED') {
          toastMsg = 'Ya tienes una plaza registrada en este domingo.';
          toastTone = 'calm';
          return prev;
        }

        let nextParticipants: EventParticipantOp[];
        const nextBilling = { ...evt.participantBilling };
        let nextNotifs = prev.notifications;
        let nextStatus = evt.status;

        if (existing && existing.rosterStatus === 'INTERESTED') {
          nextParticipants = evt.participants.filter((p) => p.id !== existing.id);
          delete nextBilling[existing.id];
          toastMsg = 'Has retirado tu interés en este domingo.';
          toastTone = 'calm';
        } else {
          const pid = `p-int-${Date.now()}`;
          const newP: EventParticipantOp = {
            id: pid,
            eventId: evt.id,
            userId,
            fullName,
            phoneE164: phone,
            rosterStatus: 'INTERESTED',
            hasInjuryAlert: Boolean(!isGuest && activeStudent.injuries),
            injurySafetyNote: !isGuest ? activeStudent.injuries : '',
            dietaryIntolerances:
              guestInfo?.dietaryIntolerances ?? (!isGuest ? activeStudent.dietaryIntolerances : []),
            dietaryNotes: guestInfo?.email ? `Email: ${guestInfo.email}` : '',
            checkedIn: false,
            transferCount: 0,
            createdAt: new Date().toISOString(),
          };
          nextParticipants = [...evt.participants, newP];
          nextBilling[pid] = {
            participantId: pid,
            eventId: evt.id,
            userId,
            agreedPriceCents: evt.priceCents,
            roomSupplementCents: 0,
            depositPaidCents: 0,
            balancePaidCents: 0,
            refundedCents: 0,
            balanceDueCents: evt.priceCents,
            paymentStatus: 'UPCOMING',
          };
          toastMsg = '¡Tu interés queda anotado! Te avisaremos cuando se alcance el mínimo.';
          toastTone = 'success';
        }

        const quorumCount = nextParticipants.filter(
          (p) =>
            p.rosterStatus === 'CONFIRMED' ||
            p.rosterStatus === 'PENDING_VERIFICATION' ||
            p.rosterStatus === 'INTERESTED'
        ).length;

        if (quorumCount >= evt.minParticipants && evt.status !== 'CANCELLED' && evt.status !== 'COMPLETED') {
          nextStatus = 'QUORUM_MET';
          if (evt.status !== 'QUORUM_MET') {
            nextNotifs = [
              {
                id: `not-quorum-${Date.now()}`,
                recipientScope: 'ALL_STUDENTS',
                title: `¡Mínimo alcanzado! · ${evt.title}`,
                body: `Ya somos ${quorumCount} personas en la lista (mín. ${evt.minParticipants}). El pago ahora es obligatorio para confirmar tu plaza.`,
                kind: 'QUORUM_ALERT',
                senderRole: 'ADMIN',
                senderName: prev.settings.founderName,
                read: false,
                createdAt: new Date().toISOString(),
              },
              ...prev.notifications,
            ];
            toastMsg = `¡Quórum alcanzado (${quorumCount}/${evt.minParticipants})! El pago ya es obligatorio para confirmar.`;
          }
        } else if (evt.status === 'QUORUM_MET' && quorumCount < evt.minParticipants) {
          nextStatus = 'OPEN';
        }

        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  status: nextStatus,
                  participants: nextParticipants,
                  participantBilling: nextBilling,
                }
              : e
          ),
          notifications: nextNotifs,
        };
      });
      if (toastMsg) toast(toastMsg, toastTone);
    },
    [activeStudent, role, toast]
  );

  const notifySundayAbsenceNoRefund = useCallback(
    (eventId: string, participantId: string) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((evt) =>
          evt.id === eventId
            ? {
                ...evt,
                participants: evt.participants.map((p) =>
                  p.id === participantId ? { ...p, rosterStatus: 'ABSENCE_NO_REFUND' } : p
                ),
              }
            : evt
        ),
      }));
      toast('Ausencia comunicada (sin reembolso según normativa).', 'calm');
    },
    [toast]
  );

  const requestSundayTransfer = useCallback(
    (
      eventId: string,
      participantId: string,
      friendName: string,
      friendPhoneE164: string,
      friendDietaryNotes?: string
    ) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((evt) =>
          evt.id === eventId
            ? {
                ...evt,
                participants: evt.participants.map((p) =>
                  p.id === participantId
                    ? {
                        ...p,
                        transferRequest: {
                          friendName,
                          friendPhoneE164,
                          friendDietaryNotes,
                          requestedAt: new Date().toISOString(),
                          status: 'PENDING_ADMIN',
                        },
                      }
                    : p
                ),
              }
            : evt
        ),
      }));
      toast('Solicitud de cesión enviada a Laura.', 'success');
    },
    [toast]
  );

  const updateParticipantIntolerances = useCallback(
    (eventId: string, participantId: string, intolerances: string[], notes: string) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((evt) =>
          evt.id === eventId
            ? {
                ...evt,
                participants: evt.participants.map((p) =>
                  p.id === participantId
                    ? { ...p, dietaryIntolerances: intolerances, dietaryNotes: notes }
                    : p
                ),
              }
            : evt
        ),
      }));
      toast('Intolerancias actualizadas.', 'success');
    },
    [toast]
  );

  const submitPrivateInquiry = useCallback(
    (inquiry: Omit<ServiceInquiry, 'id' | 'status' | 'createdAt'>) => {
      const item: ServiceInquiry = {
        ...inquiry,
        id: `inq-${Date.now()}`,
        status: 'NEW',
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        inquiries: [item, ...prev.inquiries],
      }));
      saveInquiryToFirestore(item).catch(() => {});
      toast('Solicitud enviada. Laura te responderá muy pronto.', 'success');
    },
    [toast]
  );

  // --- Coach + Admin ---
  const toggleSessionCheckIn = useCallback((sessionId: string, bookingId: string) => {
    setState((prev) => ({
      ...prev,
      sessions: prev.sessions.map((s) =>
        s.id === sessionId
          ? {
              ...s,
              bookings: s.bookings.map((b) =>
                b.id === bookingId
                  ? {
                      ...b,
                      status: b.status === 'ATTENDED' ? 'CONFIRMED' : 'ATTENDED',
                      checkedInAt: b.status === 'ATTENDED' ? undefined : new Date().toISOString(),
                    }
                  : b
              ),
            }
          : s
      ),
    }));
  }, []);

  const markAllSessionPresent = useCallback(
    (sessionId: string) => {
      const nowIso = new Date().toISOString();
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                bookings: s.bookings.map((b) =>
                  b.status === 'CONFIRMED'
                    ? { ...b, status: 'ATTENDED', checkedInAt: nowIso }
                    : b
                ),
              }
            : s
        ),
      }));
      toast('Asistencia marcada para todo el grupo.', 'success');
    },
    [toast]
  );

  const updateSessionPracticeNote = useCallback(
    (sessionId: string, practiceNote: string) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId ? { ...s, practiceNote } : s
        ),
      }));
      toast('Nota de secuencia guardada.', 'success');
    },
    [toast]
  );

  const updateStudentProfile = useCallback(
    (
      studentId: string,
      patch: { phoneE164?: string; dietaryIntolerances?: string[]; dietaryNotes?: string }
    ) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, ...patch } : s)),
      }));
      toast('Perfil actualizado.', 'success');
    },
    [toast]
  );

  const generateNextMonthSessions = useCallback(() => {
    setState((prev) => {
      const now = new Date();
      // Determine target month: next month after the latest existing session, or next calendar month
      const latestDateKey = prev.sessions
        .map((s) => s.dateKey)
        .sort()
        .slice(-1)[0];
      let targetYear = now.getFullYear();
      let targetMonth = now.getMonth() + 1; // 0-indexed next month
      if (latestDateKey) {
        const [ly, lm] = latestDateKey.split('-').map(Number);
        if (ly && lm) {
          targetYear = lm === 12 ? ly + 1 : ly;
          targetMonth = lm === 12 ? 0 : lm; // next month (0-indexed)
        }
      } else if (targetMonth > 11) {
        targetYear += 1;
        targetMonth = 0;
      }

      const existingIds = new Set(prev.sessions.map((s) => s.id));
      const closures = new Set(prev.settings.closures);
      const pad = (n: number) => String(n).padStart(2, '0');
      const ym = `${targetYear}-${pad(targetMonth + 1)}`;
      const daysInMonth = new Date(targetYear, targetMonth + 1, 0).getDate();
      const created: typeof prev.sessions = [];
      let tueIdx = 0;
      let thuIdx = 0;

      for (let d = 1; d <= daysInMonth; d++) {
        const dt = new Date(targetYear, targetMonth, d, 12, 0, 0);
        const dow = dt.getDay();
        if (dow !== 2 && dow !== 4) continue;
        const dateKey = `${targetYear}-${pad(targetMonth + 1)}-${pad(d)}`;
        if (existingIds.has(dateKey) || closures.has(dateKey)) continue;

        const weekday = dow === 2 ? 'TUE' : 'THU';
        const occurrence = weekday === 'TUE' ? ++tueIdx : ++thuIdx;
        const isFifth = occurrence > 4;

        // Pre-book active monthly students assigned to that day (up to 14 cap) unless 5th week
        const bookings = isFifth
          ? []
          : prev.students
              .filter(
                (st) =>
                  st.active &&
                  (st.plan === 'PLAN_1_DAY' || st.plan === 'PLAN_2_DAYS') &&
                  st.assignedDays.includes(weekday)
              )
              .slice(0, prev.settings.regularSchedule.capacity)
              .map((st) => ({
                id: `bk-${dateKey}-${st.id}`,
                sessionId: dateKey,
                studentId: st.id,
                studentName: st.fullName,
                bookingType: st.plan,
                status: 'CONFIRMED' as const,
                hasInjuryAlert: Boolean(st.injuries),
                injurySafetyNote: st.injuries,
                quotaConsumed: true,
                isFifthWeekDropIn: false,
                createdAt: new Date().toISOString(),
              }));

        created.push({
          id: dateKey,
          dateKey,
          billingMonth: ym,
          dayOfWeek: weekday,
          startTime: prev.settings.regularSchedule.startTime,
          endTime: '21:00',
          durationHours: 1,
          coachId: 'admin-laura',
          coachName: prev.settings.founderName,
          capacity: prev.settings.regularSchedule.capacity,
          occupiedCount: bookings.length,
          confirmedCount: bookings.length,
          pendingVerificationCount: 0,
          status: 'SCHEDULED',
          notes: isFifth ? '5ª semana del mes · sesión extra opcional (10 €)' : 'Práctica regular Shaleta',
          bookings,
        });
      }

      if (created.length === 0) return prev;
      const nextSessions = [...prev.sessions, ...created].sort((a, b) =>
        a.dateKey.localeCompare(b.dateKey)
      );
      const nextFinance = syncAutoRoomCostEntry(
        nextSessions,
        prev.settings.closures,
        ym,
        prev.settings.hourlyRoomCostCents,
        prev.financeEntries
      );
      return {
        ...prev,
        sessions: nextSessions,
        financeEntries: nextFinance,
      };
    });
    toast('Sesiones Martes y Jueves del mes siguiente generadas.', 'success');
  }, [toast]);

  const generateYearSessions = useCallback(
    (year: number) => {
      let createdCount = 0;
      setState((prev) => {
        const entries = getYearTuesThurs(year);
        const closureSet = new Set(prev.settings.closures);
        const existingDates = new Set(prev.sessions.map((s) => s.dateKey));
        const countByMonthWeekday: Record<string, number> = {};
        const created: RegularSession[] = [];

        for (const item of entries) {
          const counterKey = `${item.monthKey}-${item.dayOfWeek}`;
          const occurrence = (countByMonthWeekday[counterKey] ?? 0) + 1;
          countByMonthWeekday[counterKey] = occurrence;

          if (closureSet.has(item.dateKey) || existingDates.has(item.dateKey)) {
            continue;
          }
          const isFifth = occurrence > 4;
          created.push({
            id: item.dateKey,
            dateKey: item.dateKey,
            billingMonth: item.monthKey,
            dayOfWeek: item.dayOfWeek,
            startTime: prev.settings.regularSchedule.startTime,
            endTime: '21:00',
            durationHours: 1,
            coachId: 'admin-laura',
            coachName: prev.settings.founderName,
            capacity: prev.settings.regularSchedule.capacity,
            occupiedCount: 0,
            confirmedCount: 0,
            pendingVerificationCount: 0,
            status: 'SCHEDULED',
            notes: isFifth ? '5ª semana del mes · sesión extra opcional (10 €)' : 'Práctica regular Shaleta',
            bookings: [],
          });
        }

        createdCount = created.length;
        const nextSessions =
          created.length > 0
            ? [...prev.sessions, ...created].sort((a, b) => a.dateKey.localeCompare(b.dateKey))
            : prev.sessions;
        const nextSettings: StudioSettings = {
          ...prev.settings,
          calendarYear: year,
          updatedAt: new Date().toISOString(),
        };
        const currentMonth = new Date().toISOString().slice(0, 7);
        const nextFinance = syncAutoRoomCostEntry(
          nextSessions,
          nextSettings.closures,
          currentMonth,
          nextSettings.hourlyRoomCostCents,
          prev.financeEntries
        );
        if (isAdminAuthenticated) saveStudioSettingsToFirestore(nextSettings).catch(() => {});
        return {
          ...prev,
          settings: nextSettings,
          sessions: nextSessions,
          financeEntries: nextFinance,
        };
      });
      toast(
        createdCount > 0
          ? `Calendario ${year} generado (${createdCount} sesiones Martes/Jueves).`
          : `Calendario ${year} actualizado (sin fechas nuevas).`,
        'success'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const toggleHolidayDate = useCallback(
    (dateKey: string) => {
      let becameHoliday = false;
      setState((prev) => {
        const exists = prev.settings.closures.includes(dateKey);
        becameHoliday = !exists;
        const nextClosures = exists
          ? prev.settings.closures.filter((d) => d !== dateKey)
          : [...prev.settings.closures, dateKey].sort();

        const hasSession = prev.sessions.some((s) => s.dateKey === dateKey);
        let nextSessions: RegularSession[];

        if (hasSession) {
          nextSessions = prev.sessions.map((s) => {
            if (s.dateKey !== dateKey) return s;
            if (becameHoliday) {
              return {
                ...s,
                status: 'CANCELLED_HOLIDAY' as const,
                notes: 'Festivo · Estudio cerrado',
              };
            }
            return {
              ...s,
              status: s.status === 'CANCELLED_HOLIDAY' ? ('SCHEDULED' as const) : s.status,
              notes:
                s.status === 'CANCELLED_HOLIDAY' ? 'Práctica regular Shaleta' : s.notes,
            };
          });
        } else if (!becameHoliday) {
          const dt = new Date(`${dateKey}T12:00:00`);
          const dow = dt.getDay();
          if (dow === 2 || dow === 4) {
            const created: RegularSession = {
              id: dateKey,
              dateKey,
              billingMonth: dateKey.slice(0, 7),
              dayOfWeek: dow === 2 ? 'TUE' : 'THU',
              startTime: prev.settings.regularSchedule.startTime,
              endTime: '21:00',
              durationHours: 1,
              coachId: 'admin-laura',
              coachName: prev.settings.founderName,
              capacity: prev.settings.regularSchedule.capacity,
              occupiedCount: 0,
              confirmedCount: 0,
              pendingVerificationCount: 0,
              status: 'SCHEDULED',
              notes: 'Práctica regular Shaleta',
              bookings: [],
            };
            nextSessions = [...prev.sessions, created].sort((a, b) =>
              a.dateKey.localeCompare(b.dateKey)
            );
          } else {
            nextSessions = prev.sessions;
          }
        } else {
          nextSessions = prev.sessions;
        }

        const nextSettings: StudioSettings = {
          ...prev.settings,
          closures: nextClosures,
          updatedAt: new Date().toISOString(),
        };
        const nextFinance = syncAutoRoomCostEntry(
          nextSessions,
          nextClosures,
          dateKey.slice(0, 7),
          nextSettings.hourlyRoomCostCents,
          prev.financeEntries
        );
        if (isAdminAuthenticated) saveStudioSettingsToFirestore(nextSettings).catch(() => {});

        return {
          ...prev,
          settings: nextSettings,
          sessions: nextSessions,
          financeEntries: nextFinance,
        };
      });
      toast(
        becameHoliday
          ? `Festivo marcado (${formatHumanDate(dateKey)}). Coste de sala actualizado.`
          : `Festivo retirado (${formatHumanDate(dateKey)}). Sesión y coste actualizados.`,
        becameHoliday ? 'warning' : 'success'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const addExtraRegularSession = useCallback(
    (dateKey: string, startTime: string, endTime: string, coachId?: string) => {
      setState((prev) => {
        const durationHours = computeDurationHours(startTime, endTime);
        const dayOfWeek = weekdayCodeFromDateKey(dateKey, 'TUE');
        const resolvedCoachId = coachId || 'admin-laura';
        const coachName = resolveCoachDisplayName(
          resolvedCoachId,
          prev.settings.founderName,
          prev.students
        );
        const idTaken = prev.sessions.some((s) => s.id === dateKey);
        const sessionId = idTaken
          ? `${dateKey}-${startTime.replace(':', '')}`
          : dateKey;

        const newSession: RegularSession = {
          id: prev.sessions.some((s) => s.id === sessionId)
            ? `${sessionId}-${Date.now().toString().slice(-4)}`
            : sessionId,
          dateKey,
          billingMonth: dateKey.slice(0, 7),
          dayOfWeek,
          startTime,
          endTime,
          durationHours,
          coachId: resolvedCoachId,
          coachName,
          capacity: prev.settings.regularSchedule.capacity,
          occupiedCount: 0,
          confirmedCount: 0,
          pendingVerificationCount: 0,
          status: 'SCHEDULED',
          notes: `Sesión extra Shaleta (${durationHours} h)`,
          bookings: [],
        };

        const nextSessions = [...prev.sessions, newSession].sort(
          (a, b) => a.dateKey.localeCompare(b.dateKey) || a.startTime.localeCompare(b.startTime)
        );
        const nextFinance = syncAutoRoomCostEntry(
          nextSessions,
          prev.settings.closures,
          dateKey.slice(0, 7),
          prev.settings.hourlyRoomCostCents,
          prev.financeEntries
        );
        return {
          ...prev,
          sessions: nextSessions,
          financeEntries: nextFinance,
        };
      });
      toast(`Sesión extra añadida (${formatHumanDate(dateKey)}) y coste de sala actualizado.`, 'success');
    },
    [toast]
  );

  const updateSessionLogistics = useCallback(
    (
      sessionId: string,
      patch: { coachId?: string; coachName?: string; extraMaterial?: string[]; notifyAttendees?: boolean }
    ) => {
      setState((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        if (!target) return prev;

        const nextCoachId = patch.coachId ?? target.coachId;
        const nextCoachName =
          patch.coachName ??
          (patch.coachId
            ? resolveCoachDisplayName(patch.coachId, prev.settings.founderName, prev.students)
            : target.coachName);
        const nextMaterial =
          patch.extraMaterial !== undefined ? patch.extraMaterial : target.extraMaterial;

        const nextSessions = prev.sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                coachId: nextCoachId,
                coachName: nextCoachName,
                extraMaterial: nextMaterial,
              }
            : s
        );

        let nextNotifs = prev.notifications;
        if (patch.notifyAttendees) {
          const matText =
            nextMaterial && nextMaterial.length > 0
              ? ` Material necesario: ${nextMaterial.join(', ')}.`
              : '';
          nextNotifs = [
            {
              id: `notif-log-${Date.now()}`,
              recipientScope: 'ALL_STUDENTS',
              title: `Logística actualizada · ${formatHumanDate(target.dateKey)}`,
              body: `Imparte: ${nextCoachName} (${target.startTime}–${target.endTime}).${matText}`,
              kind: 'GROUP_ANNOUNCEMENT',
              senderRole: 'ADMIN',
              senderName: prev.settings.founderName,
              read: false,
              createdAt: new Date().toISOString(),
            },
            ...prev.notifications,
          ];
        }

        return {
          ...prev,
          sessions: nextSessions,
          notifications: nextNotifs,
        };
      });
      toast(
        patch.notifyAttendees
          ? 'Logística guardada y aviso enviado a las asistentes.'
          : 'Logística de la sesión actualizada.',
        'success'
      );
    },
    [toast]
  );

  const rescheduleRegularSession = useCallback(
    (
      sessionId: string,
      patch: { dateKey: string; startTime: string; endTime: string; notes: string; notifyAll: boolean }
    ) => {
      setState((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        if (!target) return prev;
        const nextDayOfWeek = weekdayCodeFromDateKey(patch.dateKey, target.dayOfWeek);
        const nextDuration = computeDurationHours(patch.startTime, patch.endTime);
        const updatedSessions = prev.sessions
          .map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  dateKey: patch.dateKey,
                  billingMonth: patch.dateKey.slice(0, 7),
                  dayOfWeek: nextDayOfWeek,
                  startTime: patch.startTime,
                  endTime: patch.endTime,
                  durationHours: nextDuration,
                  notes: patch.notes,
                  status: s.status === 'CANCELLED_STUDIO' ? ('SCHEDULED' as const) : s.status,
                }
              : s
          )
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

        const oldYm = target.dateKey.slice(0, 7);
        const newYm = patch.dateKey.slice(0, 7);
        let nextFinance = syncAutoRoomCostEntry(
          updatedSessions,
          prev.settings.closures,
          oldYm,
          prev.settings.hourlyRoomCostCents,
          prev.financeEntries
        );
        if (newYm !== oldYm) {
          nextFinance = syncAutoRoomCostEntry(
            updatedSessions,
            prev.settings.closures,
            newYm,
            prev.settings.hourlyRoomCostCents,
            nextFinance
          );
        }

        const nextNotifs = patch.notifyAll
          ? [
              {
                id: `notif-${Date.now()}`,
                recipientScope: 'ALL_STUDENTS' as const,
                title: `Cambio de horario · Sesión ${formatHumanDate(target.dateKey)}`,
                body: `La clase del ${formatHumanDate(target.dateKey)} pasa al ${formatHumanDate(patch.dateKey)} (${patch.startTime}–${patch.endTime}). ${patch.notes || ''}`.trim(),
                kind: 'GROUP_ANNOUNCEMENT' as const,
                senderRole: 'ADMIN' as const,
                senderName: prev.settings.founderName,
                read: false,
                createdAt: new Date().toISOString(),
              },
              ...prev.notifications,
            ]
          : prev.notifications;

        return {
          ...prev,
          sessions: updatedSessions,
          financeEntries: nextFinance,
          notifications: nextNotifs,
        };
      });
      toast(
        patch.notifyAll
          ? 'Sesión actualizada y aviso enviado al alumnado.'
          : 'Sesión actualizada.',
        'success'
      );
    },
    [toast]
  );

  const cancelRegularSession = useCallback(
    (sessionId: string, reason: string, notifyAll: boolean) => {
      setState((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        if (!target) return prev;
        const isAlreadyCancelled = target.status === 'CANCELLED_STUDIO';
        const nextStatus = isAlreadyCancelled ? ('SCHEDULED' as const) : ('CANCELLED_STUDIO' as const);

        const updatedSessions = prev.sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                status: nextStatus,
                notes: isAlreadyCancelled
                  ? 'Sesión reactivada por el estudio'
                  : reason.trim() || 'Sesión anulada por el estudio',
              }
            : s
        );

        const nextFinance = syncAutoRoomCostEntry(
          updatedSessions,
          prev.settings.closures,
          target.dateKey.slice(0, 7),
          prev.settings.hourlyRoomCostCents,
          prev.financeEntries
        );

        const nextNotifs = notifyAll
          ? [
              {
                id: `notif-${Date.now()}`,
                recipientScope: 'ALL_STUDENTS' as const,
                title: isAlreadyCancelled
                  ? `Sesión reactivada · ${formatHumanDate(target.dateKey)}`
                  : `Sesión anulada · ${formatHumanDate(target.dateKey)}`,
                body: isAlreadyCancelled
                  ? `La clase de Shaleta del ${formatHumanDate(target.dateKey)} (${target.startTime}–${target.endTime}) vuelve a estar activa.`
                  : `La clase de Shaleta del ${formatHumanDate(target.dateKey)} (${target.startTime}–${target.endTime}) ha sido anulada. ${reason.trim() || 'Disculpad las molestias.'}`,
                kind: 'GROUP_ANNOUNCEMENT' as const,
                senderRole: 'ADMIN' as const,
                senderName: prev.settings.founderName,
                read: false,
                createdAt: new Date().toISOString(),
              },
              ...prev.notifications,
            ]
          : prev.notifications;

        return {
          ...prev,
          sessions: updatedSessions,
          financeEntries: nextFinance,
          notifications: nextNotifs,
        };
      });
      toast(
        notifyAll
          ? 'Estado de la sesión actualizado y aviso enviado al alumnado.'
          : 'Estado de la sesión actualizado.',
        'warning'
      );
    },
    [toast]
  );

  const completeRegularSession = useCallback(
    (sessionId: string, practiceNote?: string) => {
      setState((prev) => ({
        ...prev,
        sessions: prev.sessions.map((s) =>
          s.id === sessionId
            ? {
                ...s,
                status: 'COMPLETED' as const,
                notes: practiceNote?.trim() ? practiceNote.trim() : s.notes,
              }
            : s
        ),
      }));
      toast('Sesión finalizada y guardada en el historial.', 'success');
    },
    [toast]
  );

  const sendBatchPaymentReminders = useCallback(() => {
    const pending = state.students.filter(
      (s) =>
        s.active &&
        (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS') &&
        s.monthlyPaymentStatus !== 'PAID'
    );
    const count = pending.length;
    if (count > 0) {
      const nowIso = new Date().toISOString();
      setState((prev) => {
        const updatedStudents = prev.students.map((s) =>
          s.active &&
          (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS') &&
          s.monthlyPaymentStatus !== 'PAID'
            ? { ...s, monthlyPaymentStatus: 'REMINDER_SENT' as const, reminderSentAt: nowIso }
            : s
        );
        const batchNotif: AppNotification = {
          id: `notif-batch-${Date.now()}`,
          recipientScope: 'ALL_STUDENTS',
          title: 'Recordatorio de cuota mensual · Shaleta',
          body: 'Última semana del mes: ponte en contacto con Laura para hacer el pago de la mensualidad en efectivo y marca en la app que ya has pagado.',
          kind: 'PAYMENT_REMINDER',
          senderRole: 'ADMIN',
          senderName: prev.settings.founderName,
          read: false,
          createdAt: nowIso,
        };
        return {
          ...prev,
          students: updatedStudents,
          notifications: [batchNotif, ...prev.notifications],
        };
      });
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Recordatorio de cuota · Shaleta', {
          body: `Enviado aviso a ${count} personas pendientes.`,
          icon: '/images/shaleta-logo-transparent.png',
        });
      }
      toast(`Recordatorio enviado a la campana de ${count} personas pendientes.`, 'success');
    } else {
      toast('Todo el alumnado activo está al día de pago.', 'calm');
    }
    return count;
  }, [state.students, toast]);

  const triggerMondayAutoReminders = useCallback(() => {
    const now = new Date();
    const nowIso = now.toISOString();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    const pending = state.students.filter(
      (s) =>
        s.active &&
        (s.plan === 'PLAN_1_DAY' || s.plan === 'PLAN_2_DAYS') &&
        s.monthlyPaymentStatus !== 'PAID'
    );
    const count = pending.length;

    setState((prev) => {
      const nextSettings: StudioSettings = {
        ...prev.settings,
        lastAutoReminderMonth: currentMonth,
        updatedAt: nowIso,
      };
      if (isAdminAuthenticated) saveStudioSettingsToFirestore(nextSettings).catch(() => {});

      if (count === 0) {
        return { ...prev, settings: nextSettings };
      }

      const pendingIds = new Set(pending.map((p) => p.id));
      const updatedStudents = prev.students.map((s) =>
        pendingIds.has(s.id)
          ? { ...s, monthlyPaymentStatus: 'REMINDER_SENT' as const, reminderSentAt: nowIso }
          : s
      );
      const reminderNotifs: AppNotification[] = pending.map((st, idx) => ({
        id: `notif-mon-${Date.now()}-${idx}`,
        recipientScope: 'STUDENT' as const,
        recipientId: st.id,
        title: 'Lunes de última semana · Cuota Shaleta',
        body: `Hola ${st.fullName.split(' ')[0]}, ponte en contacto con Laura para hacer el pago de la mensualidad en efectivo y marca en la app que ya has pagado.`,
        kind: 'PAYMENT_REMINDER' as const,
        senderRole: 'ADMIN' as const,
        senderName: prev.settings.founderName,
        read: false,
        createdAt: nowIso,
      }));
      return {
        ...prev,
        settings: nextSettings,
        students: updatedStudents,
        notifications: [...reminderNotifs, ...prev.notifications],
      };
    });

    if (count > 0) {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Recordatorio mensual automático · Shaleta', {
          body: `Aviso del lunes de última semana enviado a ${count} personas pendientes.`,
          icon: '/images/shaleta-logo-transparent.png',
        });
      }
      toast(`Recordatorio automático enviado a ${count} personas pendientes.`, 'success');
    } else {
      toast('Todo el alumnado de Shaleta está al día de pago.', 'calm');
    }
    return count;
  }, [isAdminAuthenticated, state.students, toast]);

  useEffect(() => {
    const now = new Date();
    const currentMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    if (
      isLastMondayOfMonth(now) &&
      state.settings.lastAutoReminderMonth !== currentMonth &&
      autoReminderFiredRef.current !== currentMonth
    ) {
      autoReminderFiredRef.current = currentMonth;
      triggerMondayAutoReminders();
    }
  }, [state.settings.lastAutoReminderMonth, triggerMondayAutoReminders]);

  const convertInquiryToStudent = useCallback(
    (inquiryId: string) => {
      setState((prev) => {
        const inq = prev.inquiries.find((i) => i.id === inquiryId);
        if (!inq) return prev;
        const msgLower = `${inq.serviceType} ${inq.message}`.toLowerCase();
        const is2Days = msgLower.includes('2 días') || msgLower.includes('martes y jueves');
        const isDropIn = msgLower.includes('suelta');
        const plan: ShaletaPlan = isDropIn ? 'DROP_IN' : is2Days ? 'PLAN_2_DAYS' : 'PLAN_1_DAY';
        const assignedDays: Weekday[] =
          plan === 'PLAN_2_DAYS'
            ? ['TUE', 'THU']
            : plan === 'DROP_IN'
              ? []
              : msgLower.includes('jueves')
                ? ['THU']
                : ['TUE'];
        const monthlyPriceCents =
          plan === 'PLAN_2_DAYS'
            ? prev.settings.pricing.plan2DaysCents
            : plan === 'PLAN_1_DAY'
              ? prev.settings.pricing.plan1DayCents
              : prev.settings.pricing.dropInCents;
        const now = new Date();
        const ym = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
        const newStu: StudentRecord = {
          id: `stu-${Date.now()}`,
          fullName: inq.requesterName,
          email: inq.email || '',
          phoneE164: inq.phoneE164 || '',
          role: 'STUDENT',
          plan,
          assignedDays,
          monthlyPriceCents,
          monthlyPaymentStatus: 'REMINDER_SENT',
          monthlyPaymentMonth: ym,
          sessionsUsedByWeekday: { TUE: 0, THU: 0 },
          bookedSessionIds: [],
          extraDropInSessionIds: [],
          pendingChange: null,
          injuries: '',
          medicalNotes: '',
          dietaryIntolerances: [],
          dietaryNotes: '',
          adminNotes: `Alta desde solicitud web (clave temp.: Shaleta2027): ${inq.message}`,
          active: true,
          createdAt: now.toISOString(),
        };
        return {
          ...prev,
          students: [newStu, ...prev.students],
          inquiries: prev.inquiries.map((i) =>
            i.id === inquiryId ? { ...i, status: 'CONFIRMED' as const } : i
          ),
        };
      });
      toast('Persona dada de alta en Shaleta (clave temporal: Shaleta2027).', 'success');
    },
    [toast]
  );

  const duplicateEvent = useCallback(
    (eventId: string) => {
      setState((prev) => {
        const src = prev.events.find((e) => e.id === eventId);
        if (!src) return prev;
        const newId = `evt-${Date.now()}`;
        const clone: StudioEvent = {
          ...src,
          id: newId,
          title: `${src.title} (Nueva edición)`,
          status: 'OPEN',
          confirmedCount: 0,
          pendingVerificationCount: 0,
          occupiedCount: 0,
          participants: [],
          participantBilling: {},
          rooms: src.rooms.map((r) => ({ ...r, assignedParticipantIds: [] })),
          expenses: src.expenses.map((ex, idx) => ({
            ...ex,
            id: `ex-${Date.now()}-${idx}`,
            paidAmountCents: 0,
            paymentStatus: 'PENDING',
          })),
          createdAt: new Date().toISOString(),
        };
        return {
          ...prev,
          events: [clone, ...prev.events],
        };
      });
      toast('Evento duplicado como nueva plantilla.', 'success');
    },
    [toast]
  );

  const toggleEventCheckIn = useCallback((eventId: string, participantId: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === eventId
          ? {
              ...e,
              participants: e.participants.map((p) =>
                p.id === participantId ? { ...p, checkedIn: !p.checkedIn } : p
              ),
            }
          : e
      ),
    }));
  }, []);

  const sendNotification = useCallback(
    (notif: Omit<AppNotification, 'id' | 'read' | 'createdAt'>) => {
      const item: AppNotification = {
        ...notif,
        id: `not-${Date.now()}`,
        read: false,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({
        ...prev,
        notifications: [item, ...prev.notifications],
      }));
      if (isAdminAuthenticated) saveNotificationToFirestore(item).catch(() => {});
      toast('Aviso enviado correctamente.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const markAllNotificationsRead = useCallback(() => {
    setState((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) => ({ ...n, read: true })),
    }));
  }, []);

  // --- Admin ---
  const verifyPaymentSubmission = useCallback(
    (refCode: string, approve: boolean) => {
      setState((prev) => {
        const sub = prev.paymentSubmissions.find((p) => p.referenceCode === refCode);
        if (!sub) return prev;
        const nowIso = new Date().toISOString();

        const nextSubs = prev.paymentSubmissions.map((p) =>
          p.referenceCode === refCode
            ? {
                ...p,
                status: approve ? ('VERIFIED_PAID' as const) : ('REJECTED' as const),
                verifiedAt: nowIso,
              }
            : p
        );

        let nextStudents = prev.students;
        let nextSessions = prev.sessions;
        let nextEvents = prev.events;
        let nextNotifs = prev.notifications;

        if (sub.targetType === 'SHALETA_MONTHLY') {
          const welcomeNotifs: AppNotification[] = [];
          nextStudents = prev.students.map((st) => {
            if (st.id !== sub.targetId && st.id !== sub.userId) return st;
            if (!approve) {
              return { ...st, monthlyPaymentStatus: 'REMINDER_SENT' as const };
            }
            if (st.plan === 'NONE' && st.requestedPlan) {
              const nextPlan = st.requestedPlan;
              const nextDays: Weekday[] =
                st.requestedDays && st.requestedDays.length > 0
                  ? st.requestedDays
                  : nextPlan === 'PLAN_2_DAYS'
                    ? ['TUE', 'THU']
                    : ['TUE'];
              const nextPrice =
                nextPlan === 'PLAN_2_DAYS'
                  ? prev.settings.pricing.plan2DaysCents
                  : nextPlan === 'PLAN_1_DAY'
                    ? prev.settings.pricing.plan1DayCents
                    : prev.settings.pricing.dropInCents;
              const daysLabel =
                nextDays.length === 2
                  ? 'Martes y Jueves'
                  : nextDays[0] === 'THU'
                    ? 'Jueves'
                    : 'Martes';

              welcomeNotifs.push({
                id: `not-wel-${Date.now()}-${st.id}`,
                recipientScope: 'STUDENT',
                recipientId: st.id,
                title: '¡Te damos la bienvenida a Shaleta!',
                body: `Tu pago por ${paymentMethodLabel(sub.method)} ha sido confirmado. Ya tienes activa tu plaza (${daysLabel}) y puedes reservar tus sesiones.`,
                kind: 'PLAN_CHANGE_STATUS',
                senderRole: 'ADMIN',
                senderName: prev.settings.founderName,
                read: false,
                createdAt: nowIso,
              });

              return {
                ...st,
                plan: nextPlan,
                assignedDays: nextDays,
                monthlyPriceCents: nextPrice,
                monthlyPaymentStatus: 'PAID' as const,
                monthlyPaymentMonth: sub.accountingMonth || nowIso.slice(0, 7),
                requestedPlan: undefined,
                requestedDays: undefined,
              };
            }
            return {
              ...st,
              monthlyPaymentStatus: 'PAID' as const,
              monthlyPaymentMonth: sub.accountingMonth || st.monthlyPaymentMonth,
            };
          });
          if (welcomeNotifs.length > 0) {
            nextNotifs = [...welcomeNotifs, ...nextNotifs];
          }
        }

        if (sub.targetType === 'SHALETA_FIFTH_WEEK' || sub.targetType === 'SHALETA_DROP_IN') {
          nextSessions = prev.sessions.map((sess) => {
            if (sess.id !== sub.targetId) return sess;
            const hasRef = sess.bookings.some((b) => b.paymentReference === refCode);
            if (!hasRef) return sess;
            return {
              ...sess,
              occupiedCount: approve ? sess.occupiedCount : Math.max(0, sess.occupiedCount - 1),
              confirmedCount: sess.confirmedCount + (approve ? 1 : 0),
              pendingVerificationCount: Math.max(0, sess.pendingVerificationCount - 1),
              bookings: sess.bookings.map((b) =>
                b.paymentReference === refCode
                  ? { ...b, status: approve ? ('CONFIRMED' as const) : ('CANCELLED_BY_STUDIO' as const) }
                  : b
              ),
            };
          });
        }

        if (sub.targetId) {
          const isBalance = sub.targetType.endsWith('_BALANCE');
          nextEvents = prev.events.map((evt) => {
            if (evt.id !== sub.targetId) return evt;
            const part = evt.participants.find(
              (p) => p.id === sub.participantId || evt.participantBilling[p.id]?.paymentReference === refCode
            );
            if (!part) return evt;
            const b = evt.participantBilling[part.id];
            const nextParticipants = evt.participants.map((p) =>
              p.id === part.id
                ? {
                    ...p,
                    rosterStatus: approve
                      ? ('CONFIRMED' as const)
                      : isBalance
                        ? p.rosterStatus
                        : ('CANCELLED' as const),
                  }
                : p
            );
            const nextConfirmed = evt.confirmedCount + (approve && !isBalance ? 1 : 0);
            const nextPending = Math.max(0, evt.pendingVerificationCount - (isBalance ? 0 : 1));
            const nextOccupied =
              approve || isBalance ? evt.occupiedCount : Math.max(0, evt.occupiedCount - 1);

            let nextStatus = evt.status;
            if (approve && (evt.kind === 'SUNDAY_INDOOR' || evt.kind === 'SUNDAY_GALLECS')) {
              const quorumCount = nextParticipants.filter(
                (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'INTERESTED'
              ).length;
              if (quorumCount >= evt.minParticipants && evt.status === 'OPEN') {
                nextStatus = 'QUORUM_MET';
              }
            }

            return {
              ...evt,
              status: nextStatus,
              occupiedCount: nextOccupied,
              confirmedCount: nextConfirmed,
              pendingVerificationCount: nextPending,
              participants: nextParticipants,
              participantBilling: b
                ? {
                    ...evt.participantBilling,
                    [part.id]: approve
                      ? isBalance
                        ? {
                            ...b,
                            balancePaidCents: b.balancePaidCents + sub.amountCents,
                            balanceDueCents: Math.max(
                              0,
                              b.agreedPriceCents +
                                b.roomSupplementCents -
                                b.depositPaidCents -
                                (b.balancePaidCents + sub.amountCents)
                            ),
                            paymentMethod: sub.method,
                            paymentStatus: 'PAID' as const,
                          }
                        : {
                            ...b,
                            depositPaidCents: b.depositPaidCents + sub.amountCents,
                            balanceDueCents: Math.max(
                              0,
                              b.agreedPriceCents +
                                b.roomSupplementCents -
                                (b.depositPaidCents + sub.amountCents) -
                                b.balancePaidCents
                            ),
                            paymentMethod: sub.method,
                            paymentStatus:
                              b.depositPaidCents + b.balancePaidCents + sub.amountCents >=
                              b.agreedPriceCents + b.roomSupplementCents
                                ? ('PAID' as const)
                                : ('PARTIAL' as const),
                          }
                      : { ...b, paymentStatus: 'REJECTED' as const },
                  }
                : evt.participantBilling,
            };
          });
        }

        const modMap: Record<PaymentSubmission['targetType'], FinanceEntry['module']> = {
          SHALETA_MONTHLY: 'SHALETA',
          SHALETA_DROP_IN: 'SHALETA',
          SHALETA_FIFTH_WEEK: 'SHALETA',
          SUNDAY_INDOOR: 'SUNDAY_INDOOR',
          SUNDAY_GALLECS: 'SUNDAY_GALLECS',
          RETREAT_DEPOSIT: 'RETREAT',
          RETREAT_BALANCE: 'RETREAT',
          ARTE_Y_ASANA_DEPOSIT: 'ARTE_Y_ASANA',
          ARTE_Y_ASANA_BALANCE: 'ARTE_Y_ASANA',
        };

        const parsedYear = Number(sub.accountingMonth.slice(0, 4)) || new Date().getFullYear();
        const verifiedEntry: FinanceEntry | null = approve
          ? {
              id: `fin-ver-${refCode}`,
              type: 'INCOME',
              module: modMap[sub.targetType],
              category: sub.targetType,
              accountingMonth: sub.accountingMonth,
              accountingYear: parsedYear,
              amountCents: sub.amountCents,
              paymentStatus: 'PAID',
              paymentMethod: sub.method,
              description: `Verificado (${paymentMethodLabel(sub.method)}) · ${sub.targetLabel} (${sub.studentName})`,
              sourceId: refCode,
              createdAt: nowIso,
            }
          : null;

        if (verifiedEntry && isAdminAuthenticated) {
          saveFinanceEntryToFirestore(verifiedEntry).catch(() => {});
        }

        const nextFinance = verifiedEntry
          ? [verifiedEntry, ...prev.financeEntries.filter((f) => f.id !== verifiedEntry.id)]
          : prev.financeEntries;

        return {
          ...prev,
          students: nextStudents,
          sessions: nextSessions,
          paymentSubmissions: nextSubs,
          events: nextEvents,
          notifications: nextNotifs,
          financeEntries: nextFinance,
        };
      });
      toast(
        approve
          ? 'Cobro verificado y contabilizado en Finanzas.'
          : 'Solicitud rechazada y plaza liberada.',
        approve ? 'success' : 'warning'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const markStudentPaidAdmin = useCallback(
    (studentId: string, method: PaymentMethod) => {
      setState((prev) => {
        const target = prev.students.find((s) => s.id === studentId);
        if (!target) return prev;
        const nowIso = new Date().toISOString();
        const month = target.monthlyPaymentMonth || nowIso.slice(0, 7);

        let nextPlan = target.plan;
        let nextDays = target.assignedDays;
        let nextPrice = target.monthlyPriceCents;
        let upgraded = false;

        if (target.plan === 'NONE' && target.requestedPlan) {
          upgraded = true;
          nextPlan = target.requestedPlan;
          nextDays =
            target.requestedDays && target.requestedDays.length > 0
              ? target.requestedDays
              : nextPlan === 'PLAN_2_DAYS'
                ? ['TUE', 'THU']
                : ['TUE'];
          nextPrice =
            nextPlan === 'PLAN_2_DAYS'
              ? prev.settings.pricing.plan2DaysCents
              : prev.settings.pricing.plan1DayCents;
        } else if (nextPrice <= 0) {
          nextPrice =
            nextPlan === 'PLAN_2_DAYS'
              ? prev.settings.pricing.plan2DaysCents
              : nextPlan === 'PLAN_1_DAY'
                ? prev.settings.pricing.plan1DayCents
                : prev.settings.pricing.dropInCents;
        }

        const updatedStudent: StudentRecord = {
          ...target,
          plan: nextPlan,
          assignedDays: nextDays,
          monthlyPriceCents: nextPrice,
          monthlyPaymentStatus: 'PAID',
          monthlyPaymentMonth: month,
          ...(upgraded ? { requestedPlan: undefined, requestedDays: undefined } : {}),
        };

        const finId = `fin-stu-${studentId}-${month}`;
        const entry: FinanceEntry = {
          id: finId,
          type: 'INCOME',
          module: 'SHALETA',
          category: 'CUOTA_ALUMNA',
          accountingMonth: month,
          accountingYear: Number(month.slice(0, 4)) || new Date().getFullYear(),
          amountCents: nextPrice,
          paymentStatus: 'PAID',
          paymentMethod: method,
          description: `Cuota ${target.fullName} (${month}) · ${paymentMethodLabel(method)}`,
          sourceId: studentId,
          createdAt: nowIso,
        };
        if (isAdminAuthenticated) saveFinanceEntryToFirestore(entry).catch(() => {});

        const nextNotifs = upgraded
          ? [
              {
                id: `not-wel-${Date.now()}-${studentId}`,
                recipientScope: 'STUDENT' as const,
                recipientId: studentId,
                title: '¡Te damos la bienvenida a Shaleta!',
                body: `Tu pago por ${paymentMethodLabel(method)} está confirmado. Tu tarifa ya está activa.`,
                kind: 'PLAN_CHANGE_STATUS' as const,
                senderRole: 'ADMIN' as const,
                senderName: prev.settings.founderName,
                read: false,
                createdAt: nowIso,
              },
              ...prev.notifications,
            ]
          : prev.notifications;

        const exists = prev.financeEntries.some((f) => f.id === finId);
        return {
          ...prev,
          students: prev.students.map((s) => (s.id === studentId ? updatedStudent : s)),
          financeEntries: exists
            ? prev.financeEntries.map((f) => (f.id === finId ? entry : f))
            : [entry, ...prev.financeEntries],
          notifications: nextNotifs,
        };
      });
      toast(`Cuota marcada como pagada (${paymentMethodLabel(method)}).`, 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const approveOrOverridePlanChange = useCallback(
    (studentId: string, effectiveMonth?: string, reject = false) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((st) => {
          if (st.id !== studentId || !st.pendingChange) return st;
          if (reject) return { ...st, pendingChange: null };
          if (effectiveMonth && effectiveMonth !== st.pendingChange.effectiveMonth) {
            return {
              ...st,
              pendingChange: {
                ...st.pendingChange,
                effectiveMonth,
                adminOverride: true,
              },
            };
          }
          const pc = st.pendingChange;
          const nextPrice =
            pc.targetPlan === 'PLAN_2_DAYS'
              ? prev.settings.pricing.plan2DaysCents
              : pc.targetPlan === 'PLAN_1_DAY'
                ? prev.settings.pricing.plan1DayCents
                : 0;
          return {
            ...st,
            plan: pc.targetPlan,
            assignedDays: pc.targetDays,
            monthlyPriceCents: nextPrice,
            active: pc.type !== 'CANCEL',
            pendingChange: null,
          };
        }),
      }));
      toast(
        reject ? 'Solicitud descartada.' : effectiveMonth ? 'Fecha efectiva actualizada.' : 'Cambio de tarifa aplicado.',
        'success'
      );
    },
    [toast]
  );

  const addStudent = useCallback(
    (
      student: Omit<
        StudentRecord,
        'id' | 'createdAt' | 'bookedSessionIds' | 'extraDropInSessionIds' | 'sessionsUsedByWeekday'
      >
    ) => {
      const next: StudentRecord = {
        ...student,
        id: `stu-${Date.now()}`,
        bookedSessionIds: [],
        extraDropInSessionIds: [],
        sessionsUsedByWeekday: { TUE: 0, THU: 0 },
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, students: [next, ...prev.students] }));
      toast('Persona añadida.', 'success');
    },
    [toast]
  );

  const updateStudentAdmin = useCallback(
    (studentId: string, patch: Partial<StudentRecord>) => {
      setState((prev) => {
        const target = prev.students.find((s) => s.id === studentId);
        if (!target) return prev;
        const updated = { ...target, ...patch };
        let nextFinance = prev.financeEntries;
        let nextSessions = prev.sessions;

        // Propagate injuries into session bookings so Coach & Admin rosters stay live
        if (patch.injuries !== undefined) {
          nextSessions = prev.sessions.map((sess) => ({
            ...sess,
            bookings: sess.bookings.map((b) =>
              b.studentId === studentId
                ? { ...b, hasInjuryAlert: Boolean(patch.injuries), injurySafetyNote: patch.injuries ?? '' }
                : b
            ),
          }));
        }

        // Sync monthly fee status directly into financeEntries
        if (patch.monthlyPaymentStatus !== undefined && updated.monthlyPriceCents > 0) {
          const month = updated.monthlyPaymentMonth || new Date().toISOString().slice(0, 7);
          const finId = `fin-stu-${studentId}-${month}`;
          const isPaid = patch.monthlyPaymentStatus === 'PAID';
          const existingFin = prev.financeEntries.find((f) => f.id === finId);
          const entry: FinanceEntry = {
            id: finId,
            type: 'INCOME',
            module: 'SHALETA',
            category: 'CUOTA_ALUMNA',
            accountingMonth: month,
            accountingYear: Number(month.slice(0, 4)) || new Date().getFullYear(),
            amountCents: updated.monthlyPriceCents,
            paymentStatus: isPaid ? 'PAID' : 'PENDING',
            paymentMethod: existingFin?.paymentMethod ?? 'BIZUM_P2P',
            description: `Cuota ${updated.fullName} (${month})`,
            sourceId: studentId,
            createdAt: new Date().toISOString(),
          };
          nextFinance = existingFin
            ? prev.financeEntries.map((f) => (f.id === finId ? entry : f))
            : [entry, ...prev.financeEntries];
          if (isAdminAuthenticated) saveFinanceEntryToFirestore(entry).catch(() => {});
        }

        return {
          ...prev,
          students: prev.students.map((s) => (s.id === studentId ? updated : s)),
          sessions: nextSessions,
          financeEntries: nextFinance,
        };
      });
      toast('Ficha actualizada.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const setUserRoleAdmin = useCallback(
    (studentId: string, nextRole: StudentRecord['role']) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) => (s.id === studentId ? { ...s, role: nextRole } : s)),
      }));
      toast(`Rol actualizado a ${nextRole}.`, 'success');
    },
    [toast]
  );

  const setArteCofounderAccess = useCallback(
    (eventId: string, enabled: boolean, email?: string, name?: string) => {
      setState((prev) => {
        const cleanEmail = email?.trim();
        const cleanName = name?.trim();
        const nextSettings: StudioSettings =
          enabled && cleanEmail
            ? { ...prev.settings, cofounderEmail: cleanEmail, updatedAt: new Date().toISOString() }
            : prev.settings;
        if (isAdminAuthenticated && enabled && cleanEmail) {
          saveStudioSettingsToFirestore(nextSettings).catch(() => {});
        }
        return {
          ...prev,
          settings: nextSettings,
          events: prev.events.map((evt) =>
            evt.id === eventId
              ? {
                  ...evt,
                  cofounderAccessEnabled: enabled,
                  ...(cleanEmail !== undefined ? { cofounderEmail: cleanEmail } : {}),
                  ...(cleanName !== undefined ? { cofounderName: cleanName } : {}),
                }
              : evt
          ),
        };
      });
      toast(
        enabled
          ? 'Acceso cofundadora Arte y Asana activado.'
          : 'Acceso cofundadora Arte y Asana desactivado.',
        enabled ? 'success' : 'calm'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const addDropInToSession = useCallback(
    (
      sessionId: string,
      name: string,
      phone: string,
      injuryNote = '',
      method: PaymentMethod = 'CASH'
    ) => {
      setState((prev) => {
        const sess = prev.sessions.find((s) => s.id === sessionId);
        if (!sess) return prev;
        if (sess.occupiedCount >= sess.capacity) {
          toast('No quedan plazas (14/14).', 'warning');
          return prev;
        }
        const nowIso = new Date().toISOString();
        const b = {
          id: `${sessionId}_drop_${Date.now()}`,
          sessionId,
          studentId: `drop-${Date.now()}`,
          studentName: name,
          bookingType: 'DROP_IN' as const,
          status: 'CONFIRMED' as const,
          hasInjuryAlert: Boolean(injuryNote.trim()),
          injurySafetyNote: injuryNote.trim(),
          quotaConsumed: false,
          isFifthWeekDropIn: false,
          createdAt: nowIso,
        };
        const fin: FinanceEntry = {
          id: `fin-drop-${Date.now()}`,
          type: 'INCOME',
          module: 'SHALETA',
          category: 'CLASE_SUELTA',
          accountingMonth: sess.billingMonth,
          accountingYear: Number(sess.billingMonth.slice(0, 4)) || new Date().getFullYear(),
          amountCents: prev.settings.pricing.dropInCents,
          paymentStatus: 'PAID',
          paymentMethod: method,
          description: `Clase suelta 10 € (${paymentMethodLabel(method)}) · ${name} (${phone})`,
          createdAt: nowIso,
        };
        if (isAdminAuthenticated) saveFinanceEntryToFirestore(fin).catch(() => {});
        return {
          ...prev,
          sessions: prev.sessions.map((s) =>
            s.id === sessionId
              ? {
                  ...s,
                  occupiedCount: s.occupiedCount + 1,
                  confirmedCount: s.confirmedCount + 1,
                  bookings: [...s.bookings, b],
                }
              : s
          ),
          financeEntries: [fin, ...prev.financeEntries],
        };
      });
      toast(`Clase suelta añadida (+10 € · ${paymentMethodLabel(method)}).`, 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const upsertRetreatHouse = useCallback(
    (house: RetreatHouse) => {
      setState((prev) => {
        const exists = prev.houses.some((h) => h.id === house.id);
        return {
          ...prev,
          houses: exists
            ? prev.houses.map((h) => (h.id === house.id ? house : h))
            : [house, ...prev.houses],
        };
      });
      if (isAdminAuthenticated) saveHouseToFirestore(house).catch(() => {});
      toast('Casa guardada en el catálogo.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const deleteRetreatHouse = useCallback(
    (houseId: string) => {
      setState((prev) => ({
        ...prev,
        houses: prev.houses.filter((h) => h.id !== houseId),
      }));
      toast('Casa eliminada del catálogo.', 'calm');
    },
    [toast]
  );

  const upsertEvent = useCallback(
    (evt: StudioEvent) => {
      setState((prev) => {
        const exists = prev.events.some((e) => e.id === evt.id);
        return {
          ...prev,
          events: exists
            ? prev.events.map((e) => (e.id === evt.id ? evt : e))
            : [evt, ...prev.events],
        };
      });
      toast('Evento guardado.', 'success');
    },
    [toast]
  );

  const eventKindToModule = (kind: StudioEvent['kind']): FinanceEntry['module'] => {
    if (kind === 'RETREAT') return 'RETREAT';
    if (kind === 'ARTE_Y_ASANA') return 'ARTE_Y_ASANA';
    if (kind === 'SUNDAY_GALLECS') return 'SUNDAY_GALLECS';
    if (kind === 'PRIVATE_EVENT') return 'PRIVATE';
    return 'SUNDAY_INDOOR';
  };

  const addParticipantToEventAdmin = useCallback(
    (
      eventId: string,
      payload: {
        existingStudentId?: string;
        fullName: string;
        phoneE164: string;
        dietaryIntolerances?: string[];
        dietaryNotes?: string;
        injuries?: string;
        paymentMethod: PaymentMethod;
        paymentMode: 'PAID' | 'DEPOSIT' | 'PENDING' | 'INTERESTED';
        amountCents?: number;
      }
    ) => {
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;
        const linked = payload.existingStudentId
          ? prev.students.find((s) => s.id === payload.existingStudentId)
          : undefined;
        const nowIso = new Date().toISOString();
        const pid = `p-adm-${Date.now()}`;
        const fullName = payload.fullName.trim() || linked?.fullName || 'Asistente';
        const phoneE164 = payload.phoneE164.trim() || linked?.phoneE164 || '';
        const injuries = payload.injuries ?? linked?.injuries ?? '';
        const dietaryIntolerances = payload.dietaryIntolerances ?? linked?.dietaryIntolerances ?? [];
        const dietaryNotes = payload.dietaryNotes ?? linked?.dietaryNotes ?? '';

        const rosterStatus: EventParticipantOp['rosterStatus'] =
          payload.paymentMode === 'PAID' || payload.paymentMode === 'DEPOSIT'
            ? 'CONFIRMED'
            : payload.paymentMode === 'PENDING'
              ? 'PENDING_VERIFICATION'
              : 'INTERESTED';

        const agreed = evt.priceCents;
        const paidCents =
          payload.paymentMode === 'PAID'
            ? (payload.amountCents ?? agreed)
            : payload.paymentMode === 'DEPOSIT'
              ? (payload.amountCents ?? evt.depositCents)
              : 0;
        const balanceDueCents = Math.max(0, agreed - paidCents);
        const billingStatus: 'PAID' | 'PARTIAL' | 'PENDING_VERIFICATION' | 'UPCOMING' =
          payload.paymentMode === 'PAID'
            ? paidCents >= agreed
              ? 'PAID'
              : 'PARTIAL'
            : payload.paymentMode === 'DEPOSIT'
              ? 'PARTIAL'
              : payload.paymentMode === 'PENDING'
                ? 'PENDING_VERIFICATION'
                : 'UPCOMING';

        const newP: EventParticipantOp = {
          id: pid,
          eventId,
          userId: linked?.id ?? payload.existingStudentId,
          fullName,
          phoneE164,
          rosterStatus,
          hasInjuryAlert: Boolean(injuries),
          injurySafetyNote: injuries,
          dietaryIntolerances,
          dietaryNotes,
          checkedIn: false,
          transferCount: 0,
          createdAt: nowIso,
        };

        const newB = {
          participantId: pid,
          eventId,
          userId: newP.userId,
          agreedPriceCents: agreed,
          roomSupplementCents: 0,
          depositPaidCents: paidCents,
          balancePaidCents: 0,
          refundedCents: 0,
          balanceDueCents,
          paymentStatus: billingStatus,
          paymentTrack: 'MANUAL_ASSISTED' as const,
          paymentMethod: payload.paymentMethod,
        };

        const nextParticipants = [...evt.participants, newP];
        const nextConfirmed = evt.confirmedCount + (rosterStatus === 'CONFIRMED' ? 1 : 0);
        const nextPending =
          evt.pendingVerificationCount + (rosterStatus === 'PENDING_VERIFICATION' ? 1 : 0);
        const nextOccupied =
          evt.occupiedCount + (rosterStatus === 'INTERESTED' ? 0 : 1);

        let nextStatus = evt.status;
        if (evt.kind === 'SUNDAY_INDOOR' || evt.kind === 'SUNDAY_GALLECS') {
          const quorumCount = nextParticipants.filter(
            (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'INTERESTED'
          ).length;
          if (quorumCount >= evt.minParticipants && evt.status === 'OPEN') {
            nextStatus = 'QUORUM_MET';
          }
        }

        let nextFinance = prev.financeEntries;
        if (paidCents > 0) {
          const finEntry: FinanceEntry = {
            id: `fin-adm-${eventId}-${pid}`,
            type: 'INCOME',
            module: eventKindToModule(evt.kind),
            category: payload.paymentMode === 'DEPOSIT' ? 'SENAL_EVENTO' : 'PAGO_EVENTO',
            accountingMonth: evt.accountingMonth,
            accountingYear: Number(evt.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
            amountCents: paidCents,
            paymentStatus: 'PAID',
            paymentMethod: payload.paymentMethod,
            description: `${evt.title} · ${fullName} (${paymentMethodLabel(payload.paymentMethod)})`,
            sourceId: pid,
            createdAt: nowIso,
          };
          if (isAdminAuthenticated) saveFinanceEntryToFirestore(finEntry).catch(() => {});
          nextFinance = [finEntry, ...prev.financeEntries];
        }

        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  status: nextStatus,
                  occupiedCount: nextOccupied,
                  confirmedCount: nextConfirmed,
                  pendingVerificationCount: nextPending,
                  participants: nextParticipants,
                  participantBilling: { ...e.participantBilling, [pid]: newB },
                }
              : e
          ),
          financeEntries: nextFinance,
        };
      });
      toast(
        payload.paymentMode === 'INTERESTED'
          ? 'Persona añadida a la lista de interés del evento.'
          : `Asistente añadida (${paymentMethodLabel(payload.paymentMethod)}).`,
        'success'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const requestSundayMandatoryPayment = useCallback(
    (eventId: string) => {
      let interestedCount = 0;
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;
        const interested = evt.participants.filter((p) => p.rosterStatus === 'INTERESTED');
        interestedCount = interested.length;
        const nowIso = new Date().toISOString();
        const notifs: AppNotification[] = [];

        if (interested.some((p) => p.userId)) {
          interested.forEach((p, idx) => {
            if (!p.userId) return;
            notifs.push({
              id: `not-payreq-${Date.now()}-${idx}`,
              recipientScope: 'STUDENT',
              recipientId: p.userId,
              title: `Pago obligatorio · ${evt.title}`,
              body: `Se ha alcanzado el mínimo (≥${evt.minParticipants}). Por favor confirma tu plaza por Bizum (${prev.settings.bizumPhone}), efectivo o transferencia.`,
              kind: 'QUORUM_ALERT',
              senderRole: 'ADMIN',
              senderName: prev.settings.founderName,
              read: false,
              createdAt: nowIso,
            });
          });
        }

        notifs.push({
          id: `not-payreq-all-${Date.now()}`,
          recipientScope: 'ALL_STUDENTS',
          title: `Quórum completado · ${evt.title}`,
          body: `¡Somos ≥${evt.minParticipants}! Quienes os anotasteis en la encuesta podéis completar el pago para asegurar vuestra plaza.`,
          kind: 'QUORUM_ALERT',
          senderRole: 'ADMIN',
          senderName: prev.settings.founderName,
          read: false,
          createdAt: nowIso,
        });

        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId && e.status === 'OPEN' ? { ...e, status: 'QUORUM_MET' as const } : e
          ),
          notifications: [...notifs, ...prev.notifications],
        };
      });
      toast(
        interestedCount > 0
          ? `Aviso de pago obligatorio enviado (${interestedCount} en encuesta).`
          : 'Aviso de quórum y pago obligatorio enviado.',
        'success'
      );
    },
    [toast]
  );

  const cancelSundayWithRefunds = useCallback(
    (eventId: string) => {
      let refundCount = 0;
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;
        const nowIso = new Date().toISOString();
        const nextBilling = { ...evt.participantBilling };
        const reversalEntries: FinanceEntry[] = [];
        const refundedIds = new Set<string>();

        for (const p of evt.participants) {
          const b = evt.participantBilling[p.id];
          if (!b || b.transferredOut) continue;
          const paid = b.depositPaidCents + b.balancePaidCents;
          if (paid > 0) {
            refundCount += 1;
            refundedIds.add(p.id);
            nextBilling[p.id] = {
              ...b,
              refundedCents: paid,
              balanceDueCents: 0,
              paymentStatus: 'REFUNDED',
            };
            const revEntry: FinanceEntry = {
              id: `fin-ref-${Date.now()}-${p.id}`,
              type: 'EXPENSE',
              module: evt.kind === 'SUNDAY_GALLECS' ? 'SUNDAY_GALLECS' : 'SUNDAY_INDOOR',
              category: 'REEMBOLSO',
              accountingMonth: evt.accountingMonth,
              accountingYear: Number(evt.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
              amountCents: paid,
              paymentStatus: 'PENDING',
              paymentMethod: b.paymentMethod,
              description: `Reembolso pendiente · ${evt.title} (${p.fullName})`,
              sourceId: p.id,
              createdAt: nowIso,
            };
            reversalEntries.push(revEntry);
            if (isAdminAuthenticated) saveFinanceEntryToFirestore(revEntry).catch(() => {});
          }
        }

        const notif: AppNotification = {
          id: `not-canc-${Date.now()}`,
          recipientScope: 'ALL_STUDENTS',
          title: `Domingo cancelado · ${evt.title}`,
          body: `No se alcanzó el mínimo de ${evt.minParticipants} personas. Gestionaremos la devolución íntegra a todas las personas que habían pagado.`,
          kind: 'GROUP_ANNOUNCEMENT',
          senderRole: 'ADMIN',
          senderName: prev.settings.founderName,
          read: false,
          createdAt: nowIso,
        };

        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  status: 'CANCELLED' as const,
                  participants: e.participants.map((p) => ({
                    ...p,
                    rosterStatus: 'CANCELLED' as const,
                    ...(refundedIds.has(p.id) ? { refundPending: true } : {}),
                  })),
                  participantBilling: nextBilling,
                }
              : e
          ),
          financeEntries: [...reversalEntries, ...prev.financeEntries],
          notifications: [notif, ...prev.notifications],
        };
      });
      toast(
        refundCount > 0
          ? `Domingo cancelado. ${refundCount} reembolsos pendientes registrados en Finanzas.`
          : 'Domingo cancelado y aviso enviado.',
        'warning'
      );
    },
    [isAdminAuthenticated, toast]
  );

  const createMonthlySundayPoll = useCallback(
    (args: {
      yearMonth: string;
      sundayConfigs: {
        dateKey: string;
        kind: 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS';
        enabled: boolean;
        title?: string;
        startTime?: string;
        endTime?: string;
        priceCents?: number;
      }[];
      notifyStudents?: boolean;
    }): number => {
      let createdCount = 0;
      const monthLabel = formatMonthYearLabel(args.yearMonth, 'es');
      setState((prev) => {
        const existingActiveDates = new Set(
          prev.events
            .filter(
              (e) =>
                (e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS') &&
                e.status !== 'CANCELLED'
            )
            .map((e) => e.startDate)
        );
        const nowIso = new Date().toISOString();
        const createdEvents: StudioEvent[] = [];

        for (const cfg of args.sundayConfigs) {
          if (!cfg.enabled) continue;
          if (!cfg.dateKey.startsWith(args.yearMonth)) continue;
          if (existingActiveDates.has(cfg.dateKey)) continue;
          const isIndoor = cfg.kind === 'SUNDAY_INDOOR';
          const priceCents =
            typeof cfg.priceCents === 'number' && cfg.priceCents >= 0
              ? cfg.priceCents
              : isIndoor
                ? 2000
                : 1500;
          const defaultTitle = isIndoor
            ? `Domingo en Sala · ${formatHumanDate(cfg.dateKey, 'es')}`
            : `Domingo en Gallecs · ${formatHumanDate(cfg.dateKey, 'es')}`;

          createdEvents.push({
            id: `evt-sun-${cfg.dateKey}-${isIndoor ? 'sala' : 'gallecs'}`,
            kind: cfg.kind,
            isPublic: true,
            title: cfg.title?.trim() || defaultTitle,
            summary: isIndoor
              ? 'Sesión dominical en Espai Shaleta dentro de la encuesta mensual.'
              : 'Práctica al aire libre en Gallecs dentro de la encuesta mensual.',
            description: isIndoor
              ? 'Sesión de domingo en sala cálida. Mínimo 7 personas y máximo 14. Vota en la encuesta mensual; al llegar a 7 el pago es obligatorio. Si no se llega al mínimo devolvemos el importe.'
              : 'Práctica orgánica al aire libre en Gallecs. Trae tu esterilla, agua y ropa cómoda. Mínimo 7 personas para confirmarse. En caso de lluvia ofrecemos reembolso o bono.',
            coverImageUrl: isIndoor ? '/images/sunday-sala.jpg' : '/images/gallecs-outdoor.jpg',
            startDate: cfg.dateKey,
            endDate: cfg.dateKey,
            startTime: cfg.startTime || (isIndoor ? '10:30' : '09:30'),
            endTime: cfg.endTime || (isIndoor ? '12:00' : '11:00'),
            nights: 0,
            accountingMonth: args.yearMonth,
            status: 'OPEN',
            minParticipants: 7,
            maxParticipants: isIndoor ? 14 : null,
            occupiedCount: 0,
            confirmedCount: 0,
            pendingVerificationCount: 0,
            priceCents,
            depositCents: priceCents,
            targetMinProfitCents: 0,
            roomCostCents: isIndoor ? prev.settings.hourlyRoomCostCents : 0,
            includeTaxAndFees: false,
            ivaRate: 0.21,
            gatewayFeeRate: 0.015,
            gatewayFeeFixedCents: 25,
            collaboratorMode: 'NONE',
            collaboratorValue: 0,
            organizersCount: 1,
            location: isIndoor
              ? {
                  publicArea: 'Mollet del Vallès · Espai Shaleta',
                  exactName: 'Espai Shaleta (Sala Principal)',
                  address: prev.settings.studioLocation.address,
                  googleMapsUrl: prev.settings.studioLocation.googleMapsUrl,
                  accessNotes: 'Sala calefactada con suelo de roble y material incluido.',
                }
              : {
                  publicArea: 'Espai Rural de Gallecs',
                  exactName: 'Prado junto a Santa Maria de Gallecs',
                  address: 'Camí de Gallecs, 08100 Mollet del Vallès, Barcelona',
                  googleMapsUrl: 'https://maps.google.com/?q=Santa+Maria+de+Gallecs',
                  accessNotes: 'Punto de encuentro junto a la iglesia románica de Santa Maria.',
                },
            locationVisibility: 'PUBLIC',
            canvaAsset: null,
            assignedCoachIds: ['coach-ina'],
            coachNames: [prev.settings.founderName],
            cancellationPolicy: 'NO_CANCELLATION',
            rooms: [],
            scheduleItems: [],
            expenses: isIndoor
              ? [
                  {
                    id: `ex-sun-${cfg.dateKey}-room`,
                    label: 'Alquiler sala domingo (1 h)',
                    category: 'ROOM_RENT',
                    costMode: 'FIXED',
                    includesOrganizers: false,
                    estimatedAmountCents: prev.settings.hourlyRoomCostCents,
                    paidAmountCents: 0,
                    paymentStatus: 'PENDING',
                  },
                ]
              : [],
            participants: [],
            participantBilling: {},
            createdAt: nowIso,
          });
          existingActiveDates.add(cfg.dateKey);
        }

        createdCount = createdEvents.length;
        if (createdCount === 0) return prev;

        const nextNotifs =
          args.notifyStudents !== false
            ? [
                {
                  id: `not-poll-${Date.now()}`,
                  recipientScope: 'ALL_STUDENTS' as const,
                  title: `Encuesta de Domingos · ${monthLabel}`,
                  body: `Ya puedes marcar los ${createdCount} domingos de ${monthLabel} que te van bien en Clases → Domingos. Mínimo 7 personas por sesión.`,
                  kind: 'QUORUM_ALERT' as const,
                  senderRole: 'ADMIN' as const,
                  senderName: prev.settings.founderName,
                  read: false,
                  createdAt: nowIso,
                },
                ...prev.notifications,
              ]
            : prev.notifications;

        return {
          ...prev,
          events: [...prev.events, ...createdEvents].sort((a, b) =>
            a.startDate.localeCompare(b.startDate)
          ),
          notifications: nextNotifs,
        };
      });

      if (createdCount > 0) {
        toast(`Encuesta publicada con ${createdCount} domingos de ${monthLabel}.`, 'success');
      } else {
        toast(`Todos los domingos seleccionados de ${monthLabel} ya estaban publicados.`, 'calm');
      }
      return createdCount;
    },
    [toast]
  );

  const computeExpenseTotalCents = (evt: StudioEvent, ex: EventExpense): number => {
    if (ex.costMode === 'FIXED') return ex.estimatedAmountCents;
    const activePax = evt.participants.filter(
      (p) =>
        p.rosterStatus === 'CONFIRMED' ||
        p.rosterStatus === 'PENDING_VERIFICATION' ||
        p.rosterStatus === 'ABSENCE_NO_REFUND'
    ).length;
    return ex.estimatedAmountCents * (activePax + (ex.includesOrganizers ? evt.organizersCount : 0));
  };

  const updateEventFinancialsConfig = useCallback(
    (
      eventId: string,
      patch: Partial<
        Pick<
          StudioEvent,
          | 'priceCents'
          | 'depositCents'
          | 'targetMinProfitCents'
          | 'roomCostCents'
          | 'includeTaxAndFees'
          | 'collaboratorMode'
          | 'collaboratorValue'
          | 'organizersCount'
          | 'houseSnapshot'
          | 'houseId'
          | 'nights'
          | 'maxParticipants'
          | 'minParticipants'
          | 'location'
          | 'locationVisibility'
          | 'canvaAsset'
          | 'rainAlertTriggered'
          | 'isPublic'
        >
      >
    ) => {
      setState((prev) => {
        const target = prev.events.find((e) => e.id === eventId);
        let nextFinance = prev.financeEntries;
        if (target && patch.roomCostCents !== undefined && target.kind === 'SUNDAY_INDOOR') {
          const finId = `fin-room-${eventId}`;
          const entry: FinanceEntry = {
            id: finId,
            type: 'EXPENSE',
            module: 'SUNDAY_INDOOR',
            category: 'COSTES_SALA',
            accountingMonth: target.accountingMonth,
            accountingYear: Number(target.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
            amountCents: patch.roomCostCents,
            paymentStatus: 'PAID',
            description: `Coste sala · ${target.title}`,
            sourceId: eventId,
            createdAt: new Date().toISOString(),
          };
          const exists = prev.financeEntries.some((f) => f.id === finId);
          nextFinance = exists
            ? prev.financeEntries.map((f) => (f.id === finId ? entry : f))
            : [entry, ...prev.financeEntries];
        }
        return {
          ...prev,
          events: prev.events.map((e) => {
            if (e.id !== eventId) return e;
            const nextExpenses =
              patch.roomCostCents !== undefined && e.kind === 'SUNDAY_INDOOR'
                ? e.expenses.map((ex) =>
                    ex.category === 'ROOM_RENT'
                      ? { ...ex, estimatedAmountCents: patch.roomCostCents!, paidAmountCents: patch.roomCostCents! }
                      : ex
                  )
                : e.expenses;
            return { ...e, ...patch, expenses: nextExpenses };
          }),
          financeEntries: nextFinance,
        };
      });
    },
    []
  );

  const upsertEventExpense = useCallback(
    (eventId: string, expense: EventExpense) => {
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;
        const totalCents = computeExpenseTotalCents(evt, expense);
        const finId = `fin-evtexp-${eventId}-${expense.id}`;
        const finEntry: FinanceEntry = {
          id: finId,
          type: 'EXPENSE',
          module: eventKindToModule(evt.kind),
          category: expense.category,
          accountingMonth: evt.accountingMonth,
          accountingYear: Number(evt.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
          amountCents: totalCents,
          paymentStatus: expense.paymentStatus === 'PAID' ? 'PAID' : 'PENDING',
          description: `${expense.label} · ${evt.title}`,
          sourceId: expense.id,
          createdAt: new Date().toISOString(),
        };
        if (isAdminAuthenticated) saveFinanceEntryToFirestore(finEntry).catch(() => {});
        const finExists = prev.financeEntries.some((f) => f.id === finId);
        return {
          ...prev,
          events: prev.events.map((e) => {
            if (e.id !== eventId) return e;
            const exists = e.expenses.some((x) => x.id === expense.id);
            return {
              ...e,
              expenses: exists
                ? e.expenses.map((x) => (x.id === expense.id ? expense : x))
                : [...e.expenses, expense],
            };
          }),
          financeEntries: finExists
            ? prev.financeEntries.map((f) => (f.id === finId ? finEntry : f))
            : [finEntry, ...prev.financeEntries],
        };
      });
      toast('Gasto actualizado y sincronizado en Finanzas.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const deleteEventExpense = useCallback(
    (eventId: string, expenseId: string) => {
      const finId = `fin-evtexp-${eventId}-${expenseId}`;
      setState((prev) => ({
        ...prev,
        events: prev.events.map((e) =>
          e.id === eventId ? { ...e, expenses: e.expenses.filter((x) => x.id !== expenseId) } : e
        ),
        financeEntries: prev.financeEntries.filter((f) => f.id !== finId),
      }));
      toast('Gasto eliminado del evento y del balance.', 'calm');
    },
    [toast]
  );

  const toggleEventExpensePaid = useCallback(
    (eventId: string, expenseId: string) => {
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        const ex = evt?.expenses.find((x) => x.id === expenseId);
        if (!evt || !ex) return prev;
        const total = computeExpenseTotalCents(evt, ex);
        const nextStatus: 'PAID' | 'PENDING' = ex.paymentStatus === 'PAID' ? 'PENDING' : 'PAID';
        const nextPaid = nextStatus === 'PAID' ? total : 0;
        const finId = `fin-evtexp-${eventId}-${expenseId}`;
        const finEntry: FinanceEntry = {
          id: finId,
          type: 'EXPENSE',
          module: eventKindToModule(evt.kind),
          category: ex.category,
          accountingMonth: evt.accountingMonth,
          accountingYear: Number(evt.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
          amountCents: total,
          paymentStatus: nextStatus,
          description: `${ex.label} · ${evt.title}`,
          sourceId: expenseId,
          createdAt: new Date().toISOString(),
        };
        if (isAdminAuthenticated) saveFinanceEntryToFirestore(finEntry).catch(() => {});
        const finExists = prev.financeEntries.some((f) => f.id === finId);
        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  expenses: e.expenses.map((item) =>
                    item.id === expenseId
                      ? { ...item, paidAmountCents: nextPaid, paymentStatus: nextStatus }
                      : item
                  ),
                }
              : e
          ),
          financeEntries: finExists
            ? prev.financeEntries.map((f) => (f.id === finId ? finEntry : f))
            : [finEntry, ...prev.financeEntries],
        };
      });
      toast('Estado del gasto actualizado en Finanzas.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const assignParticipantRoom = useCallback(
    (eventId: string, participantId: string, roomId: string) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((e) => {
          if (e.id !== eventId) return e;
          const roomObj = e.rooms.find((r) => r.roomId === roomId);
          const nextRooms: EventRoomAssignment[] = e.rooms.map((r) => {
            const without = r.assignedParticipantIds.filter((id) => id !== participantId);
            if (r.roomId === roomId) {
              return { ...r, assignedParticipantIds: [...without, participantId] };
            }
            return { ...r, assignedParticipantIds: without };
          });
          const b = e.participantBilling[participantId];
          const supp = roomObj?.supplementCents ?? 0;
          return {
            ...e,
            rooms: nextRooms,
            participants: e.participants.map((p) =>
              p.id === participantId ? { ...p, roomId } : p
            ),
            participantBilling: b
              ? {
                  ...e.participantBilling,
                  [participantId]: {
                    ...b,
                    roomSupplementCents: supp,
                    balanceDueCents: Math.max(
                      0,
                      b.agreedPriceCents + supp - b.depositPaidCents - b.balancePaidCents
                    ),
                  },
                }
              : e.participantBilling,
          };
        }),
      }));
      toast('Habitación asignada.', 'success');
    },
    [toast]
  );

  const markParticipantBalancePaid = useCallback(
    (eventId: string, participantId: string, method?: PaymentMethod) => {
      const resolvedMethod: PaymentMethod = method ?? 'BIZUM_P2P';
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        const b = evt?.participantBilling[participantId];
        const p = evt?.participants.find((x) => x.id === participantId);
        if (!evt || !b || !p) return prev;
        const due = b.balanceDueCents;
        const nowIso = new Date().toISOString();
        const mod = eventKindToModule(evt.kind);
        const useMethod: PaymentMethod = method ?? b.paymentMethod ?? resolvedMethod;
        const entry: FinanceEntry | null =
          due > 0
            ? {
                id: `fin-bal-${eventId}-${participantId}`,
                type: 'INCOME',
                module: mod,
                category: 'RESTO_PAGO',
                accountingMonth: evt.accountingMonth,
                accountingYear: Number(evt.accountingMonth.slice(0, 4)) || new Date().getFullYear(),
                amountCents: due,
                paymentStatus: 'PAID',
                paymentMethod: useMethod,
                description: `Resto pagado (${paymentMethodLabel(useMethod)}) · ${evt.title} (${p.fullName})`,
                createdAt: nowIso,
              }
            : null;
        if (entry && isAdminAuthenticated) saveFinanceEntryToFirestore(entry).catch(() => {});
        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  participantBilling: {
                    ...e.participantBilling,
                    [participantId]: {
                      ...b,
                      balancePaidCents: b.balancePaidCents + due,
                      balanceDueCents: 0,
                      paymentMethod: useMethod,
                      paymentStatus: 'PAID',
                    },
                  },
                }
              : e
          ),
          financeEntries: entry
            ? [entry, ...prev.financeEntries.filter((f) => f.id !== entry.id)]
            : prev.financeEntries,
        };
      });
      toast('Resto marcado como pagado y sumado a Finanzas.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const upsertScheduleItem = useCallback(
    (eventId: string, item: EventScheduleItem) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((e) => {
          if (e.id !== eventId) return e;
          const exists = e.scheduleItems.some((s) => s.id === item.id);
          const next = exists
            ? e.scheduleItems.map((s) => (s.id === item.id ? item : s))
            : [...e.scheduleItems, item];
          next.sort((a, b) => a.dayIndex - b.dayIndex || a.startTime.localeCompare(b.startTime));
          return { ...e, scheduleItems: next };
        }),
      }));
      toast('Actividad del programa guardada.', 'success');
    },
    [toast]
  );

  const deleteScheduleItem = useCallback((eventId: string, itemId: string) => {
    setState((prev) => ({
      ...prev,
      events: prev.events.map((e) =>
        e.id === eventId
          ? { ...e, scheduleItems: e.scheduleItems.filter((s) => s.id !== itemId) }
          : e
      ),
    }));
  }, []);

  const transferSundaySpotAdmin = useCallback(
    (
      eventId: string,
      oldParticipantId: string,
      friendName: string,
      friendPhoneE164: string,
      friendDietaryNotes = ''
    ) => {
      setState((prev) => ({
        ...prev,
        events: prev.events.map((e) => {
          if (e.id !== eventId) return e;
          const oldP = e.participants.find((p) => p.id === oldParticipantId);
          const oldB = e.participantBilling[oldParticipantId];
          if (!oldP || !oldB) return e;
          const newPid = `p-tr-${Date.now()}`;
          const newP: EventParticipantOp = {
            id: newPid,
            eventId,
            fullName: friendName,
            phoneE164: friendPhoneE164,
            rosterStatus: 'CONFIRMED',
            hasInjuryAlert: false,
            injurySafetyNote: '',
            dietaryIntolerances: [],
            dietaryNotes: friendDietaryNotes,
            checkedIn: false,
            transferredFromName: oldP.fullName,
            transferCount: 1,
            createdAt: new Date().toISOString(),
          };
          return {
            ...e,
            participants: [
              ...e.participants.map((p) =>
                p.id === oldParticipantId
                  ? {
                      ...p,
                      rosterStatus: 'TRANSFERRED_OUT' as const,
                      transferRequest: p.transferRequest
                        ? { ...p.transferRequest, status: 'APPROVED' as const }
                        : null,
                    }
                  : p
              ),
              newP,
            ],
            participantBilling: {
              ...e.participantBilling,
              [oldParticipantId]: { ...oldB, transferredOut: true },
              [newPid]: {
                participantId: newPid,
                eventId,
                agreedPriceCents: 0,
                roomSupplementCents: 0,
                depositPaidCents: 0,
                balancePaidCents: 0,
                refundedCents: 0,
                balanceDueCents: 0,
                paymentStatus: 'COVERED_BY_TRANSFER',
              },
            },
          };
        }),
      }));
      toast(`Plaza cedida a ${friendName} (sin doble cobro).`, 'success');
    },
    [toast]
  );

  const cancelSundayEventAdmin = useCallback(
    (eventId: string, resolution: 'REFUND' | 'VOUCHER') => {
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        if (!evt) return prev;
        const newVouchers: SundayVoucherCredit[] = [];
        const reversalEntries: FinanceEntry[] = [];
        const nextBilling = { ...evt.participantBilling };

        for (const p of evt.participants) {
          const b = evt.participantBilling[p.id];
          if (!b || b.transferredOut) continue;
          const paid = b.depositPaidCents + b.balancePaidCents;
          if (resolution === 'REFUND' && paid > 0) {
            nextBilling[p.id] = { ...b, refundedCents: paid, paymentStatus: 'REFUNDED' };
            reversalEntries.push({
              id: `fin-ref-${Date.now()}-${p.id}`,
              type: 'EXPENSE',
              module: evt.kind === 'SUNDAY_GALLECS' ? 'SUNDAY_GALLECS' : 'SUNDAY_INDOOR',
              category: 'REEMBOLSO',
              accountingMonth: evt.accountingMonth,
              accountingYear: new Date().getFullYear(),
              amountCents: paid,
              paymentStatus: 'PAID',
              description: `Reembolso ${evt.title} · ${p.fullName}`,
              createdAt: new Date().toISOString(),
            });
          } else if (resolution === 'VOUCHER' && paid > 0) {
            nextBilling[p.id] = { ...b, paymentStatus: 'CREDIT_ISSUED' };
            newVouchers.push({
              id: `vc-${Date.now()}-${p.id}`,
              studentId: p.userId ?? p.id,
              studentName: p.fullName,
              originEventId: evt.id,
              originEventTitle: evt.title,
              amountCents: paid,
              status: 'AVAILABLE',
              createdAt: new Date().toISOString(),
            });
          }
        }

        return {
          ...prev,
          events: prev.events.map((e) =>
            e.id === eventId
              ? {
                  ...e,
                  status: 'CANCELLED',
                  participants: e.participants.map((p) => ({ ...p, rosterStatus: 'CANCELLED' })),
                  participantBilling: nextBilling,
                }
              : e
          ),
          vouchers: [...newVouchers, ...prev.vouchers],
          financeEntries: [...reversalEntries, ...prev.financeEntries],
        };
      });
      toast(
        resolution === 'REFUND'
          ? 'Domingo cancelado y reembolsos registrados.'
          : 'Domingo cancelado y bonos emitidos a las asistentes.',
        'warning'
      );
    },
    [toast]
  );

  const updateInquiryStatus = useCallback(
    (inquiryId: string, status: ServiceInquiry['status'], quotedAmountCents?: number) => {
      setState((prev) => {
        const inq = prev.inquiries.find((i) => i.id === inquiryId);
        const addIncome =
          status === 'CONFIRMED' && inq && inq.status !== 'CONFIRMED' && (quotedAmountCents ?? inq.quotedAmountCents);
        const nextFinance = addIncome
          ? [
              {
                id: `fin-prv-${Date.now()}`,
                type: 'INCOME' as const,
                module: 'PRIVATE' as const,
                category: inq.serviceType,
                accountingMonth: new Date().toISOString().slice(0, 7),
                accountingYear: new Date().getFullYear(),
                amountCents: quotedAmountCents ?? inq.quotedAmountCents ?? 0,
                paymentStatus: 'PAID' as const,
                description: `Evento privado · ${inq.requesterName}`,
                createdAt: new Date().toISOString(),
              },
              ...prev.financeEntries,
            ]
          : prev.financeEntries;
        return {
          ...prev,
          inquiries: prev.inquiries.map((i) =>
            i.id === inquiryId
              ? { ...i, status, quotedAmountCents: quotedAmountCents ?? i.quotedAmountCents }
              : i
          ),
          financeEntries: nextFinance,
        };
      });
      toast('Estado de solicitud actualizado.', 'success');
    },
    [toast]
  );

  const addFinanceEntry = useCallback(
    (entry: Omit<FinanceEntry, 'id' | 'createdAt'>) => {
      const next: FinanceEntry = {
        ...entry,
        id: `fin-${Date.now()}`,
        createdAt: new Date().toISOString(),
      };
      setState((prev) => ({ ...prev, financeEntries: [next, ...prev.financeEntries] }));
      if (isAdminAuthenticated) saveFinanceEntryToFirestore(next).catch(() => {});
      toast('Movimiento añadido al balance.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const toggleFinanceEntryPaid = useCallback(
    (entryId: string) => {
      setState((prev) => {
        const target = prev.financeEntries.find((e) => e.id === entryId);
        if (!target) return prev;
        const nextStatus: 'PAID' | 'PENDING' = target.paymentStatus === 'PAID' ? 'PENDING' : 'PAID';
        const updated: FinanceEntry = { ...target, paymentStatus: nextStatus };
        if (isAdminAuthenticated) saveFinanceEntryToFirestore(updated).catch(() => {});
        return {
          ...prev,
          financeEntries: prev.financeEntries.map((e) => (e.id === entryId ? updated : e)),
        };
      });
      toast('Balance actualizado.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const deleteFinanceEntry = useCallback(
    (entryId: string) => {
      setState((prev) => ({
        ...prev,
        financeEntries: prev.financeEntries.filter((e) => e.id !== entryId),
      }));
      toast('Movimiento eliminado del balance.', 'calm');
    },
    [toast]
  );

  const updateStudioSettings = useCallback(
    (settings: StudioSettings) => {
      const updated = { ...settings, updatedAt: new Date().toISOString() };
      const currentMonth = new Date().toISOString().slice(0, 7);
      setState((prev) => ({
        ...prev,
        settings: updated,
        financeEntries:
          updated.hourlyRoomCostCents !== prev.settings.hourlyRoomCostCents
            ? syncAutoRoomCostEntry(
                prev.sessions,
                updated.closures,
                currentMonth,
                updated.hourlyRoomCostCents,
                prev.financeEntries
              )
            : prev.financeEntries,
      }));
      if (isAdminAuthenticated) saveStudioSettingsToFirestore(updated).catch(() => {});
      toast('Configuración de Shaleta guardada.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const upsertGalleryItem = useCallback(
    (item: GalleryItem) => {
      setState((prev) => {
        const exists = prev.gallery.some((g) => g.id === item.id);
        return {
          ...prev,
          gallery: exists
            ? prev.gallery.map((g) => (g.id === item.id ? item : g))
            : [...prev.gallery, item],
        };
      });
      if (isAdminAuthenticated) saveGalleryItemToFirestore(item).catch(() => {});
      toast('Imagen guardada en la galería.', 'success');
    },
    [isAdminAuthenticated, toast]
  );

  const deleteGalleryItem = useCallback(
    (id: string) => {
      setState((prev) => ({ ...prev, gallery: prev.gallery.filter((g) => g.id !== id) }));
      toast('Imagen retirada de la galería.', 'calm');
    },
    [toast]
  );

  const value = useMemo<AppContextValue>(
    () => ({
      state,
      role,
      setRole,
      authUser,
      isAdminAuthenticated,
      firestoreSynced,
      activeStudentId,
      switchDemoStudent,
      activeStudent,
      activeCoachId,
      lastWeekPreview,
      setLastWeekPreview,
      toast,
      toastItem,
      syncSeedToCloud,
      registerUserAccount,
      loginUserAccount,
      bookRegularSession,
      notifySessionAbsence,
      requestPlanChange,
      requestUpgradeToShaleta,
      updateStudentHealth,
      updateStudentAvatar,
      submitHybridPayment,
      toggleSundayInterest,
      notifySundayAbsenceNoRefund,
      requestSundayTransfer,
      updateParticipantIntolerances,
      submitPrivateInquiry,
      toggleSessionCheckIn,
      markAllSessionPresent,
      updateSessionPracticeNote,
      completeRegularSession,
      generateNextMonthSessions,
      generateYearSessions,
      toggleHolidayDate,
      addExtraRegularSession,
      updateSessionLogistics,
      rescheduleRegularSession,
      cancelRegularSession,
      updateStudentProfile,
      duplicateEvent,
      toggleEventCheckIn,
      sendNotification,
      markAllNotificationsRead,
      verifyPaymentSubmission,
      markStudentPaidAdmin,
      approveOrOverridePlanChange,
      addStudent,
      updateStudentAdmin,
      setUserRoleAdmin,
      setArteCofounderAccess,
      addDropInToSession,
      sendBatchPaymentReminders,
      triggerMondayAutoReminders,
      convertInquiryToStudent,
      upsertRetreatHouse,
      deleteRetreatHouse,
      upsertEvent,
      addParticipantToEventAdmin,
      requestSundayMandatoryPayment,
      cancelSundayWithRefunds,
      createMonthlySundayPoll,
      updateEventFinancialsConfig,
      upsertEventExpense,
      deleteEventExpense,
      toggleEventExpensePaid,
      assignParticipantRoom,
      markParticipantBalancePaid,
      upsertScheduleItem,
      deleteScheduleItem,
      transferSundaySpotAdmin,
      cancelSundayEventAdmin,
      updateInquiryStatus,
      addFinanceEntry,
      toggleFinanceEntryPaid,
      deleteFinanceEntry,
      updateStudioSettings,
      upsertGalleryItem,
      deleteGalleryItem,
    }),
    [
      state,
      role,
      authUser,
      isAdminAuthenticated,
      firestoreSynced,
      activeStudentId,
      switchDemoStudent,
      activeStudent,
      activeCoachId,
      lastWeekPreview,
      toast,
      toastItem,
      syncSeedToCloud,
      registerUserAccount,
      loginUserAccount,
      bookRegularSession,
      notifySessionAbsence,
      requestPlanChange,
      requestUpgradeToShaleta,
      updateStudentHealth,
      updateStudentAvatar,
      submitHybridPayment,
      toggleSundayInterest,
      notifySundayAbsenceNoRefund,
      requestSundayTransfer,
      updateParticipantIntolerances,
      submitPrivateInquiry,
      toggleSessionCheckIn,
      markAllSessionPresent,
      updateSessionPracticeNote,
      completeRegularSession,
      generateNextMonthSessions,
      generateYearSessions,
      toggleHolidayDate,
      addExtraRegularSession,
      updateSessionLogistics,
      rescheduleRegularSession,
      cancelRegularSession,
      updateStudentProfile,
      duplicateEvent,
      toggleEventCheckIn,
      sendNotification,
      markAllNotificationsRead,
      verifyPaymentSubmission,
      markStudentPaidAdmin,
      approveOrOverridePlanChange,
      addStudent,
      updateStudentAdmin,
      setUserRoleAdmin,
      setArteCofounderAccess,
      addDropInToSession,
      sendBatchPaymentReminders,
      triggerMondayAutoReminders,
      convertInquiryToStudent,
      upsertRetreatHouse,
      deleteRetreatHouse,
      upsertEvent,
      addParticipantToEventAdmin,
      requestSundayMandatoryPayment,
      cancelSundayWithRefunds,
      createMonthlySundayPoll,
      updateEventFinancialsConfig,
      upsertEventExpense,
      deleteEventExpense,
      toggleEventExpensePaid,
      assignParticipantRoom,
      markParticipantBalancePaid,
      upsertScheduleItem,
      deleteScheduleItem,
      transferSundaySpotAdmin,
      cancelSundayEventAdmin,
      updateInquiryStatus,
      addFinanceEntry,
      toggleFinanceEntryPaid,
      deleteFinanceEntry,
      updateStudioSettings,
      upsertGalleryItem,
      deleteGalleryItem,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState(): AppContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) throw new Error('useAppState must be used inside AppStateProvider');
  return ctx;
}
