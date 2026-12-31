import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
  CheckCircle2,
  ExternalLink,
  FileText,
  MapPin,
  MessageCircle,
  Share2,
  Sparkles,
  Users,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { formatEur } from '../../domain/financeMath';
import { buildWhatsAppUrl } from '../../domain/quotaRules';
import { downloadIcsEvent, shareEventNative } from '../../domain/calendarExport';
import { formatHumanDateRange } from '../../domain/dateUtils';
import type { StudioEvent } from '../../types/domain';
import { BottomSheet } from '../shell/BottomSheet';
import type { CheckoutPayload } from '../shell/HybridCheckoutSheet';

const INTOLERANCE_OPTIONS = ['Gluten', 'Lactosa', 'Frutos secos', 'Vegetariana', 'Vegana'];

interface PublicEventSheetProps {
  event: StudioEvent | null;
  onClose: () => void;
  onCheckout: (payload: CheckoutPayload) => void;
  isEnrolled?: boolean;
}

export const PublicEventSheet: React.FC<PublicEventSheetProps> = ({
  event,
  onClose,
  onCheckout,
  isEnrolled = false,
}) => {
  const { t, lang } = useI18n();
  const { state, role, activeStudent, submitPrivateInquiry, toggleSundayInterest, toast } = useAppState();

  const [inqType, setInqType] = useState<'PRIVATE_WORKSHOP' | 'PRIVATE_CLASS'>('PRIVATE_WORKSHOP');
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqDate, setReqDate] = useState('');
  const [reqPax, setReqPax] = useState('8');
  const [reqLoc, setReqLoc] = useState('');
  const [reqMsg, setReqMsg] = useState('');
  const [showCanva, setShowCanva] = useState(false);

  // Sunday poll guest interest state (for VISITOR role)
  const [guestFormOpen, setGuestFormOpen] = useState(false);
  const [guestName, setGuestName] = useState('');
  const [guestPhone, setGuestPhone] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [guestIntolerances, setGuestIntolerances] = useState<string[]>([]);
  const [trackedGuestPhone, setTrackedGuestPhone] = useState('');

  useEffect(() => {
    setGuestFormOpen(false);
    setShowCanva(false);
  }, [event?.id]);

  if (!event) return null;

  const liveEvent = state.events.find((e) => e.id === event.id) ?? event;
  const isSunday = liveEvent.kind === 'SUNDAY_INDOOR' || liveEvent.kind === 'SUNDAY_GALLECS';
  const isPrivate = liveEvent.kind === 'PRIVATE_EVENT';

  const myParticipant = liveEvent.participants.find((p) => {
    if (p.rosterStatus === 'CANCELLED' || p.rosterStatus === 'TRANSFERRED_OUT') return false;
    if (role !== 'VISITOR') return p.userId === activeStudent.id;
    const matchPhone = trackedGuestPhone || guestPhone.trim();
    return Boolean(matchPhone && p.phoneE164 === matchPhone);
  });

  const confirmedPaidCount = liveEvent.participants.filter(
    (p) => p.rosterStatus === 'CONFIRMED' || p.rosterStatus === 'PENDING_VERIFICATION'
  ).length;
  const interestedCount = liveEvent.participants.filter(
    (p) => p.rosterStatus === 'INTERESTED'
  ).length;
  const pollQuorumTotal = confirmedPaidCount + interestedCount;
  const minQ = liveEvent.minParticipants || 7;
  const quorumReached = pollQuorumTotal >= minQ || liveEvent.status === 'QUORUM_MET';
  const quorumPct = Math.min(100, Math.round((pollQuorumTotal / minQ) * 100));
  const paidPct = Math.min(100, Math.round((confirmedPaidCount / minQ) * 100));

  const isInterested = myParticipant?.rosterStatus === 'INTERESTED';
  const isConfirmedOrPending =
    isEnrolled ||
    (Boolean(myParticipant) && myParticipant?.rosterStatus !== 'INTERESTED');
  const hasRefundPending = Boolean(myParticipant?.refundPending);
  const showExactLocation = liveEvent.locationVisibility === 'PUBLIC' || isConfirmedOrPending;
  const isFull =
    liveEvent.maxParticipants !== null && liveEvent.occupiedCount >= liveEvent.maxParticipants;

  const openEventCheckout = () => {
    const targetTypeMap = {
      RETREAT: 'RETREAT_DEPOSIT' as const,
      SUNDAY_INDOOR: 'SUNDAY_INDOOR' as const,
      SUNDAY_GALLECS: 'SUNDAY_GALLECS' as const,
      ARTE_Y_ASANA: 'ARTE_Y_ASANA_DEPOSIT' as const,
      PRIVATE_EVENT: 'SUNDAY_INDOOR' as const,
    };
    const payNow = liveEvent.depositCents > 0 ? liveEvent.depositCents : liveEvent.priceCents;
    onClose();
    onCheckout({
      title: liveEvent.title,
      targetType: targetTypeMap[liveEvent.kind],
      targetId: liveEvent.id,
      amountCents: payNow,
      totalAgreedCents: liveEvent.priceCents,
      requireNoCancelConsent: isSunday,
      defaultStudentName: role === 'VISITOR' ? guestName.trim() || undefined : activeStudent.fullName,
      defaultStudentPhone:
        role === 'VISITOR' ? (trackedGuestPhone || guestPhone.trim() || undefined) : activeStudent.phoneE164,
      defaultStudentEmail: role === 'VISITOR' ? guestEmail.trim() || undefined : activeStudent.email,
      dietaryIntolerances:
        role === 'VISITOR' && guestIntolerances.length > 0 ? guestIntolerances : undefined,
    });
  };

  const handleToggleInterest = () => {
    if (role === 'VISITOR') {
      if (isInterested) {
        toggleSundayInterest(liveEvent.id, {
          fullName: guestName.trim() || myParticipant?.fullName || 'Visitante',
          phoneE164: trackedGuestPhone || guestPhone.trim() || myParticipant?.phoneE164 || '',
          email: guestEmail.trim() || undefined,
          dietaryIntolerances: guestIntolerances,
        });
        setTrackedGuestPhone('');
        return;
      }
      if (!guestFormOpen) {
        setGuestFormOpen(true);
        return;
      }
      if (!guestName.trim() || !guestPhone.trim()) {
        toast('Introduce tu nombre y WhatsApp para apuntarte a la encuesta.', 'warning');
        return;
      }
      const cleanPhone = guestPhone.trim();
      toggleSundayInterest(liveEvent.id, {
        fullName: guestName.trim(),
        phoneE164: cleanPhone,
        email: guestEmail.trim() || undefined,
        dietaryIntolerances: guestIntolerances,
      });
      setTrackedGuestPhone(cleanPhone);
      setGuestFormOpen(false);
    } else {
      toggleSundayInterest(liveEvent.id);
    }
  };

  const handleShare = async () => {
    const res = await shareEventNative({
      title: `${liveEvent.title} · Shaleta`,
      text: `${liveEvent.summary} (${formatHumanDateRange(liveEvent.startDate, liveEvent.endDate, lang)} · ${liveEvent.startTime})`,
    });
    if (res === 'copied') toast('Enlace copiado para compartir.', 'success');
  };

  const handleAddIcs = () => {
    downloadIcsEvent({
      id: liveEvent.id,
      title: `${liveEvent.title} · Shaleta`,
      description: liveEvent.summary,
      location: showExactLocation ? liveEvent.location.exactName : liveEvent.location.publicArea,
      dateKey: liveEvent.startDate,
      endDateKey: liveEvent.endDate,
      startTime: liveEvent.startTime,
      endTime: liveEvent.endTime,
    });
    toast('Archivo de calendario (.ics) descargado.', 'success');
  };

  const handleInquirySubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reqName.trim() || !reqPhone.trim()) return;
    submitPrivateInquiry({
      serviceType: inqType,
      requesterName: reqName.trim(),
      email: reqEmail.trim() || 'contacto@shaleta.es',
      phoneE164: reqPhone.trim(),
      preferredDates: reqDate.trim() || 'Por convenir',
      estimatedPax: Number(reqPax) || 1,
      locationPreference: reqLoc.trim() || 'Espai Shaleta o domicilio',
      message: reqMsg.trim() || 'Solicitud desde la agenda de Shaleta',
    });
    setReqName('');
    setReqEmail('');
    setReqPhone('');
    setReqDate('');
    setReqLoc('');
    setReqMsg('');
    onClose();
  };

  return (
    <BottomSheet
      open={Boolean(event)}
      onClose={() => {
        setShowCanva(false);
        setGuestFormOpen(false);
        onClose();
      }}
      title={liveEvent.title}
      subtitle={t.services[liveEvent.kind]}
      maxHeightClass="max-h-[90%]"
    >
      <div className="space-y-4">
        <div className="relative rounded-2xl overflow-hidden aspect-[16/10] border border-sand">
          <img
            src={liveEvent.coverImageUrl}
            alt={liveEvent.title}
            className="w-full h-full object-cover"
          />
          {isSunday && (
            <span className="absolute top-3 left-3 px-2.5 py-1 rounded-full bg-clay text-linen-ivory text-[10px] font-semibold uppercase tracking-wide">
              {t.common.noCancellation}
            </span>
          )}
          <div className="absolute top-3 right-3 flex items-center gap-1.5">
            {!isPrivate && (
              <button
                type="button"
                onClick={handleAddIcs}
                aria-label="Añadir al calendario"
                className="w-8 h-8 rounded-full bg-linen-ivory/90 text-ink-obsidian backdrop-blur flex items-center justify-center shadow-sm active:scale-95"
              >
                <CalendarPlus className="w-3.5 h-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={handleShare}
              aria-label="Compartir evento"
              className="w-8 h-8 rounded-full bg-linen-ivory/90 text-ink-obsidian backdrop-blur flex items-center justify-center shadow-sm active:scale-95"
            >
              <Share2 className="w-3.5 h-3.5" />
            </button>
          </div>
          {!isPrivate && (
            <span className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-ink-obsidian/75 text-linen-ivory text-[11px] font-semibold tabular-nums backdrop-blur">
              {formatEur(liveEvent.priceCents)}
            </span>
          )}
        </div>

        <p className="text-[13px] text-ink-earth leading-relaxed">{liveEvent.description}</p>

        {/* Refund pending notice */}
        {hasRefundPending && (
          <div className="p-3.5 rounded-2xl bg-clay-soft/85 border border-clay/30 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-clay shrink-0 mt-0.5" />
            <p className="text-[12px] font-semibold text-clay leading-snug">
              Devolución pendiente por no alcanzar el mínimo de 7 personas.
            </p>
          </div>
        )}

        {/* Sunday Poll Quorum Progress Bar */}
        {isSunday && liveEvent.status !== 'CANCELLED' && (
          <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
            <div className="flex items-center justify-between gap-2 text-[11.5px] tabular-nums">
              <span className="font-semibold text-ink-obsidian">
                {confirmedPaidCount} plazas pagadas · {interestedCount} en encuesta / mín. {minQ}
              </span>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  quorumReached
                    ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                    : 'bg-ochre-soft text-ochre-deep'
                }`}
              >
                {quorumReached ? '¡Mínimo alcanzado!' : `${quorumPct}%`}
              </span>
            </div>
            <div className="relative h-2.5 rounded-full bg-travertine overflow-hidden">
              <div
                className="absolute inset-y-0 left-0 bg-ochre/70 rounded-full transition-all"
                style={{ width: `${quorumPct}%` }}
              />
              <div
                className="absolute inset-y-0 left-0 bg-eucalyptus rounded-full transition-all"
                style={{ width: `${paidPct}%` }}
              />
            </div>
            <p className="text-[10.5px] text-ink-stone">
              <span className="inline-block w-2 h-2 rounded-full bg-eucalyptus mr-1 align-middle" />
              Plazas pagadas / en verificación
              <span className="inline-block w-2 h-2 rounded-full bg-ochre/80 ml-3 mr-1 align-middle" />
              En encuesta (sin pagar aún)
            </p>
          </div>
        )}

        {/* Key Facts Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-linen-ivory border border-sand/70">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-stone">
              <Calendar className="w-3.5 h-3.5" />
              <span>Fecha</span>
            </div>
            <p className="text-[12px] font-semibold text-ink-obsidian mt-1 tabular-nums">
              {formatHumanDateRange(liveEvent.startDate, liveEvent.endDate, lang)}
            </p>
            <p className="text-[11px] text-ink-earth mt-0.5">{liveEvent.startTime}–{liveEvent.endTime}</p>
          </div>
          <div className="p-3 rounded-2xl bg-linen-ivory border border-sand/70">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-stone">
              <Users className="w-3.5 h-3.5" />
              <span>Aforo</span>
            </div>
            {isPrivate ? (
              <p className="text-[12px] font-semibold text-ink-obsidian mt-1">Grupos y 1:1</p>
            ) : (
              <>
                <p className="text-[12px] font-semibold text-ink-obsidian mt-1 tabular-nums">
                  {liveEvent.confirmedCount}
                  {liveEvent.maxParticipants ? ` / ${liveEvent.maxParticipants}` : ''} {t.common.spots}
                </p>
                <p className="text-[11px] text-ink-earth mt-0.5 tabular-nums">
                  {t.common.minQuorum} {minQ} px
                  {liveEvent.pendingVerificationCount > 0 ? ` (+${liveEvent.pendingVerificationCount} verif.)` : ''}
                </p>
              </>
            )}
          </div>
        </div>

        {/* Location Card */}
        <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand/70 space-y-2">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-stone font-medium flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-terracotta" />
                {t.common.location}
              </p>
              <p className="text-[13px] font-semibold text-ink-obsidian mt-0.5">
                {showExactLocation ? liveEvent.location.exactName : liveEvent.location.publicArea}
              </p>
              <p className="text-[12px] text-ink-earth">
                {showExactLocation ? liveEvent.location.address : 'Ubicación exacta disponible al confirmar tu plaza.'}
              </p>
            </div>
          </div>
          {showExactLocation && (
            <a
              href={liveEvent.location.googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-travertine border border-sand text-[11px] font-medium text-ink-obsidian"
            >
              <span>{t.common.openMaps}</span>
              <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {/* Canva Planning Preview */}
        {liveEvent.canvaAsset && (
          <div className="p-3.5 rounded-2xl bg-travertine/70 border border-sand space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-terracotta" />
                <span className="text-[13px] font-semibold text-ink-obsidian">
                  {liveEvent.canvaAsset.title}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowCanva((v) => !v)}
                className="text-[11px] font-semibold text-terracotta-dark underline"
              >
                {showCanva ? 'Ocultar' : 'Ver'}
              </button>
            </div>
            {showCanva && (
              <div className="space-y-2">
                {liveEvent.canvaAsset.previewImageUrl && (
                  <img
                    src={liveEvent.canvaAsset.previewImageUrl}
                    alt={liveEvent.canvaAsset.title}
                    className="w-full rounded-xl border border-sand object-cover aspect-[16/10]"
                  />
                )}
                <a
                  href={liveEvent.canvaAsset.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-linen-ivory border border-sand text-[11px] font-medium text-ink-obsidian"
                >
                  <span>Abrir en Canva</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            )}
          </div>
        )}

        {/* Sunday Policy Warning */}
        {isSunday && (
          <div className="p-3 rounded-2xl bg-clay-soft/75 border border-clay/20 flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-clay shrink-0 mt-0.5" />
            <p className="text-[12px] text-ink-obsidian leading-snug">
              Si no se llega al mínimo de {minQ} personas, te devolvemos el importe. Una vez confirmada la plaza, no admite cancelación; puedes avisar ausencia o solicitar ceder tu plaza a otra persona vía Laura.
            </p>
          </div>
        )}

        {/* Private Event / 1:1 Yoga Inquiry Form */}
        {isPrivate ? (
          <form onSubmit={handleInquirySubmit} className="space-y-3 pt-1">
            <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand/70">
              {(['PRIVATE_WORKSHOP', 'PRIVATE_CLASS'] as const).map((tp) => (
                <button
                  key={tp}
                  type="button"
                  onClick={() => setInqType(tp)}
                  className={`py-2 rounded-lg text-[11px] font-semibold transition-all ${
                    inqType === tp ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                  }`}
                >
                  {t.services[tp]}
                </button>
              ))}
            </div>
            <input
              required
              type="text"
              value={reqName}
              onChange={(e) => setReqName(e.target.value)}
              placeholder="Tu nombre"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                required
                type="tel"
                value={reqPhone}
                onChange={(e) => setReqPhone(e.target.value)}
                placeholder="Teléfono / WhatsApp"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
              <input
                type="number"
                min={1}
                value={reqPax}
                onChange={(e) => setReqPax(e.target.value)}
                placeholder="Personas"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="email"
                value={reqEmail}
                onChange={(e) => setReqEmail(e.target.value)}
                placeholder="Email"
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
              <input
                type="text"
                value={reqDate}
                onChange={(e) => setReqDate(e.target.value)}
                placeholder="Fecha aprox."
                className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
              />
            </div>
            <input
              type="text"
              value={reqLoc}
              onChange={(e) => setReqLoc(e.target.value)}
              placeholder="Lugar preferido (masía, sala, domicilio…)"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
            <textarea
              rows={2}
              value={reqMsg}
              onChange={(e) => setReqMsg(e.target.value)}
              placeholder="Cuéntanos qué te gustaría vivir…"
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
            />
            <button
              type="submit"
              className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[14px] font-semibold flex items-center justify-center gap-2 shadow-warm active:scale-[0.98]"
            >
              <Sparkles className="w-4 h-4" />
              <span>Enviar solicitud</span>
            </button>
            <a
              href={buildWhatsAppUrl(
                state.settings.whatsappContactE164,
                `Hola Laura, me interesa un ${inqType === 'PRIVATE_WORKSHOP' ? 'taller privado' : 'clase particular de yoga'}.`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="w-full py-2.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[12px] font-semibold flex items-center justify-center gap-2"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Consultar por WhatsApp directo</span>
            </a>
          </form>
        ) : isSunday && liveEvent.status !== 'CANCELLED' ? (
          <div className="space-y-2.5">
            {isConfirmedOrPending ? (
              <div className="p-3.5 rounded-2xl bg-eucalyptus-soft/80 border border-eucalyptus/30 flex items-center justify-center gap-2 text-[13px] font-semibold text-eucalyptus-deep">
                <CheckCircle2 className="w-4 h-4" />
                <span>
                  {myParticipant?.rosterStatus === 'PENDING_VERIFICATION'
                    ? 'Pago pendiente de verificación'
                    : myParticipant?.rosterStatus === 'ABSENCE_NO_REFUND'
                      ? 'Ausencia comunicada'
                      : 'Ya tienes inscripción en este domingo'}
                </span>
              </div>
            ) : isInterested && quorumReached ? (
              <>
                <button
                  type="button"
                  onClick={openEventCheckout}
                  className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[13.5px] font-semibold shadow-warm active:scale-[0.98]"
                >
                  ¡Ya somos {minQ}! Pagar ahora para confirmar tu plaza
                </button>
                <button
                  type="button"
                  onClick={handleToggleInterest}
                  className="w-full py-2 rounded-full text-[11.5px] font-medium text-ink-stone underline"
                >
                  Quitar mi interés de la encuesta
                </button>
              </>
            ) : isInterested ? (
              <>
                <div className="p-3 rounded-2xl bg-ochre-soft/80 border border-ochre/35 text-[12px] text-ochre-deep text-center font-medium">
                  En la encuesta · Te avisaremos cuando se llegue a {minQ} personas.
                </div>
                <button
                  type="button"
                  disabled={isFull}
                  onClick={openEventCheckout}
                  className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[13.5px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
                >
                  Reservar y pagar ya ({formatEur(liveEvent.priceCents)})
                </button>
                <p className="text-[11px] text-center text-ink-stone">
                  Si no se llega al mínimo de {minQ} personas, te devolvemos el importe.
                </p>
                <button
                  type="button"
                  onClick={handleToggleInterest}
                  className="w-full py-1.5 rounded-full text-[11.5px] font-medium text-ink-stone underline"
                >
                  Quitar mi interés de la encuesta
                </button>
              </>
            ) : !quorumReached ? (
              <>
                {role === 'VISITOR' && guestFormOpen && (
                  <div className="p-3.5 rounded-2xl bg-travertine border border-sand space-y-2.5">
                    <p className="text-[11.5px] font-semibold text-ink-obsidian">
                      Tus datos para la encuesta (sin cobrar aún)
                    </p>
                    <input
                      type="text"
                      value={guestName}
                      onChange={(e) => setGuestName(e.target.value)}
                      placeholder="Nombre completo *"
                      className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px]"
                    />
                    <input
                      type="tel"
                      value={guestPhone}
                      onChange={(e) => setGuestPhone(e.target.value)}
                      placeholder="WhatsApp (+34...) *"
                      className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px]"
                    />
                    <input
                      type="email"
                      value={guestEmail}
                      onChange={(e) => setGuestEmail(e.target.value)}
                      placeholder="Correo electrónico (opcional)"
                      className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12.5px]"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {INTOLERANCE_OPTIONS.map((opt) => {
                        const active = guestIntolerances.includes(opt);
                        return (
                          <button
                            key={opt}
                            type="button"
                            onClick={() =>
                              setGuestIntolerances((curr) =>
                                active ? curr.filter((x) => x !== opt) : [...curr, opt]
                              )
                            }
                            className={`px-2.5 py-1 rounded-full text-[10.5px] border ${
                              active
                                ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark font-semibold'
                                : 'bg-linen-ivory border-sand text-ink-earth'
                            }`}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={handleToggleInterest}
                  className="w-full py-3 rounded-full bg-ochre-soft border border-ochre/45 text-ochre-deep text-[13px] font-semibold active:scale-[0.98]"
                >
                  {role === 'VISITOR' && guestFormOpen
                    ? 'Confirmar «Me interesa» en encuesta'
                    : 'Me interesa (encuesta · pagar al llegar a 7)'}
                </button>
                <button
                  type="button"
                  disabled={isFull}
                  onClick={openEventCheckout}
                  className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[13.5px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
                >
                  {isFull ? 'Plazas completas' : `Reservar y pagar ya (${formatEur(liveEvent.priceCents)})`}
                </button>
                <p className="text-[11px] text-center text-ink-stone">
                  Si no se llega al mínimo de {minQ} personas, te devolvemos el importe.
                </p>
              </>
            ) : (
              <button
                type="button"
                disabled={isFull}
                onClick={openEventCheckout}
                className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[14px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
              >
                {isFull
                  ? 'Plazas completas'
                  : `Reservar y pagar plaza (${formatEur(liveEvent.priceCents)})`}
              </button>
            )}
          </div>
        ) : (
          <button
            type="button"
            disabled={isConfirmedOrPending || isFull || liveEvent.status === 'CANCELLED'}
            onClick={openEventCheckout}
            className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[14px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
          >
            {liveEvent.status === 'CANCELLED'
              ? 'Sesión cancelada'
              : isConfirmedOrPending
                ? 'Inscripción activa'
                : isFull
                  ? 'Plazas completas'
                  : liveEvent.depositCents > 0 && liveEvent.depositCents < liveEvent.priceCents
                    ? `Reservar con paga y señal (${formatEur(liveEvent.depositCents)})`
                    : `Reservar plaza (${formatEur(liveEvent.priceCents)})`}
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
