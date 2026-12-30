import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  setDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { db } from './client';
import { handleFirestoreError, OperationType } from './errors';
import type {
  AppNotification,
  EventParticipantBilling,
  EventParticipantOp,
  FinanceEntry,
  GalleryItem,
  PaymentSubmission,
  RegularSession,
  RetreatHouse,
  ServiceInquiry,
  ShaletaState,
  StudioEvent,
  StudioSettings,
  StudentRecord,
  SundayVoucherCredit,
} from '../types/domain';

function stripUndefined<T extends Record<string, unknown>>(obj: T): Partial<T> {
  const clean: Partial<T> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      (clean as Record<string, unknown>)[k] = v;
    }
  }
  return clean;
}

export interface FetchedUserRoleAndProfile {
  role: StudentRecord['role'];
  active: boolean;
  fullName?: string;
  profile?: StudentRecord;
}

export async function fetchUserRoleAndProfile(
  uid: string
): Promise<FetchedUserRoleAndProfile | null> {
  try {
    const [userSnap, privSnap] = await Promise.all([
      getDoc(doc(db, 'users', uid)),
      getDoc(doc(db, 'usersPrivate', uid)),
    ]);

    if (!userSnap.exists() && !privSnap.exists()) {
      return null;
    }

    const userData = userSnap.exists() ? userSnap.data() : {};
    const role = (userData.role as StudentRecord['role']) ?? 'STUDENT';
    const active = typeof userData.active === 'boolean' ? userData.active : true;
    const fullNameFromUser = typeof userData.fullName === 'string' ? userData.fullName : undefined;

    if (!privSnap.exists()) {
      return { role, active, fullName: fullNameFromUser };
    }

    const data = privSnap.data();
    const profile: StudentRecord = {
      id: uid,
      uid,
      fullName: (data.fullName as string) ?? fullNameFromUser ?? '',
      email: (data.email as string) ?? '',
      phoneE164: (data.phoneE164 as string) ?? '',
      role,
      plan: (data.plan as StudentRecord['plan']) ?? 'NONE',
      assignedDays: (data.assignedDays as StudentRecord['assignedDays']) ?? [],
      ...(typeof data.isAlternate === 'boolean' ? { isAlternate: data.isAlternate } : {}),
      ...(data.requestedPlan ? { requestedPlan: data.requestedPlan as StudentRecord['requestedPlan'] } : {}),
      ...(data.requestedDays ? { requestedDays: data.requestedDays as StudentRecord['requestedDays'] } : {}),
      monthlyPriceCents: (data.monthlyPriceCents as number) ?? 0,
      monthlyPaymentStatus: (data.monthlyPaymentStatus as StudentRecord['monthlyPaymentStatus']) ?? 'UPCOMING',
      monthlyPaymentMonth: (data.monthlyPaymentMonth as string) ?? '',
      sessionsUsedByWeekday: (data.sessionsUsedByWeekday as StudentRecord['sessionsUsedByWeekday']) ?? {
        TUE: 0,
        THU: 0,
      },
      bookedSessionIds: (data.bookedSessionIds as string[]) ?? [],
      extraDropInSessionIds: (data.extraDropInSessionIds as string[]) ?? [],
      pendingChange: (data.pendingChange as StudentRecord['pendingChange']) ?? null,
      injuries: (data.injuries as string) ?? '',
      medicalNotes: (data.medicalNotes as string) ?? '',
      dietaryIntolerances: (data.dietaryIntolerances as string[]) ?? [],
      dietaryNotes: (data.dietaryNotes as string) ?? '',
      adminNotes: (data.adminNotes as string) ?? '',
      ...(data.reminderSentAt ? { reminderSentAt: data.reminderSentAt as string } : {}),
      active,
      createdAt: (userData.createdAt as string) ?? (data.updatedAt as string) ?? new Date().toISOString(),
    };

    return {
      role,
      active,
      fullName: profile.fullName,
      profile,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }
}

export async function saveRegisteredUserProfile(
  uid: string,
  studentRecord: StudentRecord
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const nowIso = new Date().toISOString();

    batch.set(doc(db, 'users', uid), {
      uid,
      fullName: studentRecord.fullName,
      role: studentRecord.role,
      active: studentRecord.active,
      createdAt: studentRecord.createdAt || nowIso,
    });

    const hasUsedSessions =
      (studentRecord.sessionsUsedByWeekday?.TUE ?? 0) > 0 ||
      (studentRecord.sessionsUsedByWeekday?.THU ?? 0) > 0;

    // Omit unset/zero-default fields constrained by self-registration Firestore rules
    const privDoc = stripUndefined({
      ownerId: uid,
      fullName: studentRecord.fullName,
      email: studentRecord.email,
      phoneE164: studentRecord.phoneE164,
      plan: studentRecord.plan,
      assignedDays: studentRecord.assignedDays,
      isAlternate: studentRecord.isAlternate,
      requestedPlan: studentRecord.requestedPlan,
      requestedDays:
        studentRecord.requestedDays && studentRecord.requestedDays.length > 0
          ? studentRecord.requestedDays
          : undefined,
      monthlyPriceCents: studentRecord.monthlyPriceCents,
      monthlyPaymentStatus: studentRecord.monthlyPaymentStatus,
      monthlyPaymentMonth: studentRecord.monthlyPaymentMonth,
      sessionsUsedByWeekday: hasUsedSessions ? studentRecord.sessionsUsedByWeekday : undefined,
      bookedSessionIds: studentRecord.bookedSessionIds,
      extraDropInSessionIds: studentRecord.extraDropInSessionIds,
      pendingChange: studentRecord.pendingChange ?? undefined,
      injuries: studentRecord.injuries,
      medicalNotes: studentRecord.medicalNotes,
      dietaryIntolerances: studentRecord.dietaryIntolerances,
      dietaryNotes: studentRecord.dietaryNotes,
      adminNotes: studentRecord.adminNotes,
      reminderSentAt: studentRecord.reminderSentAt,
      updatedAt: nowIso,
    });

    batch.set(doc(db, 'usersPrivate', uid), privDoc);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `usersPrivate/${uid}`);
  }
}

