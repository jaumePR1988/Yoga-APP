import type {
  AppNotification,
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
} from '../types/domain';
import {
  getFirstTuesdayOfNextMonth,
  getNextWeekday,
  getNextWeekendRange,
  getSundaysInMonth,
  getUpcomingPollMonthKey,
  toDateKey,
} from '../domain/dateUtils';
import { getActiveSessionsInMonth } from '../domain/annualCalendar';

function pad(n: number) {
  return String(n).padStart(2, '0');
}

function getCurrentMonthKey(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`;
}

function getNextMonthKey(): string {
  const d = new Date();
  const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return `${next.getFullYear()}-${pad(next.getMonth() + 1)}`;
}

function getMonthTuesThurs(year: number, monthIndex: number): { dateKey: string; dayOfWeek: 'TUE' | 'THU' }[] {
  const res: { dateKey: string; dayOfWeek: 'TUE' | 'THU' }[] = [];
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();
  for (let day = 1; day <= daysInMonth; day++) {
    const dt = new Date(year, monthIndex, day);
    const wd = dt.getDay();
    if (wd === 2) res.push({ dateKey: `${year}-${pad(monthIndex + 1)}-${pad(day)}`, dayOfWeek: 'TUE' });
    if (wd === 4) res.push({ dateKey: `${year}-${pad(monthIndex + 1)}-${pad(day)}`, dayOfWeek: 'THU' });
  }
  return res;
}

export function createSeedState(): ShaletaState {
  const now = new Date();
  const currentYear = now.getFullYear();
  const currentMonthIdx = now.getMonth();
  const ym = getCurrentMonthKey();
  const nextYm = getNextMonthKey();

  const settings: StudioSettings = {
    id: 'public',
    studioName: 'Shaleta',
    founderName: 'Laura Griera',
    tagline: {
      es: 'Yoga consciente, calma natural y comunidad en el Vallès y Gallecs.',
      ca: 'Ioga conscient, calma natural i comunitat al Vallès i Gallecs.',
    },
    pricing: {
      plan1DayCents: 3000,
      plan2DaysCents: 5000,
      dropInCents: 1000,
    },
    regularSchedule: {
      days: ['TUE', 'THU'],
      startTime: '20:00',
      durationMin: 60,
      capacity: 14,
    },
    whatsappContactE164: '+34661722696',
    bizumPhone: '661 722 696',
    bankIban: 'ES91 2100 0418 4502 0005 1332',
    bankHolder: 'Laura Griera · Shaleta',
    studioLocation: {
      publicArea: 'Mollet del Vallès · Barcelona',
      exactName: 'Espai Shaleta',
      address: 'Carrer de l’Harmonia 18, Mollet del Vallès, 08100 Barcelona',
      googleMapsUrl: 'https://maps.google.com/?q=Mollet+del+Valles+Barcelona',
      accessNotes: 'Llegar 10 minutos antes. Esterillas de corcho y mantas disponibles en sala.',
    },
    closures: [`${currentYear}-01-01`, `${currentYear}-01-06`, `${currentYear}-05-01`, `${currentYear}-08-15`, `${currentYear}-12-25`],
    defaultRetreatMinProfitCents: 30000,
    hourlyRoomCostCents: 2400,
    minHourlyProfitCents: 4000,
    materialPdfUrl: '/docs/material-shaleta-2026-2027.pdf',
    materialImageUrl: '/docs/material-shaleta-2026-2027.png',
    calendarYear: currentYear,
    cofounderEmail: 'claudia.arte@shaleta.es',
    normativaSections: [
      {
        id: 'norm-1',
        title: {
          es: 'Horario, reservas y aforo máximo',
          ca: 'Horari, reserves i aforament màxim',
        },
        body: {
          es: 'Las clases regulares de Shaleta son martes y jueves de 20:00 a 21:00 h con un aforo máximo de 14 personas por sesión. Solo puedes reservar en el día que tienes asignado (máximo 4 sesiones al mes por día asignado).',
          ca: 'Les classes regulars de Shaleta són dimarts i dijous de 20:00 a 21:00 h amb un aforament màxim de 14 persones per sessió. Només pots reservar el dia que tens assignat (màxim 4 sessions al mes per dia assignat).',
        },
      },
      {
        id: 'norm-2',
        title: {
          es: 'No recuperación y aviso de ausencia',
          ca: 'No recuperació i avís d’absència',
        },
        body: {
          es: 'Las clases perdidas no son reembolsables, no se recuperan ni se descuentan de la cuota mensual. Si no puedes venir, te agradecemos avisar tu ausencia desde la app para que Laura pueda organizar la sala.',
          ca: 'Les classes perdudes no són reemborsables, no es recuperen ni es descompten de la quota mensual. Si no pots venir, agraïm avisar la teva absència des de l’app perquè la Laura pugui organitzar la sala.',
        },
      },
      {
        id: 'norm-3',
        title: {
          es: 'Meses de 5 semanas',
          ca: 'Mesos de 5 setmanes',
        },
        body: {
          es: 'En los meses con 5 martes o 5 jueves, la cuota mensual cubre 4 sesiones del día asignado. La 5ª sesión puede reservarse como clase suelta por 10 € si hay plaza disponible.',
          ca: 'En els mesos amb 5 dimarts o 5 dijous, la quota mensual cobreix 4 sessions del dia assignat. La 5a sessió es pot reservar com a classe solta per 10 € si hi ha plaça disponible.',
        },
      },
      {
        id: 'norm-4',
        title: {
          es: 'Pagos, bajas y cambios de tarifa (2→1)',
          ca: 'Pagaments, baixes i canvis de tarifa (2→1)',
        },
        body: {
          es: 'Durante la última semana del mes se envía recordatorio para abonar la cuota del mes siguiente. Las bajas o cambios de tarifa de 2 días a 1 día deben solicitarse con 1 mes natural completo de antelación.',
          ca: 'Durant l’última setmana del mes s’envia recordatori per abonar la quota del mes següent. Les baixes o canvis de tarifa de 2 dies a 1 dia s’han de demanar amb 1 mes natural complet d’antelació.',
        },
      },
      {
        id: 'norm-5',
        title: {
          es: 'Domingos en sala y Gallecs',
          ca: 'Diumenges en sala i Gallecs',
        },
        body: {
          es: 'Requieren mínimo 7 asistentes para confirmarse (máximo 14 en sala). Una vez confirmada la reserva no admite cancelación ni reembolso; en caso de imprevisto puedes solicitar ceder tu plaza a una amiga vía Laura.',
          ca: 'Requereixen mínim 7 assistents per confirmar-se (màxim 14 en sala). Un cop confirmada la reserva no admet cancel·lació ni reemborsament; en cas d’imprevist pots demanar cedir la plaça a una amiga via Laura.',
        },
      },
    ],
    updatedAt: now.toISOString(),
  };

  const students: StudentRecord[] = [
    {
      id: 'stu-anna',
      fullName: 'Anna Soler',
      email: 'anna.soler@ejemplo.es',
      phoneE164: '+34611223344',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'REMINDER_SENT',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 3, THU: 3 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: 'Molestia leve lumbar L4-L5',
      medicalNotes: 'Evitar flexiones profundas sin soporte. Usar bloques y bolster en savasana.',
      dietaryIntolerances: ['Gluten'],
      dietaryNotes: 'Prefiere opciones sin gluten en retiros y talleres.',
      adminNotes: 'Lleva 14 meses en Shaleta. Muy constante.',
      active: true,
      createdAt: `${currentYear}-01-12T10:00:00Z`,
    },
    {
      id: 'stu-clara',
      fullName: 'Clara Martínez',
      email: 'clara.m@ejemplo.es',
      phoneE164: '+34622334455',
      role: 'STUDENT',
      plan: 'PLAN_1_DAY',
      assignedDays: ['TUE'],
      isAlternate: true,
      monthlyPriceCents: 3000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 4, THU: 0 }, // triggers 5th-week demo!
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: ['Lactosa'],
      dietaryNotes: 'Bebida vegetal en infusiones.',
      adminNotes: 'Interesada en el próximo retiro de primavera.',
      active: true,
      createdAt: `${currentYear}-02-04T10:00:00Z`,
    },
    {
      id: 'stu-marta',
      fullName: 'Marta Rovira',
      email: 'marta.rovira@ejemplo.es',
      phoneE164: '+34633445566',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 2, THU: 2 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: {
        type: 'DOWNGRADE_2_TO_1',
        targetPlan: 'PLAN_1_DAY',
        targetDays: ['TUE'],
        requestedAt: now.toISOString().slice(0, 10),
        effectiveMonth: (() => {
          const eff = new Date(currentYear, currentMonthIdx + 2, 1);
          return `${eff.getFullYear()}-${pad(eff.getMonth() + 1)}`;
        })(),
        reason: 'Por horario laboral pasa a venir solo martes.',
      },
      injuries: 'Tendinitis hombro derecho',
      medicalNotes: 'No cargar peso excesivo en chaturanga.',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: 'Avisó correctamente con 1 mes natural.',
      active: true,
      createdAt: `${currentYear}-01-20T10:00:00Z`,
    },
    {
      id: 'stu-laia',
      fullName: 'Laia Puig',
      email: 'laia.puig@ejemplo.es',
      phoneE164: '+34644556677',
      role: 'STUDENT',
      plan: 'PLAN_1_DAY',
      assignedDays: ['THU'],
      monthlyPriceCents: 3000,
      monthlyPaymentStatus: 'OVERDUE',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 0, THU: 2 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: ['Frutos secos'],
      dietaryNotes: 'Alergia leve a nueces.',
      adminNotes: 'Pendiente confirmar Bizum del mes.',
      active: true,
      createdAt: `${currentYear}-03-01T10:00:00Z`,
    },
    {
      id: 'stu-nuria',
      fullName: 'Núria Vidal',
      email: 'nuria.v@ejemplo.es',
      phoneE164: '+34655667788',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 3, THU: 3 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: 'Embarazo (2º trimestre)',
      medicalNotes: 'Adaptar torsiones y evitar decúbito supino prolongado.',
      dietaryIntolerances: ['Vegetariana'],
      dietaryNotes: 'Menú ovolactovegetariano.',
      adminNotes: 'Confirmado apto médico para yoga suave.',
      active: true,
      createdAt: `${currentYear}-02-15T10:00:00Z`,
    },
    {
      id: 'stu-elena',
      fullName: 'Elena Camps',
      email: 'elena.camps@ejemplo.es',
      phoneE164: '+34666778899',
      role: 'STUDENT',
      plan: 'PLAN_1_DAY',
      assignedDays: ['TUE'],
      monthlyPriceCents: 3000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 2, THU: 0 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: '',
      active: true,
      createdAt: `${currentYear}-04-02T10:00:00Z`,
    },
    {
      id: 'stu-sofia',
      fullName: 'Sofía Navarro',
      email: 'sofia.n@ejemplo.es',
      phoneE164: '+34677889900',
      role: 'STUDENT',
      plan: 'DROP_IN',
      assignedDays: [],
      monthlyPriceCents: 1000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 0, THU: 0 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: 'Rodilla izquierda operada',
      medicalNotes: 'Usar manta doblada bajo la rodilla en cuadrupedia.',
      dietaryIntolerances: ['Vegana'],
      dietaryNotes: '',
      adminNotes: 'Asiste principalmente a clases sueltas y domingos.',
      active: true,
      createdAt: `${currentYear}-05-10T10:00:00Z`,
    },
    {
      id: 'stu-mireia',
      fullName: 'Mireia Costa',
      email: 'mireia.c@ejemplo.es',
      phoneE164: '+34688990011',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'REMINDER_SENT',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 2, THU: 2 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: '',
      active: true,
      createdAt: `${currentYear}-03-19T10:00:00Z`,
    },
    {
      id: 'stu-alba',
      fullName: 'Alba Ferrer',
      email: 'alba.ferrer@ejemplo.es',
      phoneE164: '+34699001122',
      role: 'STUDENT',
      plan: 'PLAN_1_DAY',
      assignedDays: ['THU'],
      monthlyPriceCents: 3000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 0, THU: 3 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: 'Cervicalgia postural',
      medicalNotes: 'Cuidar extensión cervical.',
      dietaryIntolerances: ['Gluten', 'Lactosa'],
      dietaryNotes: '',
      adminNotes: '',
      active: true,
      createdAt: `${currentYear}-06-05T10:00:00Z`,
    },
    {
      id: 'stu-julia',
      fullName: 'Júlia Serra',
      email: 'julia.serra@ejemplo.es',
      phoneE164: '+34612340987',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'PAID',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 3, THU: 2 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: '',
      active: true,
      createdAt: `${currentYear}-04-14T10:00:00Z`,
    },
    {
      id: 'stu-eva',
      fullName: 'Eva Domingo',
      email: 'eva.domingo@ejemplo.es',
      phoneE164: '+34618776655',
      role: 'STUDENT',
      plan: 'NONE',
      assignedDays: [],
      monthlyPriceCents: 0,
      monthlyPaymentStatus: 'UPCOMING',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 0, THU: 0 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: ['Gluten'],
      dietaryNotes: 'Solo participa en retiros y domingos.',
      adminNotes: 'Alumna de Eventos (sin tarifa mensual Shaleta).',
      active: true,
      createdAt: `${currentYear}-07-02T10:00:00Z`,
    },
    {
      id: 'stu-prueba',
      uid: 'WRuqMjy2Cebl0E5InpceVnOTdLV2',
      fullName: 'Alumna Prueba',
      email: 'alumna.prueba@shaleta.es',
      phoneE164: '+34699001122',
      role: 'STUDENT',
      plan: 'PLAN_2_DAYS',
      assignedDays: ['TUE', 'THU'],
      monthlyPriceCents: 5000,
      monthlyPaymentStatus: 'REMINDER_SENT',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 2, THU: 1 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: 'Molestia leve cervical',
      medicalNotes: 'Evitar presión en cuello',
      dietaryIntolerances: ['Gluten'],
      dietaryNotes: 'Opciones sin gluten',
      adminNotes: 'Cuenta oficial de prueba para alumnas',
      active: true,
      createdAt: `${currentYear}-09-01T10:00:00Z`,
    },
    {
      id: 'cofounder-claudia',
      fullName: 'Clàudia Artista',
      email: 'claudia.arte@shaleta.es',
      phoneE164: '+34619887766',
      role: 'COFOUNDER',
      plan: 'NONE',
      assignedDays: [],
      monthlyPriceCents: 0,
      monthlyPaymentStatus: 'UPCOMING',
      monthlyPaymentMonth: ym,
      sessionsUsedByWeekday: { TUE: 0, THU: 0 },
      bookedSessionIds: [],
      extraDropInSessionIds: [],
      pendingChange: null,
      injuries: '',
      medicalNotes: '',
      dietaryIntolerances: [],
      dietaryNotes: '',
      adminNotes: 'Co-fundadora del Taller Arte y Asana (acuerdo 50/50).',
      active: true,
      createdAt: `${currentYear}-01-10T10:00:00Z`,
    },
  ];

  // Build real Tue/Thu sessions for the current month (plus ensure 5th Tuesday demo slot)
  const todayKey = toDateKey(now);
  const tueThus = getMonthTuesThurs(currentYear, currentMonthIdx);
  const firstUpcomingKey = tueThus.find((item) => item.dateKey >= todayKey)?.dateKey;
  const sessions: RegularSession[] = tueThus.map((item, idx) => {
    const isUpcoming = item.dateKey >= todayKey;
    const roster = students.filter(
      (s) =>
        s.role === 'STUDENT' &&
        (s.plan === 'PLAN_2_DAYS' || s.assignedDays.includes(item.dayOfWeek)) &&
        (!isUpcoming || s.id !== 'stu-anna') &&
        (!isUpcoming || s.id !== 'stu-prueba' || item.dateKey === firstUpcomingKey)
    );
    const subset = idx % 2 === 0 ? roster : roster.slice(0, Math.min(roster.length, 6));
    // Guarantee stu-prueba stays on the first upcoming session even if subset is sliced to 6
    const pruebaRec = students.find((s) => s.id === 'stu-prueba');
    if (item.dateKey === firstUpcomingKey && pruebaRec && !subset.some((s) => s.id === 'stu-prueba')) {
      subset.push(pruebaRec);
    }
    const bookings = subset.map((s) => ({
      id: `${item.dateKey}_${s.id}`,
      sessionId: item.dateKey,
      studentId: s.id,
      studentName: s.fullName,
      bookingType: s.plan,
      status: item.dateKey < todayKey ? ('ATTENDED' as const) : ('CONFIRMED' as const),
      hasInjuryAlert: Boolean(s.injuries),
      injurySafetyNote: s.injuries,
      quotaConsumed: true,
      isFifthWeekDropIn: false,
      createdAt: `${item.dateKey}T09:00:00Z`,
    }));

    return {
      id: item.dateKey,
      dateKey: item.dateKey,
      billingMonth: ym,
      dayOfWeek: item.dayOfWeek,
      startTime: '20:00',
      endTime: '21:00',
      coachId: idx === 1 ? 'coach-ina' : 'admin-laura',
      coachName: idx === 1 ? 'Ina Morales (Coach)' : 'Laura Griera',
      capacity: 14,
      occupiedCount: bookings.length,
      confirmedCount: bookings.length,
      pendingVerificationCount: 0,
      status: 'SCHEDULED',
      notes: item.dayOfWeek === 'TUE' ? 'Hatha Vinyasa suave' : 'Yin & Respiración consciente',
      durationHours: 1,
      bookings,
    };
  });

  // Add a guaranteed 5th-week Tuesday session if current month only has 4 Tuesdays
  const tueSessions = sessions.filter((s) => s.dayOfWeek === 'TUE');
  if (tueSessions.length === 4) {
    const fifthDate = getFirstTuesdayOfNextMonth(currentYear, currentMonthIdx);
    const fifthDemoStudents = students
      .filter((s) => s.role === 'STUDENT' && s.id !== 'stu-anna' && s.id !== 'stu-prueba' && s.plan !== 'NONE')
      .slice(0, 5);
    sessions.push({
      id: fifthDate,
      dateKey: fifthDate,
      billingMonth: ym,
      dayOfWeek: 'TUE',
      startTime: '20:00',
      endTime: '21:00',
      coachId: 'coach-ina',
      coachName: 'Ina Morales (Coach)',
      capacity: 14,
      occupiedCount: fifthDemoStudents.length,
      confirmedCount: fifthDemoStudents.length,
      pendingVerificationCount: 0,
      status: 'SCHEDULED',
      notes: '5ª sesión del mes · Disponible como clase suelta (10 €)',
      durationHours: 1,
      bookings: fifthDemoStudents.map((s) => ({
        id: `${fifthDate}_${s.id}`,
        sessionId: fifthDate,
        studentId: s.id,
        studentName: s.fullName,
        bookingType: 'DROP_IN',
        status: 'CONFIRMED',
        hasInjuryAlert: Boolean(s.injuries),
        injurySafetyNote: s.injuries,
        quotaConsumed: false,
        isFifthWeekDropIn: true,
        createdAt: `${now.toISOString()}`,
      })),
    });
  }

  // Highlight extra material on one upcoming session
  const nextMaterialSession =
    sessions.find((s) => s.status === 'SCHEDULED' && s.dateKey >= todayKey) ??
    sessions[sessions.length - 1];
  if (nextMaterialSession) {
    nextMaterialSession.extraMaterial = ['Rueda "Wheel"', '2 Bloques'];
  }

  // Sync Anna's and Alumna Prueba's bookedSessionIds strictly to sessions where they have a booking
  const anna = students[0];
  anna.bookedSessionIds = sessions
    .filter((s) => s.bookings.some((b) => b.studentId === anna.id))
    .map((s) => s.id);
  const alumnaPrueba = students.find((s) => s.id === 'stu-prueba');
  if (alumnaPrueba) {
    alumnaPrueba.bookedSessionIds = sessions
      .filter((s) => s.bookings.some((b) => b.studentId === alumnaPrueba.id))
      .map((s) => s.id);
  }

  const houses: RetreatHouse[] = [
    {
      id: 'house-can-oliva',
      name: 'Masía Can Oliva',
      region: 'Montseny · Barcelona',
      address: 'Camí de la Font 14, Sant Esteve de Palautordera, 08461 Barcelona',
      googleMapsUrl: 'https://maps.google.com/?q=Montseny+Barcelona',
      contactName: 'Pere & Montse',
      contactPhoneE164: '+34650112233',
      pricingModel: 'WHOLE_HOUSE',
      wholeHouseTotalCents: 135000, // 1.350 € fin de semana completo
      ratePerPersonCents: 0,
      rateUnit: 'PER_STAY',
      organizersPayPerPerson: false,
      maxCapacity: 14,
      rooms: [
        { roomId: 'r-oliva-1', label: 'Hab. Olivo (Suite)', capacity: 2, bedConfig: '1 doble + baño privado', hasPrivateBath: true, supplementCents: 4500 },
        { roomId: 'r-oliva-2', label: 'Hab. Lavanda', capacity: 3, bedConfig: '3 individuales', hasPrivateBath: true, supplementCents: 0 },
        { roomId: 'r-oliva-3', label: 'Hab. Romero', capacity: 3, bedConfig: '3 individuales', hasPrivateBath: false, supplementCents: 0 },
        { roomId: 'r-oliva-4', label: 'Hab. Encina', capacity: 4, bedConfig: '4 individuales', hasPrivateBath: false, supplementCents: 0 },
        { roomId: 'r-oliva-5', label: 'Hab. Terracota', capacity: 2, bedConfig: '2 individuales', hasPrivateBath: true, supplementCents: 2000 },
      ],
      notes: 'Sala diáfana de madera con chimenea y terraza mirando al Montseny.',
      imageUrl: '/images/retreat-masia.jpg',
    },
    {
      id: 'house-emporda',
      name: 'Ca l’Alzina Empordà',
      region: 'Baix Empordà · Girona',
      address: 'Veïnat de les Oliveres s/n, Ullastret, 17114 Girona',
      googleMapsUrl: 'https://maps.google.com/?q=Ullastret+Girona',
      contactName: 'Sílvia',
      contactPhoneE164: '+34640998877',
      pricingModel: 'PER_PERSON',
      wholeHouseTotalCents: 0,
      ratePerPersonCents: 8200, // 82 €/persona/noche con pensión completa
      rateUnit: 'PER_NIGHT',
      organizersPayPerPerson: true,
      maxCapacity: 16,
      rooms: [
        { roomId: 'r-emp-1', label: 'Hab. Tramuntana', capacity: 2, bedConfig: '1 cama king', hasPrivateBath: true, supplementCents: 5000 },
        { roomId: 'r-emp-2', label: 'Hab. Calma', capacity: 4, bedConfig: '4 camas individuales', hasPrivateBath: true, supplementCents: 0 },
        { roomId: 'r-emp-3', label: 'Hab. Brisa', capacity: 4, bedConfig: '4 camas individuales', hasPrivateBath: false, supplementCents: 0 },
      ],
      notes: 'Incluye desayuno, comida vegetariana y cena de proximidad.',
      imageUrl: '/images/retreat-table.jpg',
    },
  ];

  const plusDays = (n: number) => {
    const d = new Date(now.getTime() + n * 86400000);
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  };

  // Real-calendar dates so every Sunday, Saturday workshop, and Fri-Sun retreat matches the actual calendar
  const retreatRange = getNextWeekendRange(now, 18); // Always Friday -> Sunday
  const pollMonth = getUpcomingPollMonthKey(now);
  const pollSundays = getSundaysInMonth(pollMonth);
  const nextSundaySala = pollSundays[0] ?? getNextWeekday(now, 0, 1);
  const nextSundayGallecs = pollSundays[1] ?? getNextWeekday(now, 0, 8);
  const nextSaturdayWorkshop = getNextWeekday(now, 6, 3); // Next real Saturday
  const nextSaturdayPrivate = getNextWeekday(now, 6, 10); // Following real Saturday

  const byId = (id: string) => students.find((s) => s.id === id)!;
  const makeSundayParticipant = (
    eventId: string,
    id: string,
    studentId: string,
    rosterStatus: 'CONFIRMED' | 'PENDING_VERIFICATION' | 'INTERESTED',
    daysAgo: number,
    dietaryNotesOverride?: string
  ) => {
    const s = byId(studentId);
    return {
      id,
      eventId,
      userId: s.id,
      fullName: s.fullName,
      phoneE164: s.phoneE164,
      rosterStatus,
      hasInjuryAlert: Boolean(s.injuries),
      injurySafetyNote: s.injuries,
      dietaryIntolerances: s.dietaryIntolerances,
      dietaryNotes: dietaryNotesOverride ?? s.dietaryNotes,
      checkedIn: false,
      transferCount: 0,
      createdAt: plusDays(-daysAgo),
    };
  };

  const makeSundayBilling = (
    eventId: string,
    participantId: string,
    studentId: string,
    priceCents: number,
    method: 'BIZUM_P2P' | 'CASH' | 'BANK_TRANSFER' = 'BIZUM_P2P'
  ) => ({
    participantId,
    eventId,
    userId: studentId,
    agreedPriceCents: priceCents,
    roomSupplementCents: 0,
    depositPaidCents: priceCents,
    balancePaidCents: 0,
    refundedCents: 0,
    balanceDueCents: 0,
    paymentStatus: 'PAID' as const,
    paymentTrack: 'MANUAL_ASSISTED' as const,
    paymentMethod: method,
  });

  const events: StudioEvent[] = [
    {
      id: 'evt-retreat-montseny',
      kind: 'RETREAT',
      isPublic: true,
      title: 'Retiro Calma & Tierra · Montseny',
      summary: 'Fin de semana de yoga, silencio, cocina de temporada y baños de bosque.',
      description:
        'Un retiro íntimo de tres días en Masía Can Oliva para volver al cuerpo, ralentizar el ritmo y reconectar con la respiración y la naturaleza mediterránea. Incluye prácticas de Hatha, Yin, meditación guiada, senderismo consciente y alimentación vegetariana de proximidad.',
      coverImageUrl: '/images/retreat-masia.jpg',
      startDate: retreatRange.startDate,
      endDate: retreatRange.endDate,
      startTime: '17:00',
      endTime: '16:30',
      nights: 2,
      accountingMonth: nextYm,
      status: 'OPEN',
      minParticipants: 8,
      maxParticipants: 12,
      occupiedCount: 6,
      confirmedCount: 5,
      pendingVerificationCount: 1,
      priceCents: 36000, // 360 €
      depositCents: 12000, // 120 € paga y señal
      targetMinProfitCents: 30000, // 300 € beneficio neto mínimo
      roomCostCents: 0,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'NONE',
      collaboratorValue: 0,
      organizersCount: 2,
      houseId: 'house-can-oliva',
      houseSnapshot: houses[0],
      location: {
        publicArea: 'Montseny · Sant Esteve de Palautordera',
        exactName: 'Masía Can Oliva',
        address: 'Camí de la Font 14, Sant Esteve de Palautordera, 08461 Barcelona',
        googleMapsUrl: 'https://maps.google.com/?q=Montseny+Barcelona',
        accessNotes: 'Te enviaremos el punto exacto del aparcamiento y ruta al confirmar tu reserva.',
      },
      locationVisibility: 'ENROLLED_ONLY',
      canvaAsset: {
        type: 'IMAGE',
        title: 'Dossier & Planning del Retiro (Canva)',
        url: 'https://www.canva.com/design/example-shaleta-retiro/view',
        previewImageUrl: '/images/retreat-table.jpg',
      },
      assignedCoachIds: ['coach-ina'],
      coachNames: ['Laura Griera', 'Ina Morales'],
      cancellationPolicy: 'NON_REFUNDABLE_DEPOSIT',
      rooms: [
        { roomId: 'r-oliva-1', label: 'Hab. Olivo (Suite)', capacity: 2, bedConfig: '1 doble + baño', hasPrivateBath: true, supplementCents: 4500, assignedParticipantIds: ['p-ret-1', 'p-ret-5'] },
        { roomId: 'r-oliva-2', label: 'Hab. Lavanda', capacity: 3, bedConfig: '3 individuales', hasPrivateBath: true, supplementCents: 0, assignedParticipantIds: ['p-ret-2', 'p-ret-3'] },
        { roomId: 'r-oliva-3', label: 'Hab. Romero', capacity: 3, bedConfig: '3 individuales', hasPrivateBath: false, supplementCents: 0, assignedParticipantIds: ['p-ret-4'] },
        { roomId: 'r-oliva-4', label: 'Hab. Encina', capacity: 4, bedConfig: '4 individuales', hasPrivateBath: false, supplementCents: 0, assignedParticipantIds: ['p-ret-6'] },
      ],
      scheduleItems: [
        { id: 'sc-1', dayIndex: 1, dayLabel: 'Viernes', startTime: '17:00', endTime: '18:30', title: 'Llegada, infusión y reparto de habitaciones', description: 'Bienvenida cálida junto a la terraza.', category: 'LOGISTICS' },
        { id: 'sc-2', dayIndex: 1, dayLabel: 'Viernes', startTime: '19:00', endTime: '20:15', title: 'Círculo de apertura y Yin restaurativo', description: 'Soltar tensiones del viaje.', category: 'YOGA' },
        { id: 'sc-3', dayIndex: 1, dayLabel: 'Viernes', startTime: '20:45', endTime: '22:00', title: 'Cena de otoño de proximidad', description: 'Crema de calabaza, pan de masa madre e infusiones.', category: 'MEAL' },
        { id: 'sc-4', dayIndex: 2, dayLabel: 'Sábado', startTime: '08:00', endTime: '09:30', title: 'Pranayama y Vinyasa suave al amanecer', description: 'Activación consciente frente al Montseny.', category: 'YOGA' },
        { id: 'sc-5', dayIndex: 2, dayLabel: 'Sábado', startTime: '10:00', endTime: '11:15', title: 'Desayuno lento en mesa de roble', description: 'Higos, avena tibia, fruta de temporada.', category: 'MEAL' },
        { id: 'sc-6', dayIndex: 2, dayLabel: 'Sábado', startTime: '12:00', endTime: '14:00', title: 'Paseo en silencio y escritura meditativa', description: 'Ruta circular por el encinar.', category: 'WORKSHOP' },
        { id: 'sc-7', dayIndex: 3, dayLabel: 'Domingo', startTime: '08:30', endTime: '10:00', title: 'Práctica de integración', description: 'Respiración, movilidad y savasana largo.', category: 'YOGA' },
        { id: 'sc-8', dayIndex: 3, dayLabel: 'Domingo', startTime: '15:00', endTime: '16:15', title: 'Círculo de cierre y despedida', description: 'Integración y regreso en calma.', category: 'WORKSHOP' },
      ],
      expenses: [
        { id: 'ex-r-1', label: 'Alquiler Masía Can Oliva (casa entera)', category: 'ACCOMMODATION', costMode: 'FIXED', includesOrganizers: false, estimatedAmountCents: 135000, paidAmountCents: 50000, paymentStatus: 'PARTIAL', notes: 'Señal abonada. Resto 7 días antes.' },
        { id: 'ex-r-2', label: 'Catering vegetariano & infusiones', category: 'FOOD', costMode: 'PER_PERSON', includesOrganizers: true, estimatedAmountCents: 6800, paidAmountCents: 20000, paymentStatus: 'PARTIAL' },
        { id: 'ex-r-3', label: 'Kit bienvenida (velas, lavanda, libreta)', category: 'MATERIALS', costMode: 'PER_PERSON', includesOrganizers: false, estimatedAmountCents: 1200, paidAmountCents: 0, paymentStatus: 'PENDING' },
        { id: 'ex-r-4', label: 'Seguro RC y difusión', category: 'INSURANCE', costMode: 'FIXED', includesOrganizers: false, estimatedAmountCents: 12000, paidAmountCents: 12000, paymentStatus: 'PAID' },
      ],
      participants: [
        { id: 'p-ret-1', eventId: 'evt-retreat-montseny', userId: 'stu-anna', fullName: 'Anna Soler', phoneE164: '+34611223344', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Molestia lumbar L4-L5', dietaryIntolerances: ['Gluten'], dietaryNotes: 'Pan y pasta sin gluten', roomId: 'r-oliva-1', checkedIn: false, transferCount: 0, createdAt: plusDays(-8) },
        { id: 'p-ret-2', eventId: 'evt-retreat-montseny', userId: 'stu-clara', fullName: 'Clara Martínez', phoneE164: '+34622334455', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: ['Lactosa'], dietaryNotes: 'Leche de avena', roomId: 'r-oliva-2', checkedIn: false, transferCount: 0, createdAt: plusDays(-6) },
        { id: 'p-ret-3', eventId: 'evt-retreat-montseny', userId: 'stu-nuria', fullName: 'Núria Vidal', phoneE164: '+34655667788', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Embarazo 2º trimestre', dietaryIntolerances: ['Vegetariana'], dietaryNotes: '', roomId: 'r-oliva-2', checkedIn: false, transferCount: 0, createdAt: plusDays(-5) },
        { id: 'p-ret-4', eventId: 'evt-retreat-montseny', userId: 'stu-alba', fullName: 'Alba Ferrer', phoneE164: '+34699001122', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Cervicalgia postural', dietaryIntolerances: ['Gluten', 'Lactosa'], dietaryNotes: 'Muy agradecida con opciones suaves', roomId: 'r-oliva-3', checkedIn: false, transferCount: 0, createdAt: plusDays(-3) },
        { id: 'p-ret-5', eventId: 'evt-retreat-montseny', userId: 'stu-mireia', fullName: 'Mireia Costa', phoneE164: '+34688990011', rosterStatus: 'PENDING_VERIFICATION', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: [], dietaryNotes: '', roomId: 'r-oliva-1', checkedIn: false, transferCount: 0, createdAt: plusDays(-1) },
        { id: 'p-ret-6', eventId: 'evt-retreat-montseny', userId: 'stu-prueba', fullName: 'Alumna Prueba', phoneE164: '+34699001122', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Molestia leve cervical', dietaryIntolerances: ['Gluten'], dietaryNotes: 'Opciones sin gluten', roomId: 'r-oliva-4', checkedIn: false, transferCount: 0, createdAt: plusDays(-2) },
      ],
      participantBilling: {
        'p-ret-1': { participantId: 'p-ret-1', eventId: 'evt-retreat-montseny', userId: 'stu-anna', agreedPriceCents: 36000, roomSupplementCents: 4500, depositPaidCents: 12000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 28500, paymentStatus: 'PARTIAL', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P', paymentReference: 'SHALETA-RET-ANNA' },
        'p-ret-2': { participantId: 'p-ret-2', eventId: 'evt-retreat-montseny', userId: 'stu-clara', agreedPriceCents: 36000, roomSupplementCents: 0, depositPaidCents: 12000, balancePaidCents: 24000, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BANK_TRANSFER', paymentReference: 'SHALETA-RET-CLARA' },
        'p-ret-3': { participantId: 'p-ret-3', eventId: 'evt-retreat-montseny', userId: 'stu-nuria', agreedPriceCents: 36000, roomSupplementCents: 0, depositPaidCents: 12000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 24000, paymentStatus: 'PARTIAL', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BANK_TRANSFER', paymentReference: 'SHALETA-RET-NURIA' },
        'p-ret-4': { participantId: 'p-ret-4', eventId: 'evt-retreat-montseny', userId: 'stu-alba', agreedPriceCents: 36000, roomSupplementCents: 0, depositPaidCents: 12000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 24000, paymentStatus: 'PARTIAL', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P', paymentReference: 'SHALETA-RET-ALBA' },
        'p-ret-5': { participantId: 'p-ret-5', eventId: 'evt-retreat-montseny', userId: 'stu-mireia', agreedPriceCents: 36000, roomSupplementCents: 4500, depositPaidCents: 0, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 40500, paymentStatus: 'PENDING_VERIFICATION', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P', paymentReference: 'SHALETA-RET-MIREIA-7K' },
        'p-ret-6': { participantId: 'p-ret-6', eventId: 'evt-retreat-montseny', userId: 'stu-prueba', agreedPriceCents: 36000, roomSupplementCents: 0, depositPaidCents: 12000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 24000, paymentStatus: 'PARTIAL', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P', paymentReference: 'SHALETA-RET-PRUEBA' },
      },
      createdAt: plusDays(-20),
    },
    {
      id: 'evt-sun-sala',
      kind: 'SUNDAY_INDOOR',
      isPublic: true,
      title: 'Domingo Restaurativo en Sala',
      summary: '90 minutos de yoga lento, bloques de corcho, té de hierbas y silencio.',
      description:
        'Sesión especial de domingo por la mañana en sala cálida con luz natural. Mínimo 7 asistentes y máximo 14 para garantizar acompañamiento cercano. Sin cancelación ni reembolso (puedes solicitar cesión a una amiga vía Laura).',
      coverImageUrl: '/images/sunday-sala.jpg',
      startDate: nextSundaySala,
      endDate: nextSundaySala,
      startTime: '10:30',
      endTime: '12:00',
      nights: 0,
      accountingMonth: pollMonth,
      status: 'QUORUM_MET',
      minParticipants: 7,
      maxParticipants: 14,
      occupiedCount: 6,
      confirmedCount: 5,
      pendingVerificationCount: 1,
      priceCents: 2000, // 20 €
      depositCents: 2000,
      targetMinProfitCents: 0,
      roomCostCents: 2400, // 24 € coste sala
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'NONE',
      collaboratorValue: 0,
      organizersCount: 1,
      location: {
        publicArea: 'Mollet del Vallès · Espai Shaleta',
        exactName: 'Espai Shaleta (Sala Principal)',
        address: 'Carrer de l’Harmonia 18, Mollet del Vallès, 08100 Barcelona',
        googleMapsUrl: 'https://maps.google.com/?q=Mollet+del+Valles+Barcelona',
        accessNotes: 'Sala calefactada con suelo de roble y material incluido.',
      },
      locationVisibility: 'PUBLIC',
      canvaAsset: null,
      assignedCoachIds: ['coach-ina'],
      coachNames: ['Laura Griera', 'Ina Morales'],
      cancellationPolicy: 'NO_CANCELLATION',
      rooms: [],
      scheduleItems: [],
      expenses: [
        { id: 'ex-s-1', label: 'Alquiler sala domingo (1 h)', category: 'ROOM_RENT', costMode: 'FIXED', includesOrganizers: false, estimatedAmountCents: 2400, paidAmountCents: 2400, paymentStatus: 'PAID' },
        { id: 'ex-s-2', label: 'Infusión bio y frutos secos', category: 'FOOD', costMode: 'FIXED', includesOrganizers: false, estimatedAmountCents: 1200, paidAmountCents: 1200, paymentStatus: 'PAID' },
      ],
      participants: [
        { id: 'p-ss-1', eventId: 'evt-sun-sala', userId: 'stu-anna', fullName: 'Anna Soler', phoneE164: '+34611223344', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Lumbar L4-L5', dietaryIntolerances: ['Gluten'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-5) },
        { id: 'p-ss-2', eventId: 'evt-sun-sala', userId: 'stu-clara', fullName: 'Clara Martínez', phoneE164: '+34622334455', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: [], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-4) },
        { id: 'p-ss-3', eventId: 'evt-sun-sala', userId: 'stu-marta', fullName: 'Marta Rovira', phoneE164: '+34633445566', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Hombro derecho', dietaryIntolerances: [], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-3) },
        { id: 'p-ss-4', eventId: 'evt-sun-sala', userId: 'stu-elena', fullName: 'Elena Camps', phoneE164: '+34666778899', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: [], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-2) },
        { id: 'p-ss-5', eventId: 'evt-sun-sala', userId: 'stu-julia', fullName: 'Júlia Serra', phoneE164: '+34612340987', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: [], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-2) },
        { id: 'p-ss-6', eventId: 'evt-sun-sala', userId: 'stu-sofia', fullName: 'Sofía Navarro', phoneE164: '+34677889900', rosterStatus: 'PENDING_VERIFICATION', hasInjuryAlert: true, injurySafetyNote: 'Rodilla izquierda', dietaryIntolerances: ['Vegana'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-1) },
        { id: 'p-ss-7', eventId: 'evt-sun-sala', userId: 'stu-alba', fullName: 'Alba Ferrer', phoneE164: '+34699001122', rosterStatus: 'INTERESTED', hasInjuryAlert: true, injurySafetyNote: 'Cervicalgia postural', dietaryIntolerances: ['Gluten', 'Lactosa'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-1) },
        { id: 'p-ss-8', eventId: 'evt-sun-sala', userId: 'stu-eva', fullName: 'Eva Domingo', phoneE164: '+34618776655', rosterStatus: 'INTERESTED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: ['Gluten'], dietaryNotes: 'Interesada en la encuesta del domingo', checkedIn: false, transferCount: 0, createdAt: plusDays(-1) },
      ],
      participantBilling: {
        'p-ss-1': { participantId: 'p-ss-1', eventId: 'evt-sun-sala', userId: 'stu-anna', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P' },
        'p-ss-2': { participantId: 'p-ss-2', eventId: 'evt-sun-sala', userId: 'stu-clara', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'CASH' },
        'p-ss-3': { participantId: 'p-ss-3', eventId: 'evt-sun-sala', userId: 'stu-marta', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P' },
        'p-ss-4': { participantId: 'p-ss-4', eventId: 'evt-sun-sala', userId: 'stu-elena', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BANK_TRANSFER' },
        'p-ss-5': { participantId: 'p-ss-5', eventId: 'evt-sun-sala', userId: 'stu-julia', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P' },
        'p-ss-6': { participantId: 'p-ss-6', eventId: 'evt-sun-sala', userId: 'stu-sofia', agreedPriceCents: 2000, roomSupplementCents: 0, depositPaidCents: 0, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 2000, paymentStatus: 'PENDING_VERIFICATION', paymentTrack: 'MANUAL_ASSISTED', paymentMethod: 'BIZUM_P2P', paymentReference: 'SHALETA-DOM14-SOFIA-2P' },
      },
      createdAt: plusDays(-10),
    },
    {
      id: 'evt-sun-gallecs',
      kind: 'SUNDAY_GALLECS',
      isPublic: true,
      title: 'Domingo al Aire Libre · Gallecs',
      summary: 'Yoga entre campos, pinos mediterráneos y brisa suave de mañana.',
      description:
        'Práctica orgánica al aire libre en el espacio natural de Gallecs. Trae tu esterilla, agua y capa ligera. Mínimo 7 personas para salir adelante; política sin cancelación (solo aviso de ausencia o cesión a una amiga vía Laura). En caso de lluvia ofrecemos reembolso o bono.',
      coverImageUrl: '/images/gallecs-outdoor.jpg',
      startDate: nextSundayGallecs,
      endDate: nextSundayGallecs,
      startTime: '09:30',
      endTime: '11:00',
      nights: 0,
      accountingMonth: pollMonth,
      status: 'OPEN',
      minParticipants: 7,
      maxParticipants: null, // open / configurable
      occupiedCount: 4,
      confirmedCount: 4,
      pendingVerificationCount: 0,
      priceCents: 1500, // 15 €
      depositCents: 1500,
      targetMinProfitCents: 0,
      roomCostCents: 0,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'NONE',
      collaboratorValue: 0,
      organizersCount: 1,
      location: {
        publicArea: 'Espai Rural de Gallecs',
        exactName: 'Prado junto a Santa Maria de Gallecs',
        address: 'Camí de Gallecs, 08100 Mollet del Vallès, Barcelona',
        googleMapsUrl: 'https://maps.google.com/?q=Santa+Maria+de+Gallecs',
        accessNotes: 'Punto de encuentro junto a la iglesia románica de Santa Maria.',
      },
      locationVisibility: 'PUBLIC',
      canvaAsset: null,
      assignedCoachIds: ['coach-ina'],
      coachNames: ['Laura Griera'],
      cancellationPolicy: 'NO_CANCELLATION',
      rooms: [],
      scheduleItems: [],
      expenses: [],
      participants: [
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-1', 'stu-clara', 'CONFIRMED', 4),
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-2', 'stu-marta', 'CONFIRMED', 4),
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-3', 'stu-nuria', 'CONFIRMED', 3),
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-4', 'stu-julia', 'CONFIRMED', 3),
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-5', 'stu-elena', 'INTERESTED', 2, 'Votó en encuesta mensual'),
        makeSundayParticipant('evt-sun-gallecs', 'p-gal-6', 'stu-eva', 'INTERESTED', 1, 'Votó en encuesta mensual'),
      ],
      participantBilling: {
        'p-gal-1': makeSundayBilling('evt-sun-gallecs', 'p-gal-1', 'stu-clara', 1500, 'BIZUM_P2P'),
        'p-gal-2': makeSundayBilling('evt-sun-gallecs', 'p-gal-2', 'stu-marta', 1500, 'CASH'),
        'p-gal-3': makeSundayBilling('evt-sun-gallecs', 'p-gal-3', 'stu-nuria', 1500, 'BANK_TRANSFER'),
        'p-gal-4': makeSundayBilling('evt-sun-gallecs', 'p-gal-4', 'stu-julia', 1500, 'BIZUM_P2P'),
      },
      createdAt: plusDays(-9),
    },
    ...(pollSundays[2]
      ? [
          {
            id: 'evt-sun-poll-3',
            kind: 'SUNDAY_INDOOR' as const,
            isPublic: true,
            title: 'Domingo Vinyasa Suave · Sala',
            summary: 'Flujo pausado y consciente con soporte de bloques y savasana aromático.',
            description:
              'Sesión de encuesta mensual en Espai Shaleta. Mínimo 7 personas para confirmarse y máximo 14 plazas en sala. Si no se llega al mínimo se devuelve el importe.',
            coverImageUrl: '/images/sunday-sala.jpg',
            startDate: pollSundays[2],
            endDate: pollSundays[2],
            startTime: '10:30',
            endTime: '12:00',
            nights: 0,
            accountingMonth: pollMonth,
            status: 'OPEN' as const,
            minParticipants: 7,
            maxParticipants: 14,
            occupiedCount: 2,
            confirmedCount: 2,
            pendingVerificationCount: 0,
            priceCents: 2000,
            depositCents: 2000,
            targetMinProfitCents: 0,
            roomCostCents: 2400,
            includeTaxAndFees: false,
            ivaRate: 0.21,
            gatewayFeeRate: 0.015,
            gatewayFeeFixedCents: 25,
            collaboratorMode: 'NONE' as const,
            collaboratorValue: 0,
            organizersCount: 1,
            location: {
              publicArea: 'Mollet del Vallès · Espai Shaleta',
              exactName: 'Espai Shaleta (Sala Principal)',
              address: 'Carrer de l’Harmonia 18, Mollet del Vallès, 08100 Barcelona',
              googleMapsUrl: 'https://maps.google.com/?q=Mollet+del+Valles+Barcelona',
              accessNotes: 'Sala calefactada con suelo de roble y material incluido.',
            },
            locationVisibility: 'PUBLIC' as const,
            canvaAsset: null,
            assignedCoachIds: ['coach-ina'],
            coachNames: ['Laura Griera'],
            cancellationPolicy: 'NO_CANCELLATION' as const,
            rooms: [],
            scheduleItems: [],
            expenses: [
              { id: 'ex-sp3-1', label: 'Alquiler sala domingo (1 h)', category: 'ROOM_RENT' as const, costMode: 'FIXED' as const, includesOrganizers: false, estimatedAmountCents: 2400, paidAmountCents: 0, paymentStatus: 'PENDING' as const },
            ],
            participants: [
              makeSundayParticipant('evt-sun-poll-3', 'p-sp3-1', 'stu-marta', 'CONFIRMED', 3),
              makeSundayParticipant('evt-sun-poll-3', 'p-sp3-2', 'stu-nuria', 'CONFIRMED', 2),
              makeSundayParticipant('evt-sun-poll-3', 'p-sp3-3', 'stu-clara', 'INTERESTED', 2, 'Votó en encuesta mensual'),
              makeSundayParticipant('evt-sun-poll-3', 'p-sp3-4', 'stu-elena', 'INTERESTED', 1, 'Votó en encuesta mensual'),
            ],
            participantBilling: {
              'p-sp3-1': makeSundayBilling('evt-sun-poll-3', 'p-sp3-1', 'stu-marta', 2000, 'BIZUM_P2P'),
              'p-sp3-2': makeSundayBilling('evt-sun-poll-3', 'p-sp3-2', 'stu-nuria', 2000, 'CASH'),
            },
            createdAt: plusDays(-8),
          },
        ]
      : []),
    ...(pollSundays[3]
      ? [
          {
            id: 'evt-sun-poll-4',
            kind: 'SUNDAY_GALLECS' as const,
            isPublic: true,
            title: 'Domingo Respiración & Calma · Gallecs',
            summary: 'Pranayama, movilidad suave y caminata meditativa entre campos.',
            description:
              'Encuentro al aire libre en Gallecs dentro de la encuesta mensual. Trae tu esterilla, agua y ropa cómoda. Mínimo 7 personas para salir adelante.',
            coverImageUrl: '/images/gallecs-outdoor.jpg',
            startDate: pollSundays[3],
            endDate: pollSundays[3],
            startTime: '09:30',
            endTime: '11:00',
            nights: 0,
            accountingMonth: pollMonth,
            status: 'OPEN' as const,
            minParticipants: 7,
            maxParticipants: null,
            occupiedCount: 1,
            confirmedCount: 1,
            pendingVerificationCount: 0,
            priceCents: 1500,
            depositCents: 1500,
            targetMinProfitCents: 0,
            roomCostCents: 0,
            includeTaxAndFees: false,
            ivaRate: 0.21,
            gatewayFeeRate: 0.015,
            gatewayFeeFixedCents: 25,
            collaboratorMode: 'NONE' as const,
            collaboratorValue: 0,
            organizersCount: 1,
            location: {
              publicArea: 'Espai Rural de Gallecs',
              exactName: 'Prado junto a Santa Maria de Gallecs',
              address: 'Camí de Gallecs, 08100 Mollet del Vallès, Barcelona',
              googleMapsUrl: 'https://maps.google.com/?q=Santa+Maria+de+Gallecs',
              accessNotes: 'Punto de encuentro junto a la iglesia románica de Santa Maria.',
            },
            locationVisibility: 'PUBLIC' as const,
            canvaAsset: null,
            assignedCoachIds: ['coach-ina'],
            coachNames: ['Laura Griera'],
            cancellationPolicy: 'NO_CANCELLATION' as const,
            rooms: [],
            scheduleItems: [],
            expenses: [],
            participants: [
              makeSundayParticipant('evt-sun-poll-4', 'p-sp4-1', 'stu-julia', 'CONFIRMED', 2),
              makeSundayParticipant('evt-sun-poll-4', 'p-sp4-2', 'stu-alba', 'INTERESTED', 1, 'Votó en encuesta mensual'),
            ],
            participantBilling: {
              'p-sp4-1': makeSundayBilling('evt-sun-poll-4', 'p-sp4-1', 'stu-julia', 1500, 'BIZUM_P2P'),
            },
            createdAt: plusDays(-7),
          },
        ]
      : []),
    ...(pollSundays[4]
      ? [
          {
            id: 'evt-sun-poll-5',
            kind: 'SUNDAY_INDOOR' as const,
            isPublic: true,
            title: 'Domingo Yin & Silencio · Sala',
            summary: 'Posturas restaurativas largas para cerrar el mes en calma.',
            description:
              'Quinto domingo del mes incluido en la encuesta mensual. Mínimo 7 personas para confirmarse y máximo 14 en sala.',
            coverImageUrl: '/images/sunday-sala.jpg',
            startDate: pollSundays[4],
            endDate: pollSundays[4],
            startTime: '10:30',
            endTime: '12:00',
            nights: 0,
            accountingMonth: pollMonth,
            status: 'OPEN' as const,
            minParticipants: 7,
            maxParticipants: 14,
            occupiedCount: 0,
            confirmedCount: 0,
            pendingVerificationCount: 0,
            priceCents: 2000,
            depositCents: 2000,
            targetMinProfitCents: 0,
            roomCostCents: 2400,
            includeTaxAndFees: false,
            ivaRate: 0.21,
            gatewayFeeRate: 0.015,
            gatewayFeeFixedCents: 25,
            collaboratorMode: 'NONE' as const,
            collaboratorValue: 0,
            organizersCount: 1,
            location: {
              publicArea: 'Mollet del Vallès · Espai Shaleta',
              exactName: 'Espai Shaleta (Sala Principal)',
              address: 'Carrer de l’Harmonia 18, Mollet del Vallès, 08100 Barcelona',
              googleMapsUrl: 'https://maps.google.com/?q=Mollet+del+Valles+Barcelona',
              accessNotes: 'Sala calefactada con suelo de roble y material incluido.',
            },
            locationVisibility: 'PUBLIC' as const,
            canvaAsset: null,
            assignedCoachIds: ['coach-ina'],
            coachNames: ['Laura Griera'],
            cancellationPolicy: 'NO_CANCELLATION' as const,
            rooms: [],
            scheduleItems: [],
            expenses: [
              { id: 'ex-sp5-1', label: 'Alquiler sala domingo (1 h)', category: 'ROOM_RENT' as const, costMode: 'FIXED' as const, includesOrganizers: false, estimatedAmountCents: 2400, paidAmountCents: 0, paymentStatus: 'PENDING' as const },
            ],
            participants: [
              makeSundayParticipant('evt-sun-poll-5', 'p-sp5-1', 'stu-sofia', 'INTERESTED', 1, 'Votó en encuesta mensual'),
            ],
            participantBilling: {},
            createdAt: plusDays(-6),
          },
        ]
      : []),
    {
      id: 'evt-arte-asana',
      kind: 'ARTE_Y_ASANA',
      isPublic: true,
      title: 'Taller Arte y Asana · Barro & Acuarela',
      summary: 'Práctica sensorial de yoga seguida de cerámica en crudo, acuarela botánica y té.',
      description:
        'Una mañana creativa uniendo movimiento consciente y expresión manual. Empezamos con 60 minutos de yoga para abrir la escucha sensorial y continuamos modelando arcilla de terracota y pintando botánica mediterránea en papel de algodón. Materiales y desayuno saludable incluidos.',
      coverImageUrl: '/images/arte-y-asana.jpg',
      startDate: nextSaturdayWorkshop,
      endDate: nextSaturdayWorkshop,
      startTime: '10:00',
      endTime: '13:30',
      nights: 0,
      accountingMonth: ym,
      status: 'OPEN',
      minParticipants: 6,
      maxParticipants: 12,
      occupiedCount: 5,
      confirmedCount: 5,
      pendingVerificationCount: 0,
      priceCents: 5500, // 55 €
      depositCents: 2000, // 20 € señal
      targetMinProfitCents: 15000,
      roomCostCents: 0,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'PERCENT',
      collaboratorValue: 50, // 50% reparto beneficio co-fundadora
      cofounderAccessEnabled: true,
      cofounderEmail: 'claudia.arte@shaleta.es',
      cofounderName: 'Clàudia Artista',
      organizersCount: 2,
      location: {
        publicArea: 'Mollet del Vallès · Estudio Luminoso',
        exactName: 'Espai Shaleta · Taller',
        address: 'Carrer de l’Harmonia 18, Mollet del Vallès, 08100 Barcelona',
        googleMapsUrl: 'https://maps.google.com/?q=Mollet+del+Valles+Barcelona',
        accessNotes: 'Ropa cómoda que no importe manchar con un toque de arcilla.',
      },
      locationVisibility: 'PUBLIC',
      canvaAsset: {
        type: 'IMAGE',
        title: 'Cartel & Planning Arte y Asana (Canva)',
        url: 'https://www.canva.com/design/example-arte-asana/view',
        previewImageUrl: '/images/arte-y-asana.jpg',
      },
      assignedCoachIds: ['coach-ina'],
      coachNames: ['Laura Griera', 'Clàudia Artista'],
      cancellationPolicy: 'NON_REFUNDABLE_DEPOSIT',
      rooms: [],
      scheduleItems: [
        { id: 'aa-1', dayIndex: 1, dayLabel: 'Sábado', startTime: '10:00', endTime: '11:00', title: 'Yoga sensorial y respiración', description: 'Abrir caderas, manos y calma mental.', category: 'YOGA' },
        { id: 'aa-2', dayIndex: 1, dayLabel: 'Sábado', startTime: '11:00', endTime: '11:30', title: 'Pica-pica saludable e infusiones', description: 'Tostadas de masa madre, higos y té.', category: 'MEAL' },
        { id: 'aa-3', dayIndex: 1, dayLabel: 'Sábado', startTime: '11:30', endTime: '13:30', title: 'Modelado en terracota & acuarela', description: 'Llévate tus piezas hechas a mano.', category: 'WORKSHOP' },
      ],
      expenses: [
        { id: 'ex-aa-1', label: 'Alquiler espacio taller', category: 'ROOM_RENT', costMode: 'FIXED', includesOrganizers: false, estimatedAmountCents: 6000, paidAmountCents: 6000, paymentStatus: 'PAID' },
        { id: 'ex-aa-2', label: 'Arcilla, pigmentos y papel algodón', category: 'MATERIALS', costMode: 'PER_PERSON', includesOrganizers: false, estimatedAmountCents: 1100, paidAmountCents: 5500, paymentStatus: 'PAID' },
        { id: 'ex-aa-3', label: 'Desayuno saludable y tés', category: 'FOOD', costMode: 'PER_PERSON', includesOrganizers: false, estimatedAmountCents: 700, paidAmountCents: 0, paymentStatus: 'PENDING' },
      ],
      participants: [
        { id: 'p-aa-1', eventId: 'evt-arte-asana', userId: 'stu-anna', fullName: 'Anna Soler', phoneE164: '+34611223344', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Lumbar L4-L5', dietaryIntolerances: ['Gluten'], dietaryNotes: 'Sin gluten en el brunch', checkedIn: false, transferCount: 0, createdAt: plusDays(-7) },
        { id: 'p-aa-2', eventId: 'evt-arte-asana', userId: 'stu-clara', fullName: 'Clara Martínez', phoneE164: '+34622334455', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: ['Lactosa'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-6) },
        { id: 'p-aa-3', eventId: 'evt-arte-asana', userId: 'stu-laia', fullName: 'Laia Puig', phoneE164: '+34644556677', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: ['Frutos secos'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-4) },
        { id: 'p-aa-4', eventId: 'evt-arte-asana', userId: 'stu-elena', fullName: 'Elena Camps', phoneE164: '+34666778899', rosterStatus: 'CONFIRMED', hasInjuryAlert: false, injurySafetyNote: '', dietaryIntolerances: [], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-3) },
        { id: 'p-aa-5', eventId: 'evt-arte-asana', userId: 'stu-sofia', fullName: 'Sofía Navarro', phoneE164: '+34677889900', rosterStatus: 'CONFIRMED', hasInjuryAlert: true, injurySafetyNote: 'Rodilla izquierda', dietaryIntolerances: ['Vegana'], dietaryNotes: '', checkedIn: false, transferCount: 0, createdAt: plusDays(-2) },
      ],
      participantBilling: {
        'p-aa-1': { participantId: 'p-aa-1', eventId: 'evt-arte-asana', userId: 'stu-anna', agreedPriceCents: 5500, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 3500, paymentStatus: 'PARTIAL', paymentMethod: 'BIZUM_P2P' },
        'p-aa-2': { participantId: 'p-aa-2', eventId: 'evt-arte-asana', userId: 'stu-clara', agreedPriceCents: 5500, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 3500, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentMethod: 'BANK_TRANSFER' },
        'p-aa-3': { participantId: 'p-aa-3', eventId: 'evt-arte-asana', userId: 'stu-laia', agreedPriceCents: 5500, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 3500, paymentStatus: 'PARTIAL', paymentMethod: 'BIZUM_P2P' },
        'p-aa-4': { participantId: 'p-aa-4', eventId: 'evt-arte-asana', userId: 'stu-elena', agreedPriceCents: 5500, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 3500, refundedCents: 0, balanceDueCents: 0, paymentStatus: 'PAID', paymentMethod: 'CASH' },
        'p-aa-5': { participantId: 'p-aa-5', eventId: 'evt-arte-asana', userId: 'stu-sofia', agreedPriceCents: 5500, roomSupplementCents: 0, depositPaidCents: 2000, balancePaidCents: 0, refundedCents: 0, balanceDueCents: 3500, paymentStatus: 'PARTIAL', paymentMethod: 'BANK_TRANSFER' },
      },
      createdAt: plusDays(-12),
    },
    {
      id: 'evt-private-showcase',
      kind: 'PRIVATE_EVENT',
      isPublic: true,
      title: 'Talleres Privados & Clases Particulares',
      summary: 'Experiencias a medida para cumpleaños, despedidas conscientes, equipos y 1:1.',
      description:
        'Diseñamos sesiones de yoga personalizadas o talleres de bienestar (aromaterapia, arte y asana, sonido) para grupos privados, empresas o acompañamiento individual 1:1. Cuéntanos tu idea, fecha y lugar.',
      coverImageUrl: '/images/private-events.jpg',
      startDate: nextSaturdayPrivate,
      endDate: nextSaturdayPrivate,
      startTime: 'A convenir',
      endTime: 'A convenir',
      nights: 0,
      accountingMonth: ym,
      status: 'OPEN',
      minParticipants: 1,
      maxParticipants: null,
      occupiedCount: 0,
      confirmedCount: 0,
      pendingVerificationCount: 0,
      priceCents: 0,
      depositCents: 0,
      targetMinProfitCents: 0,
      roomCostCents: 0,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'NONE',
      collaboratorValue: 0,
      organizersCount: 1,
      location: {
        publicArea: 'Vallès · Maresme · Barcelona',
        exactName: 'A domicilio o en Espai Shaleta',
        address: 'A convenir según el grupo',
        googleMapsUrl: 'https://maps.google.com/?q=Valles+Oriental+Barcelona',
        accessNotes: 'Adaptable a masías, jardines privados o empresas.',
      },
      locationVisibility: 'PUBLIC',
      canvaAsset: null,
      assignedCoachIds: [],
      coachNames: ['Laura Griera'],
      cancellationPolicy: 'CUSTOM',
      rooms: [],
      scheduleItems: [],
      expenses: [],
      participants: [],
      participantBilling: {},
      createdAt: plusDays(-14),
    },
  ];

  const paymentSubmissions: PaymentSubmission[] = [
    {
      id: 'SHALETA-DOM14-SOFIA-2P',
      referenceCode: 'SHALETA-DOM14-SOFIA-2P',
      userId: 'stu-sofia',
      studentName: 'Sofía Navarro',
      studentPhoneE164: '+34677889900',
      targetType: 'SUNDAY_INDOOR',
      targetId: 'evt-sun-sala',
      targetLabel: 'Domingo Restaurativo en Sala',
      participantId: 'p-ss-6',
      accountingMonth: ym,
      amountCents: 2000,
      track: 'MANUAL_ASSISTED',
      method: 'BIZUM_P2P',
      status: 'PENDING_VERIFICATION',
      whatsappReceiptSent: true,
      createdAt: plusDays(-1),
    },
    {
      id: 'SHALETA-RET-MIREIA-7K',
      referenceCode: 'SHALETA-RET-MIREIA-7K',
      userId: 'stu-mireia',
      studentName: 'Mireia Costa',
      studentPhoneE164: '+34688990011',
      targetType: 'RETREAT_DEPOSIT',
      targetId: 'evt-retreat-montseny',
      targetLabel: 'Señal · Retiro Montseny',
      participantId: 'p-ret-5',
      accountingMonth: nextYm,
      amountCents: 12000,
      track: 'MANUAL_ASSISTED',
      method: 'BIZUM_P2P',
      status: 'PENDING_VERIFICATION',
      whatsappReceiptSent: true,
      createdAt: plusDays(-1),
    },
  ];

  const prevMonthKey = (offset: number) => {
    const d = new Date(currentYear, currentMonthIdx - offset, 1);
    return { ym: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, year: d.getFullYear() };
  };

  const activeMonthSummary = getActiveSessionsInMonth(sessions, settings.closures, ym);
  const dynamicRoomCostCents = activeMonthSummary.count * settings.hourlyRoomCostCents;

  const financeEntries: FinanceEntry[] = [
    // Current month Shaleta
    { id: 'fin-1', type: 'INCOME', module: 'SHALETA', category: 'CUOTAS_MENSUALES', accountingMonth: ym, accountingYear: currentYear, amountCents: 39000, paymentStatus: 'PAID', paymentMethod: 'BIZUM_P2P', description: 'Cuotas Shaleta confirmadas (1d + 2d)', createdAt: now.toISOString() },
    { id: 'fin-2', type: 'INCOME', module: 'SHALETA', category: 'CLASE_SUELTA', accountingMonth: ym, accountingYear: currentYear, amountCents: 6000, paymentStatus: 'PAID', paymentMethod: 'CASH', description: '6 clases sueltas (10 €/u)', createdAt: now.toISOString() },
    { id: 'fin-3', type: 'INCOME', module: 'SUNDAY_INDOOR', category: 'DOMINGOS', accountingMonth: ym, accountingYear: currentYear, amountCents: 10000, paymentStatus: 'PAID', paymentMethod: 'BIZUM_P2P', description: 'Domingo Restaurativo en Sala (5 pagadas)', createdAt: now.toISOString() },
    { id: 'fin-4', type: 'INCOME', module: 'SUNDAY_GALLECS', category: 'DOMINGOS', accountingMonth: ym, accountingYear: currentYear, amountCents: 12000, paymentStatus: 'PAID', paymentMethod: 'BIZUM_P2P', description: 'Domingo en Gallecs (8 plazas)', createdAt: now.toISOString() },
    { id: 'fin-5', type: 'INCOME', module: 'ARTE_Y_ASANA', category: 'TALLERES', accountingMonth: ym, accountingYear: currentYear, amountCents: 17000, paymentStatus: 'PAID', paymentMethod: 'BANK_TRANSFER', description: 'Señales y pagos Taller Arte y Asana', createdAt: now.toISOString() },
    { id: 'fin-6', type: 'INCOME', module: 'PRIVATE', category: 'PRIVADOS', accountingMonth: ym, accountingYear: currentYear, amountCents: 18000, paymentStatus: 'PAID', paymentMethod: 'BANK_TRANSFER', description: 'Clase privada grupo 4 amigas', createdAt: now.toISOString() },
    { id: 'fin-7', type: 'EXPENSE', module: 'OVERHEAD', category: 'ALQUILER_SALA', accountingMonth: ym, accountingYear: currentYear, amountCents: dynamicRoomCostCents, paymentStatus: 'PAID', isRecurring: true, sourceId: `auto-room-${ym}`, description: `Alquiler sala Shaleta (${activeMonthSummary.count} sesiones × 24 €/h)`, createdAt: now.toISOString() },
    { id: 'fin-8', type: 'EXPENSE', module: 'OVERHEAD', category: 'AUTONOMO', accountingMonth: ym, accountingYear: currentYear, amountCents: 19500, paymentStatus: 'PAID', isRecurring: true, description: 'Cuota autónomo y gestoría', createdAt: now.toISOString() },
    { id: 'fin-9', type: 'EXPENSE', module: 'SUNDAY_INDOOR', category: 'COSTES_SALA', accountingMonth: ym, accountingYear: currentYear, amountCents: 3600, paymentStatus: 'PAID', description: 'Sala domingo (24 €) + infusión bio', createdAt: now.toISOString() },
    { id: 'fin-10', type: 'EXPENSE', module: 'ARTE_Y_ASANA', category: 'MATERIALES', accountingMonth: ym, accountingYear: currentYear, amountCents: 11500, paymentStatus: 'PAID', description: 'Espacio y materiales Arte y Asana', createdAt: now.toISOString() },
    // Prior months for rich Annual P&L chart
    ...([1, 2, 3, 4, 5].flatMap((offset) => {
      const { ym: mKey, year: mYear } = prevMonthKey(offset);
      const rev = 86000 + (offset % 3) * 28000;
      const exp = 48000 + (offset % 2) * 9000;
      const shaletaMethod = offset % 3 === 0 ? ('CASH' as const) : offset % 2 === 0 ? ('BANK_TRANSFER' as const) : ('BIZUM_P2P' as const);
      const eventMethod = offset % 2 === 0 ? ('BIZUM_P2P' as const) : ('BANK_TRANSFER' as const);
      return [
        { id: `fin-h-in-${offset}`, type: 'INCOME' as const, module: 'SHALETA' as const, category: 'HISTORICO', accountingMonth: mKey, accountingYear: mYear, amountCents: Math.round(rev * 0.55), paymentStatus: 'PAID' as const, paymentMethod: shaletaMethod, description: `Cuotas Shaleta ${mKey}`, createdAt: `${mKey}-15T10:00:00Z` },
        { id: `fin-h-ev-${offset}`, type: 'INCOME' as const, module: (offset === 2 ? 'RETREAT' : 'SUNDAY_GALLECS') as FinanceEntry['module'], category: 'EVENTOS', accountingMonth: mKey, accountingYear: mYear, amountCents: Math.round(rev * 0.45), paymentStatus: 'PAID' as const, paymentMethod: eventMethod, description: offset === 2 ? `Retiro otoño ${mKey}` : `Domingos y talleres ${mKey}`, createdAt: `${mKey}-20T10:00:00Z` },
        { id: `fin-h-ex-${offset}`, type: 'EXPENSE' as const, module: 'OVERHEAD' as const, category: 'GASTOS_MES', accountingMonth: mKey, accountingYear: mYear, amountCents: exp, paymentStatus: 'PAID' as const, isRecurring: true, description: `Gastos fijos y eventos ${mKey}`, createdAt: `${mKey}-25T10:00:00Z` },
      ];
    })),
  ];

  const inquiries: ServiceInquiry[] = [
    {
      id: 'inq-1',
      serviceType: 'PRIVATE_WORKSHOP',
      requesterName: 'Gemma Prat',
      email: 'gemma.prat@ejemplo.es',
      phoneE164: '+34615998877',
      preferredDates: plusDays(35),
      estimatedPax: 10,
      locationPreference: 'Masía privada en Lliçà d’Amunt',
      message: 'Buscamos un taller de Arte y Asana para el cumpleaños de nuestra hermana.',
      status: 'NEW',
      createdAt: plusDays(-2),
    },
    {
      id: 'inq-2',
      serviceType: 'PRIVATE_CLASS',
      requesterName: 'David Torres',
      email: 'david.t@ejemplo.es',
      phoneE164: '+34620445511',
      preferredDates: 'Miércoles 18:30 h',
      estimatedPax: 1,
      locationPreference: 'Espai Shaleta o domicilio',
      message: 'Clases particulares para mejorar movilidad lumbar y respiración.',
      status: 'CONTACTED',
      quotedAmountCents: 4500,
      createdAt: plusDays(-5),
    },
  ];

  const gallery: GalleryItem[] = [
    { id: 'gal-1', title: { es: 'El Santuario', ca: 'El Santuari' }, caption: { es: 'Luz de mañana, lino y corcho natural.', ca: 'Llum de matí, lli i suro natural.' }, category: 'SHALETA', imageUrl: '/images/hero-shaleta.jpg', published: true, sortOrder: 1 },
    { id: 'gal-2', title: { es: 'Martes y Jueves · 20h', ca: 'Dimarts i Dijous · 20h' }, caption: { es: 'Práctica íntima a la luz cálida de las velas.', ca: 'Pràctica íntima a la llum càlida de les espelmes.' }, category: 'SHALETA', imageUrl: '/images/shaleta-evening.jpg', published: true, sortOrder: 2 },
    { id: 'gal-3', title: { es: 'Domingo en Sala', ca: 'Diumenge a Sala' }, caption: { es: 'Círculo restaurativo con té de hierbas.', ca: 'Cercle restauratiu amb te d’herbes.' }, category: 'SUNDAY_INDOOR', imageUrl: '/images/sunday-sala.jpg', published: true, sortOrder: 3 },
    { id: 'gal-4', title: { es: 'Mañana en Gallecs', ca: 'Matí a Gallecs' }, caption: { es: 'Esterillas sobre hierba y calma mediterránea.', ca: 'Estoretes sobre herba i calma mediterrània.' }, category: 'SUNDAY_GALLECS', imageUrl: '/images/gallecs-outdoor.jpg', published: true, sortOrder: 4 },
    { id: 'gal-5', title: { es: 'Masía Can Oliva', ca: 'Masia Can Oliva' }, caption: { es: 'Refugio entre cipreses y olivos del Montseny.', ca: 'Refugi entre xiprers i oliveres del Montseny.' }, category: 'RETREAT', imageUrl: '/images/retreat-masia.jpg', published: true, sortOrder: 5 },
    { id: 'gal-6', title: { es: 'Mesa de Retiro', ca: 'Taula de Retir' }, caption: { es: 'Cocina honesta de temporada en mesa compartida.', ca: 'Cuina honesta de temporada en taula compartida.' }, category: 'RETREAT', imageUrl: '/images/retreat-table.jpg', published: true, sortOrder: 6 },
    { id: 'gal-7', title: { es: 'Arte y Asana', ca: 'Art i Asana' }, caption: { es: 'Barro de terracota, acuarela y movimiento lento.', ca: 'Fang de terracota, aquarel·la i moviment lent.' }, category: 'ARTE_Y_ASANA', imageUrl: '/images/arte-y-asana.jpg', published: true, sortOrder: 7 },
    { id: 'gal-8', title: { es: 'Eventos Privados', ca: 'Esdeveniments Privats' }, caption: { es: 'Encuentros a medida en patios de piedra al atardecer.', ca: 'Trobades a mida en patis de pedra al capvespre.' }, category: 'PRIVATE', imageUrl: '/images/private-events.jpg', published: true, sortOrder: 8 },
  ];

  const notifications: AppNotification[] = [
    {
      id: 'not-1',
      recipientScope: 'ALL_STUDENTS',
      title: 'Recordatorio última semana del mes',
      body: 'Si continúas el mes que viene, recuerda abonar tu cuota antes del día 1 para asegurar tu esterilla en Shaleta.',
      kind: 'PAYMENT_REMINDER',
      senderRole: 'ADMIN',
      senderName: 'Laura Griera',
      read: false,
      createdAt: now.toISOString(),
    },
    {
      id: 'not-2',
      recipientScope: 'ADMIN',
      title: 'Domingo Sala con 5/7 confirmadas (+1 por verificar)',
      body: 'Falta 1 plaza confirmada para alcanzar el mínimo de 7 personas en menos de 36 horas.',
      kind: 'QUORUM_ALERT',
      senderRole: 'ADMIN',
      senderName: 'Shaleta',
      read: false,
      createdAt: now.toISOString(),
    },
    {
      id: 'not-3',
      recipientScope: 'STUDENT',
      recipientId: 'stu-anna',
      title: 'Recordatorio resto · Taller Arte y Asana',
      body: 'Quedan menos de 7 días para el taller. Tu resto pendiente es de 35 €.',
      kind: 'BALANCE_REMINDER',
      senderRole: 'ADMIN',
      senderName: 'Laura Griera',
      read: false,
      createdAt: now.toISOString(),
    },
  ];

  return {
    settings,
    students,
    sessions,
    houses,
    events,
    paymentSubmissions,
    financeEntries,
    inquiries,
    gallery,
    notifications,
    vouchers: [],
  };
}
