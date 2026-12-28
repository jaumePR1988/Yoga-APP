import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth, ADMIN_EMAIL } from '../firebase/client';
import {
  fetchPublicCatalog,
  loadAdminStateFromFirestore,
  saveFinanceEntryToFirestore,
  saveGalleryItemToFirestore,
  saveHouseToFirestore,
  saveInquiryToFirestore,
  saveNotificationToFirestore,
  savePaymentSubmissionToFirestore,
  saveStudioSettingsToFirestore,
  seedFullStateToFirestore,
} from '../firebase/firestoreRepo';
import { createSeedState } from '../data/seedData';
import { calculateEffectiveMonth, generatePaymentReference } from '../domain/quotaRules';
import { formatHumanDate, weekdayCodeFromDateKey } from '../domain/dateUtils';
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

interface AppContextValue {
  state: ShaletaState;
  role: AppRole;
  setRole: (role: AppRole) => void;
  authUser: User | null;
  isAdminAuthenticated: boolean;
  firestoreSynced: boolean;
  activeStudent: StudentRecord;
  activeCoachId: string;
  lastWeekPreview: boolean;
  setLastWeekPreview: (v: boolean) => void;
  toast: (msg: string, tone?: 'calm' | 'success' | 'warning' | 'alert') => void;
  toastItem: { id: number; msg: string; tone: 'calm' | 'success' | 'warning' | 'alert' } | null;
  syncSeedToCloud: () => Promise<void>;

  // Student / Public actions
  bookRegularSession: (sessionId: string, studentId?: string, isDropIn?: boolean) => void;
  notifySessionAbsence: (sessionId: string, studentId?: string) => void;
  requestPlanChange: (
    studentId: string,
    type: 'DOWNGRADE_2_TO_1' | 'CANCEL' | 'UPGRADE_1_TO_2',
    targetDays: Weekday[],
    reason: string
  ) => void;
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
  approveOrOverridePlanChange: (studentId: string, effectiveMonth?: string, reject?: boolean) => void;
  addStudent: (student: Omit<StudentRecord, 'id' | 'createdAt' | 'bookedSessionIds' | 'extraDropInSessionIds' | 'sessionsUsedByWeekday'>) => void;
  updateStudentAdmin: (studentId: string, patch: Partial<StudentRecord>) => void;
  addDropInToSession: (sessionId: string, name: string, phone: string, injuryNote?: string) => void;
  sendBatchPaymentReminders: () => number;
  convertInquiryToStudent: (inquiryId: string) => void;
  upsertRetreatHouse: (house: RetreatHouse) => void;
  deleteRetreatHouse: (houseId: string) => void;
  upsertEvent: (evt: StudioEvent) => void;
  updateEventFinancialsConfig: (
    eventId: string,
    patch: Partial<Pick<StudioEvent, 'priceCents' | 'depositCents' | 'targetMinProfitCents' | 'roomCostCents' | 'includeTaxAndFees' | 'collaboratorMode' | 'collaboratorValue' | 'organizersCount' | 'houseSnapshot' | 'houseId' | 'nights' | 'maxParticipants' | 'minParticipants' | 'location' | 'locationVisibility' | 'canvaAsset' | 'rainAlertTriggered' | 'isPublic'>>
  ) => void;
  upsertEventExpense: (eventId: string, expense: EventExpense) => void;
  deleteEventExpense: (eventId: string, expenseId: string) => void;
  toggleEventExpensePaid: (eventId: string, expenseId: string) => void;
  assignParticipantRoom: (eventId: string, participantId: string, roomId: string) => void;
  markParticipantBalancePaid: (eventId: string, participantId: string) => void;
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
  const [authUser, setAuthUser] = useState<User | null>(null);
  const [firestoreSynced, setFirestoreSynced] = useState(false);
  const [lastWeekPreview, setLastWeekPreview] = useState(true); // enables demo preview of last-week reminder banner
  const [toastItem, setToastItem] = useState<{
    id: number;
    msg: string;
    tone: 'calm' | 'success' | 'warning' | 'alert';
  } | null>(null);