export async function fetchPublicCatalog(): Promise<{
  settings?: StudioSettings;
  events: StudioEvent[];
  gallery: GalleryItem[];
}> {
  try {
    const settingsSnap = await getDoc(doc(db, 'studioSettings', 'public'));
    const eventsQuery = query(collection(db, 'events'), where('isPublic', '==', true));
    const galleryQuery = query(collection(db, 'galleryItems'), where('published', '==', true));

    const [eventsSnap, gallerySnap] = await Promise.all([
      getDocs(eventsQuery),
      getDocs(galleryQuery),
    ]);

    const events: StudioEvent[] = eventsSnap.docs.map((d) => ({
      ...(d.data() as StudioEvent),
      id: d.id,
      participantBilling: {},
      participants: [],
    }));
    const gallery: GalleryItem[] = gallerySnap.docs
      .map((d) => ({ ...(d.data() as GalleryItem), id: d.id }))
      .sort((a, b) => a.sortOrder - b.sortOrder);

    return {
      settings: settingsSnap.exists() ? (settingsSnap.data() as StudioSettings) : undefined,
      events,
      gallery,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, 'public_catalog');
  }
}

function splitStudioSettings(settings: StudioSettings) {
  const {
    defaultRetreatMinProfitCents,
    bizumPhone,
    bankIban,
    bankHolder,
    hourlyRoomCostCents,
    minHourlyProfitCents,
    cofounderEmail,
    lastAutoReminderMonth,
    ...publicSettings
  } = settings;

  const privateSettings = stripUndefined({
    id: 'private',
    studioName: settings.studioName,
    founderName: settings.founderName,
    defaultRetreatMinProfitCents,
    hourlyRoomCostCents,
    minHourlyProfitCents,
    bizumPhone,
    bankIban,
    bankHolder,
    cofounderEmail,
    lastAutoReminderMonth,
    updatedAt: settings.updatedAt || new Date().toISOString(),
  });

  return { publicSettings: stripUndefined(publicSettings), privateSettings };
}

export async function seedFullStateToFirestore(state: ShaletaState, adminUid: string): Promise<void> {
  try {
    const batch = writeBatch(db);

    // 1. Settings (strip internal profit targets, room costs & banking details to admin-only studioSettings/private)
    const { publicSettings, privateSettings } = splitStudioSettings(state.settings);
    batch.set(doc(db, 'studioSettings', 'public'), publicSettings);
    batch.set(doc(db, 'studioSettings', 'private'), privateSettings);

    // 2. Admin user record
    batch.set(doc(db, 'users', adminUid), {
      uid: adminUid,
      fullName: 'Laura Griera',
      role: 'ADMIN',
      active: true,
      createdAt: new Date().toISOString(),
    });

    // 3. Students & private health/admin notes
    for (const stu of state.students) {
      batch.set(doc(db, 'users', stu.id), {
        uid: stu.id,
        fullName: stu.fullName,
        role: stu.role,
        active: stu.active,
        createdAt: stu.createdAt,
      });
      batch.set(
        doc(db, 'usersPrivate', stu.id),
        stripUndefined({
          ownerId: stu.id,
          fullName: stu.fullName,
          email: stu.email,
          phoneE164: stu.phoneE164,
          plan: stu.plan,
          assignedDays: stu.assignedDays,
          isAlternate: stu.isAlternate,
          requestedPlan: stu.requestedPlan,
          requestedDays: stu.requestedDays,
          monthlyPriceCents: stu.monthlyPriceCents,
          monthlyPaymentStatus: stu.monthlyPaymentStatus,
          monthlyPaymentMonth: stu.monthlyPaymentMonth,
          sessionsUsedByWeekday: stu.sessionsUsedByWeekday,
          bookedSessionIds: stu.bookedSessionIds,
          extraDropInSessionIds: stu.extraDropInSessionIds,
          pendingChange: stu.pendingChange ?? null,
          injuries: stu.injuries,
          medicalNotes: stu.medicalNotes,
          dietaryIntolerances: stu.dietaryIntolerances,
          dietaryNotes: stu.dietaryNotes,
          adminNotes: stu.adminNotes,
          reminderSentAt: stu.reminderSentAt,
          updatedAt: new Date().toISOString(),
        })
      );
    }

    // 4. Regular sessions & strictly operational bookings (ZERO billing/tariff/payment fields)
    for (const sess of state.sessions) {
      const { bookings, ...sessionDoc } = sess;
      batch.set(
        doc(db, 'regularSessions', sess.id),
        stripUndefined({
          ...sessionDoc,
          durationHours: sessionDoc.durationHours ?? 1,
        })
      );
      for (const b of bookings) {
        batch.set(doc(db, 'sessionBookings', b.id), {
          id: b.id,
          sessionId: b.sessionId,
          studentId: b.studentId,
          studentName: b.studentName,
          status: b.status,
          hasInjuryAlert: b.hasInjuryAlert,
          injurySafetyNote: b.injurySafetyNote,
          checkedInAt: b.checkedInAt ?? '',
          createdAt: b.createdAt,
        });
      }
    }

    // 5. Retreat houses (Admin-only)
    for (const house of state.houses) {
      batch.set(doc(db, 'retreatHouses', house.id), stripUndefined(house as unknown as Record<string, unknown>));
    }

    // 6. Events (public fields stripped of ALL finance/profit/restricted location/cofounder email) + separated participants & billing
    for (const evt of state.events) {
      const {
        participants,
        participantBilling,
        expenses,
        roomCostCents,
        targetMinProfitCents,
        includeTaxAndFees,
        ivaRate,
        gatewayFeeRate,
        gatewayFeeFixedCents,
        collaboratorMode,
        collaboratorValue,
        cofounderAccessEnabled,
        cofounderEmail,
        cofounderName,
        houseSnapshot,
        houseId,
        location,
        ...publicEvt
      } = evt;
      const publicLocation =
        evt.locationVisibility === 'ENROLLED_ONLY'
          ? {
              publicArea: location.publicArea,
              exactName: 'Ubicación confirmada tras reservar',
              address: location.publicArea,
              googleMapsUrl: 'https://maps.google.com',
              accessNotes: '',
            }
          : location;
      batch.set(
        doc(db, 'events', evt.id),
        stripUndefined({
          ...publicEvt,
          location: publicLocation,
          ownerId: adminUid,
        })
      );
      batch.set(doc(db, 'eventPrivateDetails', evt.id), {
        eventId: evt.id,
        location,
        updatedAt: new Date().toISOString(),
      });
      batch.set(
        doc(db, 'eventFinances', evt.id),
        stripUndefined({
          eventId: evt.id,
          roomCostCents,
          expenses,
          targetMinProfitCents,
          includeTaxAndFees,
          ivaRate,
          gatewayFeeRate,
          gatewayFeeFixedCents,
          collaboratorMode,
          collaboratorValue,
          cofounderAccessEnabled,
          cofounderEmail,
          cofounderName,
          houseId: houseId ?? '',
          updatedAt: new Date().toISOString(),
        })
      );
      for (const p of participants) {
        // Strip phoneE164 and transferRequest (contains friendPhoneE164 PII) from Coach-readable operational roster
        const { phoneE164: _phone, transferRequest: _tr, ...opParticipant } = p;
        batch.set(
          doc(db, 'eventParticipants', p.id),
          stripUndefined(opParticipant as unknown as Record<string, unknown>)
        );
        const billing = participantBilling[p.id];
        if (billing) {
          batch.set(
            doc(db, 'eventParticipantBilling', billing.participantId),
            stripUndefined({
              ...billing,
              userId: billing.userId ?? '',
              phoneE164: _phone ?? '',
              transferRequest: _tr ?? null,
            })
          );
        }
      }
    }

    // 7. Payment submissions keyed by referenceCode
    for (const sub of state.paymentSubmissions) {
      batch.set(
        doc(db, 'paymentSubmissions', sub.referenceCode),
        stripUndefined(sub as unknown as Record<string, unknown>)
      );
    }

    // 8. Finance ledger
    for (const fin of state.financeEntries) {
      batch.set(
        doc(db, 'financeEntries', fin.id),
        stripUndefined(fin as unknown as Record<string, unknown>)
      );
    }

    // 9. Inquiries
    for (const inq of state.inquiries) {
      batch.set(
        doc(db, 'serviceInquiries', inq.id),
        stripUndefined(inq as unknown as Record<string, unknown>)
      );
    }

    // 10. Gallery
    for (const g of state.gallery) {
      batch.set(doc(db, 'galleryItems', g.id), g);
    }

    // 11. Notifications
    for (const n of state.notifications) {
      batch.set(
        doc(db, 'notifications', n.id),
        stripUndefined(n as unknown as Record<string, unknown>)
      );
    }

    // 12. Vouchers
    for (const v of state.vouchers) {
      batch.set(doc(db, 'sundayVouchers', v.id), v);
    }

    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, 'seed_all');
  }
}