  const isAdminAuthenticated =
    Boolean(authUser) && authUser?.email === ADMIN_EMAIL && Boolean(authUser?.emailVerified);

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
        // Load public catalog when signed out (non-blocking fallback to seed)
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
    return state.students[0]; // Anna Soler — representative 2-day student with injury + retreat + workshop
  }, [state.students]);

  const activeCoachId = 'coach-ina';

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
      toast('Ausencia registrada. Esterilla liberada (sin recuperación de sesión).', 'calm');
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
            senderName: prev.students.find((s) => s.id === studentId)?.fullName ?? 'Alumna',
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
      const isInstant = args.track === 'GATEWAY';
      const nowIso = new Date().toISOString();
      const ym = nowIso.slice(0, 7);

      const submission: PaymentSubmission = {
        id: refCode,
        referenceCode: refCode,
        userId: args.userId ?? activeStudent.id,
        studentName: args.studentName ?? activeStudent.fullName,
        studentPhoneE164: args.studentPhone ?? activeStudent.phoneE164,
        targetType: args.targetType,
        targetId: args.targetId,
        targetLabel: args.targetLabel,
        accountingMonth: ym,
        amountCents: args.amountCents,
        track: args.track,
        method: args.method,
        status: isInstant ? 'VERIFIED_PAID' : 'PENDING_VERIFICATION',
        whatsappReceiptSent: Boolean(args.whatsappSent),
        gatewayTxId: args.gatewayTxId,
        createdAt: nowIso,
        verifiedAt: isInstant ? nowIso : undefined,
      };

      setState((prev) => {
        let nextSessions = prev.sessions;
        let nextEvents = prev.events;
        let nextStudents = prev.students;
        let nextFinance = prev.financeEntries;

        // If 5th-week / drop-in booking
        if (args.targetType === 'SHALETA_FIFTH_WEEK' || args.targetType === 'SHALETA_DROP_IN') {
          const targetSid = args.userId ?? activeStudent.id;
          nextSessions = prev.sessions.map((s) => {
            if (s.id !== args.targetId) return s;
            const b = {
              id: `${s.id}_${targetSid}_${Date.now()}`,
              sessionId: s.id,
              studentId: targetSid,
              studentName: submission.studentName,
              bookingType: 'DROP_IN' as const,
              status: isInstant ? ('CONFIRMED' as const) : ('PENDING_VERIFICATION' as const),
              hasInjuryAlert: Boolean(activeStudent.injuries),
              injurySafetyNote: activeStudent.injuries,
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
        if (args.targetType === 'SHALETA_MONTHLY') {
          nextStudents = prev.students.map((st) =>
            st.id === (args.userId ?? activeStudent.id)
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
            const existingP = evt.participants.find((p) => p.userId === (args.userId ?? activeStudent.id));

            if (args.isBalancePayment && existingP) {
              const prevB = evt.participantBilling[existingP.id];
              if (!prevB) return evt;
              const updatedB = isInstant
                ? {
                    ...prevB,
                    balancePaidCents: prevB.balancePaidCents + args.amountCents,
                    balanceDueCents: Math.max(0, prevB.balanceDueCents - args.amountCents),
                    paymentStatus: 'PAID' as const,
                    paymentMethod: args.method,
                    paymentReference: refCode,
                  }
                : {
                    ...prevB,
                    paymentStatus: 'PENDING_VERIFICATION' as const,
                    paymentReference: refCode,
                  };
              return {
                ...evt,
                participantBilling: {
                  ...evt.participantBilling,
                  [existingP.id]: updatedB,
                },
              };
            }

            if (existingP) return evt;

            const pid = `p-${Date.now()}`;
            const totalAgreed = args.agreedPriceCents ?? evt.priceCents;
            const newP: EventParticipantOp = {
              id: pid,
              eventId: evt.id,
              userId: args.userId ?? activeStudent.id,
              fullName: submission.studentName,
              phoneE164: submission.studentPhoneE164,
              rosterStatus: isInstant ? 'CONFIRMED' : 'PENDING_VERIFICATION',
              hasInjuryAlert: Boolean(activeStudent.injuries),
              injurySafetyNote: activeStudent.injuries,
              dietaryIntolerances: args.dietaryIntolerances ?? activeStudent.dietaryIntolerances,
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
              depositPaidCents: isInstant ? args.amountCents : 0,
              balancePaidCents: 0,
              refundedCents: 0,
              balanceDueCents: isInstant ? Math.max(0, totalAgreed - args.amountCents) : totalAgreed,
              paymentStatus: isInstant
                ? args.amountCents >= totalAgreed
                  ? ('PAID' as const)
                  : ('PARTIAL' as const)
                : ('PENDING_VERIFICATION' as const),
              paymentTrack: args.track,
              paymentMethod: args.method,
              paymentReference: refCode,
            };
            return {
              ...evt,
              occupiedCount: evt.occupiedCount + 1,
              confirmedCount: evt.confirmedCount + (isInstant ? 1 : 0),
              pendingVerificationCount: evt.pendingVerificationCount + (isInstant ? 0 : 1),
              participants: [...evt.participants, newP],
              participantBilling: { ...evt.participantBilling, [pid]: newB },
            };
          });
        }

        if (isInstant) {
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
          const newEntry: FinanceEntry = {
            id: `fin-${Date.now()}`,
            type: 'INCOME',
            module: modMap[args.targetType],
            category: args.targetType,
            accountingMonth: ym,
            accountingYear: new Date().getFullYear(),
            amountCents: args.amountCents,
            paymentStatus: 'PAID',
            description: `${args.targetLabel} · ${submission.studentName}`,
            sourceId: refCode,
            createdAt: nowIso,
          };
          nextFinance = [newEntry, ...prev.financeEntries];
          if (isAdminAuthenticated) saveFinanceEntryToFirestore(newEntry).catch(() => {});
        }

        return {
          ...prev,
          sessions: nextSessions,
          events: nextEvents,
          students: nextStudents,
          paymentSubmissions: [submission, ...prev.paymentSubmissions],
          financeEntries: nextFinance,
        };
      });

      if (isAdminAuthenticated) savePaymentSubmissionToFirestore(submission).catch(() => {});
      return submission;
    },
    [activeStudent, isAdminAuthenticated]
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
      toast('Todas las asistentes marcadas como presentes.', 'success');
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
        const dt = new Date(targetYear, targetMonth, d);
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
                studentPhoneE164: st.phoneE164,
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
          coachId: 'coach-laura',
          coachName: prev.settings.founderName,
          capacity: prev.settings.regularSchedule.capacity,
          occupiedCount: bookings.length,
          confirmedCount: bookings.length,
          pendingVerificationCount: 0,
          status: 'SCHEDULED',
          notes: isFifth ? '5ª semana del mes · clase suelta opcional (10 €)' : 'Práctica regular Shaleta',
          bookings,
        });
      }

      if (created.length === 0) return prev;
      return {
        ...prev,
        sessions: [...prev.sessions, ...created].sort((a, b) => a.dateKey.localeCompare(b.dateKey)),
      };
    });
    toast('Sesiones Martes y Jueves del mes siguiente generadas.', 'success');
  }, [toast]);

  const rescheduleRegularSession = useCallback(
    (
      sessionId: string,
      patch: { dateKey: string; startTime: string; endTime: string; notes: string; notifyAll: boolean }
    ) => {
      setState((prev) => {
        const target = prev.sessions.find((s) => s.id === sessionId);
        if (!target) return prev;
        const nextDayOfWeek = weekdayCodeFromDateKey(patch.dateKey, target.dayOfWeek);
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
                  notes: patch.notes,
                  status: s.status === 'CANCELLED_STUDIO' ? ('SCHEDULED' as const) : s.status,
                }
              : s
          )
          .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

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
          notifications: nextNotifs,
        };
      });
      toast(
        patch.notifyAll
          ? 'Sesión actualizada y aviso enviado a todas las alumnas.'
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
          notifications: nextNotifs,
        };
      });
      toast(
        notifyAll
          ? 'Estado de la sesión actualizado y aviso enviado a todas las alumnas.'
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
    let count = 0;
    setState((prev) => {
      const pending = prev.students.filter(
        (s) => s.active && s.plan !== 'DROP_IN' && s.monthlyPaymentStatus !== 'PAID'
      );
      count = pending.length;
      if (count === 0) return prev;
      const nowIso = new Date().toISOString();
      const updatedStudents = prev.students.map((s) =>
        s.active && s.plan !== 'DROP_IN' && s.monthlyPaymentStatus !== 'PAID'
          ? { ...s, monthlyPaymentStatus: 'REMINDER_SENT' as const }
          : s
      );
      const batchNotif: AppNotification = {
        id: `notif-batch-${Date.now()}`,
        recipientScope: 'ALL_STUDENTS',
        title: 'Recordatorio de cuota mensual · Shaleta',
        body: `Última semana del mes: recuerda abonar tu cuota del próximo mes por Bizum (${prev.settings.bizumPhone}) o transferencia indicando tu nombre.`,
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
    if (count > 0) {
      if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
        new Notification('Recordatorio de cuota · Shaleta', {
          body: `Enviado aviso a ${count} alumnas pendientes.`,
          icon: '/images/shaleta-logo-transparent.png',
        });
      }
      toast(`Recordatorio enviado a la campana de ${count} alumnas pendientes.`, 'success');
    } else {
      toast('Todas las alumnas activas están al día de pago.', 'calm');
    }
    return count;
  }, [toast]);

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
      toast('Alumna dada de alta en Shaleta (clave temporal: Shaleta2027).', 'success');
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

        if (sub.targetType === 'SHALETA_MONTHLY') {
          nextStudents = prev.students.map((st) =>
            st.id === sub.targetId || st.id === sub.userId
              ? { ...st, monthlyPaymentStatus: approve ? ('PAID' as const) : ('REMINDER_SENT' as const) }
              : st
          );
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
          nextEvents = prev.events.map((evt) => {
            if (evt.id !== sub.targetId) return evt;
            const part = evt.participants.find(
              (p) => p.id === sub.participantId || evt.participantBilling[p.id]?.paymentReference === refCode
            );
            if (!part) return evt;
            const b = evt.participantBilling[part.id];
            return {
              ...evt,
              occupiedCount: approve ? evt.occupiedCount : Math.max(0, evt.occupiedCount - 1),
              confirmedCount: evt.confirmedCount + (approve ? 1 : 0),
              pendingVerificationCount: Math.max(0, evt.pendingVerificationCount - 1),
              participants: evt.participants.map((p) =>
                p.id === part.id
                  ? { ...p, rosterStatus: approve ? 'CONFIRMED' : 'CANCELLED' }
                  : p
              ),
              participantBilling: b
                ? {
                    ...evt.participantBilling,
                    [part.id]: approve
                      ? {
                          ...b,
                          depositPaidCents: b.depositPaidCents + sub.amountCents,
                          balanceDueCents: Math.max(
                            0,
                            b.agreedPriceCents + b.roomSupplementCents - b.depositPaidCents - b.balancePaidCents - sub.amountCents
                          ),
                          paymentStatus:
                            b.depositPaidCents + sub.amountCents >= b.agreedPriceCents
                              ? 'PAID'
                              : 'PARTIAL',
                        }
                      : { ...b, paymentStatus: 'REJECTED' },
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
              description: `Verificado · ${sub.targetLabel} (${sub.studentName})`,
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
          financeEntries: nextFinance,
        };
      });
      toast(approve ? 'Cobro verificado y contabilizado en Finanzas.' : 'Solicitud rechazada y plaza liberada.', approve ? 'success' : 'warning');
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
      toast('Alumna añadida.', 'success');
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
          const entry: FinanceEntry = {
            id: finId,
            type: 'INCOME',
            module: 'SHALETA',
            category: 'CUOTA_ALUMNA',
            accountingMonth: month,
            accountingYear: Number(month.slice(0, 4)) || new Date().getFullYear(),
            amountCents: updated.monthlyPriceCents,
            paymentStatus: isPaid ? 'PAID' : 'PENDING',
            description: `Cuota ${updated.fullName} (${month})`,
            sourceId: studentId,
            createdAt: new Date().toISOString(),
          };
          const exists = prev.financeEntries.some((f) => f.id === finId);
          nextFinance = exists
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

  const addDropInToSession = useCallback(
    (sessionId: string, name: string, phone: string, injuryNote = '') => {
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
          description: `Clase suelta 10 € · ${name} (${phone})`,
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
      toast('Clase suelta añadida (+10 € en Finanzas).', 'success');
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
    (eventId: string, participantId: string) => {
      setState((prev) => {
        const evt = prev.events.find((e) => e.id === eventId);
        const b = evt?.participantBilling[participantId];
        const p = evt?.participants.find((x) => x.id === participantId);
        if (!evt || !b || !p) return prev;
        const due = b.balanceDueCents;
        const nowIso = new Date().toISOString();
        const mod = eventKindToModule(evt.kind);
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
                description: `Resto pagado · ${evt.title} (${p.fullName})`,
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
      setState((prev) => ({ ...prev, settings: updated }));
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
      activeStudent,
      activeCoachId,
      lastWeekPreview,
      setLastWeekPreview,
      toast,
      toastItem,
      syncSeedToCloud,
      bookRegularSession,
      notifySessionAbsence,
      requestPlanChange,
      updateStudentHealth,
      updateStudentAvatar,
      submitHybridPayment,
      notifySundayAbsenceNoRefund,
      requestSundayTransfer,
      updateParticipantIntolerances,
      submitPrivateInquiry,
      toggleSessionCheckIn,
      markAllSessionPresent,
      updateSessionPracticeNote,
      completeRegularSession,
      generateNextMonthSessions,
      rescheduleRegularSession,
      cancelRegularSession,
      updateStudentProfile,
      duplicateEvent,
      toggleEventCheckIn,
      sendNotification,
      markAllNotificationsRead,
      verifyPaymentSubmission,
      approveOrOverridePlanChange,
      addStudent,
      updateStudentAdmin,
      addDropInToSession,
      sendBatchPaymentReminders,
      convertInquiryToStudent,
      upsertRetreatHouse,
      deleteRetreatHouse,
      upsertEvent,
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
      activeStudent,
      lastWeekPreview,
      toast,
      toastItem,
      syncSeedToCloud,
      bookRegularSession,
      notifySessionAbsence,
      requestPlanChange,
      updateStudentHealth,
      updateStudentAvatar,
      submitHybridPayment,
      notifySundayAbsenceNoRefund,
      requestSundayTransfer,
      updateParticipantIntolerances,
      submitPrivateInquiry,
      toggleSessionCheckIn,
      markAllSessionPresent,
      updateSessionPracticeNote,
      completeRegularSession,
      generateNextMonthSessions,
      rescheduleRegularSession,
      cancelRegularSession,
      updateStudentProfile,
      duplicateEvent,
      toggleEventCheckIn,
      sendNotification,
      markAllNotificationsRead,
      verifyPaymentSubmission,
      approveOrOverridePlanChange,
      addStudent,
      updateStudentAdmin,
      addDropInToSession,
      sendBatchPaymentReminders,
      convertInquiryToStudent,
      upsertRetreatHouse,
      deleteRetreatHouse,
      upsertEvent,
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