export async function loadAdminStateFromFirestore(): Promise<Partial<ShaletaState>> {
  try {
    const [
      settingsSnap,
      settingsPrivSnap,
      usersSnap,
      usersPrivSnap,
      sessionsSnap,
      bookingsSnap,
      housesSnap,
      eventsSnap,
      eventFinSnap,
      participantsSnap,
      billingSnap,
      paymentsSnap,
      financeSnap,
      inquiriesSnap,
      gallerySnap,
      notifSnap,
      vouchersSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'studioSettings', 'public')),
      getDoc(doc(db, 'studioSettings', 'private')),
      getDocs(collection(db, 'users')),
      getDocs(collection(db, 'usersPrivate')),
      getDocs(collection(db, 'regularSessions')),
      getDocs(collection(db, 'sessionBookings')),
      getDocs(collection(db, 'retreatHouses')),
      getDocs(collection(db, 'events')),
      getDocs(collection(db, 'eventFinances')),
      getDocs(collection(db, 'eventParticipants')),
      getDocs(collection(db, 'eventParticipantBilling')),
      getDocs(collection(db, 'paymentSubmissions')),
      getDocs(collection(db, 'financeEntries')),
      getDocs(collection(db, 'serviceInquiries')),
      getDocs(collection(db, 'galleryItems')),
      getDocs(collection(db, 'notifications')),
      getDocs(collection(db, 'sundayVouchers')),
    ]);

    if (eventsSnap.empty) return {};

    const usersById = Object.fromEntries(usersSnap.docs.map((d) => [d.id, d.data()]));

    const students: StudentRecord[] = usersPrivSnap.docs.map((d) => {
      const data = d.data();
      const pub = usersById[d.id] ?? {};
      return {
        id: d.id,
        fullName: data.fullName,
        email: data.email,
        phoneE164: data.phoneE164,
        role: (pub.role as StudentRecord['role']) ?? 'STUDENT',
        plan: data.plan,
        assignedDays: data.assignedDays ?? [],
        ...(typeof data.isAlternate === 'boolean' ? { isAlternate: data.isAlternate } : {}),
        ...(data.requestedPlan ? { requestedPlan: data.requestedPlan as StudentRecord['requestedPlan'] } : {}),
        ...(data.requestedDays ? { requestedDays: data.requestedDays as StudentRecord['requestedDays'] } : {}),
        monthlyPriceCents: data.monthlyPriceCents ?? 0,
        monthlyPaymentStatus: data.monthlyPaymentStatus ?? 'UPCOMING',
        monthlyPaymentMonth: data.monthlyPaymentMonth ?? '',
        sessionsUsedByWeekday: data.sessionsUsedByWeekday ?? { TUE: 0, THU: 0 },
        bookedSessionIds: data.bookedSessionIds ?? [],
        extraDropInSessionIds: data.extraDropInSessionIds ?? [],
        pendingChange: data.pendingChange ?? null,
        injuries: data.injuries ?? '',
        medicalNotes: data.medicalNotes ?? '',
        dietaryIntolerances: data.dietaryIntolerances ?? [],
        dietaryNotes: data.dietaryNotes ?? '',
        adminNotes: data.adminNotes ?? '',
        ...(data.reminderSentAt ? { reminderSentAt: data.reminderSentAt as string } : {}),
        active: typeof pub.active === 'boolean' ? pub.active : true,
        createdAt: (pub.createdAt as string) ?? data.updatedAt ?? new Date().toISOString(),
      };
    });

    const bookingsBySession: Record<string, RegularSession['bookings']> = {};
    for (const d of bookingsSnap.docs) {
      const b = d.data() as RegularSession['bookings'][number];
      if (!bookingsBySession[b.sessionId]) bookingsBySession[b.sessionId] = [];
      bookingsBySession[b.sessionId].push(b);
    }

    const sessions: RegularSession[] = sessionsSnap.docs
      .map((d) => ({
        ...(d.data() as Omit<RegularSession, 'bookings'>),
        id: d.id,
        durationHours: (d.data().durationHours as number) ?? 1,
        bookings: bookingsBySession[d.id] ?? [],
      }))
      .sort((a, b) => a.dateKey.localeCompare(b.dateKey));

    const houses = housesSnap.docs.map((d) => ({ ...(d.data() as RetreatHouse), id: d.id }));
    const finByEvt = Object.fromEntries(eventFinSnap.docs.map((d) => [d.id, d.data()]));
    const partsByEvt: Record<string, EventParticipantOp[]> = {};
    for (const d of participantsSnap.docs) {
      const p = d.data() as EventParticipantOp;
      if (!partsByEvt[p.eventId]) partsByEvt[p.eventId] = [];
      partsByEvt[p.eventId].push(p);
    }
    const billingByEvt: Record<string, Record<string, EventParticipantBilling>> = {};
    for (const d of billingSnap.docs) {
      const b = d.data() as EventParticipantBilling;
      if (!billingByEvt[b.eventId]) billingByEvt[b.eventId] = {};
      billingByEvt[b.eventId][b.participantId] = b;
    }

    const events: StudioEvent[] = eventsSnap.docs.map((d) => {
      const f = finByEvt[d.id] ?? {};
      const hId = (f.houseId as string) || undefined;
      return {
        ...(d.data() as StudioEvent),
        id: d.id,
        roomCostCents: (f.roomCostCents as number) ?? 0,
        targetMinProfitCents: (f.targetMinProfitCents as number) ?? 0,
        includeTaxAndFees: Boolean(f.includeTaxAndFees),
        ivaRate: (f.ivaRate as number) ?? 0.21,
        gatewayFeeRate: (f.gatewayFeeRate as number) ?? 0.015,
        gatewayFeeFixedCents: (f.gatewayFeeFixedCents as number) ?? 25,
        collaboratorMode: (f.collaboratorMode as StudioEvent['collaboratorMode']) ?? 'NONE',
        collaboratorValue: (f.collaboratorValue as number) ?? 0,
        ...(typeof f.cofounderAccessEnabled === 'boolean'
          ? { cofounderAccessEnabled: f.cofounderAccessEnabled }
          : {}),
        ...(f.cofounderEmail ? { cofounderEmail: f.cofounderEmail as string } : {}),
        ...(f.cofounderName ? { cofounderName: f.cofounderName as string } : {}),
        houseId: hId,
        houseSnapshot: hId ? houses.find((h) => h.id === hId) ?? null : null,
        expenses: (f.expenses as StudioEvent['expenses']) ?? [],
        participants: partsByEvt[d.id] ?? [],
        participantBilling: billingByEvt[d.id] ?? {},
      };
    });

    const settings = settingsSnap.exists()
      ? ({
          ...(settingsSnap.data() as StudioSettings),
          ...(settingsPrivSnap.exists() ? settingsPrivSnap.data() : {}),
          id: 'public',
          hourlyRoomCostCents:
            (settingsPrivSnap.data()?.hourlyRoomCostCents as number | undefined) ??
            (settingsSnap.data().hourlyRoomCostCents as number | undefined) ??
            2400,
          minHourlyProfitCents:
            (settingsPrivSnap.data()?.minHourlyProfitCents as number | undefined) ??
            (settingsSnap.data().minHourlyProfitCents as number | undefined) ??
            4000,
          materialPdfUrl:
            (settingsSnap.data().materialPdfUrl as string | undefined) ??
            '/docs/material-shaleta-2026-2027.pdf',
          materialImageUrl:
            (settingsSnap.data().materialImageUrl as string | undefined) ??
            '/docs/material-shaleta-2026-2027.png',
          calendarYear:
            (settingsSnap.data().calendarYear as number | undefined) ?? new Date().getFullYear(),
        } as StudioSettings)
      : undefined;

    return {
      settings,
      students,
      sessions,
      houses,
      events,
      paymentSubmissions: paymentsSnap.docs.map((d) => ({ ...(d.data() as PaymentSubmission), id: d.id })),
      financeEntries: financeSnap.docs.map((d) => ({ ...(d.data() as FinanceEntry), id: d.id })),
      inquiries: inquiriesSnap.docs.map((d) => ({ ...(d.data() as ServiceInquiry), id: d.id })),
      gallery: gallerySnap.docs
        .map((d) => ({ ...(d.data() as GalleryItem), id: d.id }))
        .sort((a, b) => a.sortOrder - b.sortOrder),
      notifications: notifSnap.docs.map((d) => ({ ...(d.data() as AppNotification), id: d.id })),
      vouchers: vouchersSnap.docs.map((d) => ({ ...(d.data() as SundayVoucherCredit), id: d.id })),
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, 'admin_state');
  }
}

export async function saveInquiryToFirestore(inquiry: ServiceInquiry): Promise<void> {
  try {
    await setDoc(
      doc(db, 'serviceInquiries', inquiry.id),
      stripUndefined(inquiry as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `serviceInquiries/${inquiry.id}`);
  }
}

export async function saveStudioSettingsToFirestore(settings: StudioSettings): Promise<void> {
  try {
    const { publicSettings, privateSettings } = splitStudioSettings(settings);
    await setDoc(doc(db, 'studioSettings', 'public'), publicSettings);
    await setDoc(doc(db, 'studioSettings', 'private'), privateSettings);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, 'studioSettings/public');
  }
}

export async function saveGalleryItemToFirestore(item: GalleryItem): Promise<void> {
  try {
    await setDoc(doc(db, 'galleryItems', item.id), item);
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `galleryItems/${item.id}`);
  }
}

export async function saveFinanceEntryToFirestore(entry: FinanceEntry): Promise<void> {
  try {
    await setDoc(
      doc(db, 'financeEntries', entry.id),
      stripUndefined(entry as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `financeEntries/${entry.id}`);
  }
}

export async function saveNotificationToFirestore(notif: AppNotification): Promise<void> {
  try {
    await setDoc(
      doc(db, 'notifications', notif.id),
      stripUndefined(notif as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `notifications/${notif.id}`);
  }
}

export async function saveHouseToFirestore(house: RetreatHouse): Promise<void> {
  try {
    await setDoc(
      doc(db, 'retreatHouses', house.id),
      stripUndefined(house as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `retreatHouses/${house.id}`);
  }
}

export async function savePaymentSubmissionToFirestore(sub: PaymentSubmission): Promise<void> {
  try {
    await setDoc(
      doc(db, 'paymentSubmissions', sub.referenceCode),
      stripUndefined(sub as unknown as Record<string, unknown>)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `paymentSubmissions/${sub.referenceCode}`);
  }
}
