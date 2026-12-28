import React, { useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarPlus,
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
  const { state, submitPrivateInquiry, toast } = useAppState();

  const [inqType, setInqType] = useState<'PRIVATE_WORKSHOP' | 'PRIVATE_CLASS'>('PRIVATE_WORKSHOP');
  const [reqName, setReqName] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqDate, setReqDate] = useState('');
  const [reqPax, setReqPax] = useState('8');
  const [reqLoc, setReqLoc] = useState('');
  const [reqMsg, setReqMsg] = useState('');
  const [showCanva, setShowCanva] = useState(false);

  if (!event) return null;

  const isSunday = event.kind === 'SUNDAY_INDOOR' || event.kind === 'SUNDAY_GALLECS';
  const isPrivate = event.kind === 'PRIVATE_EVENT';
  const showExactLocation = event.locationVisibility === 'PUBLIC' || isEnrolled;

  const handleShare = async () => {
    const res = await shareEventNative({
      title: `${event.title} · Shaleta`,
      text: `${event.summary} (${formatHumanDateRange(event.startDate, event.endDate, lang)} · ${event.startTime})`,
    });
    if (res === 'copied') toast('Enlace copiado para compartir.', 'success');
  };

  const handleAddIcs = () => {
    downloadIcsEvent({
      id: event.id,
      title: `${event.title} · Shaleta`,
      description: event.summary,
      location: showExactLocation ? event.location.exactName : event.location.publicArea,
      dateKey: event.startDate,
      endDateKey: event.endDate,
      startTime: event.startTime,
      endTime: event.endTime,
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
        onClose();
      }}
      title={event.title}
      subtitle={t.services[event.kind]}
      maxHeightClass="max-h-[90%]"
    >
      <div className="space-y-4">
        <div className="relative rounded-2xl overflow-hidden aspect-[16/10] border border-sand">
          <img
            src={event.coverImageUrl}
            alt={event.title}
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
              {formatEur(event.priceCents)}
            </span>
          )}
        </div>

        <p className="text-[13px] text-ink-earth leading-relaxed">{event.description}</p>

        {/* Key Facts Grid */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="p-3 rounded-2xl bg-linen-ivory border border-sand/70">
            <div className="flex items-center gap-1.5 text-[11px] text-ink-stone">
              <Calendar className="w-3.5 h-3.5" />
              <span>Fecha</span>
            </div>
            <p className="text-[12px] font-semibold text-ink-obsidian mt-1 tabular-nums">
              {formatHumanDateRange(event.startDate, event.endDate, lang)}
            </p>
            <p className="text-[11px] text-ink-earth mt-0.5">{event.startTime}–{event.endTime}</p>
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
                  {event.confirmedCount}
                  {event.maxParticipants ? ` / ${event.maxParticipants}` : ''} {t.common.spots}
                </p>
                <p className="text-[11px] text-ink-earth mt-0.5 tabular-nums">
                  {t.common.minQuorum} {event.minParticipants} px
                  {event.pendingVerificationCount > 0 ? ` (+${event.pendingVerificationCount} verif.)` : ''}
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
                {showExactLocation ? event.location.exactName : event.location.publicArea}
              </p>
              <p className="text-[12px] text-ink-earth">
                {showExactLocation ? event.location.address : 'Ubicación exacta disponible al confirmar tu plaza.'}
              </p>
            </div>
          </div>
          {showExactLocation && (
            <a
              href={event.location.googleMapsUrl}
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
        {event.canvaAsset && (
          <div className="p-3.5 rounded-2xl bg-travertine/70 border border-sand space-y-2.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-terracotta" />
                <span className="text-[13px] font-semibold text-ink-obsidian">
                  {event.canvaAsset.title}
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
                {event.canvaAsset.previewImageUrl && (
                  <img
                    src={event.canvaAsset.previewImageUrl}
                    alt={event.canvaAsset.title}
                    className="w-full rounded-xl border border-sand object-cover aspect-[16/10]"
                  />
                )}
                <a
                  href={event.canvaAsset.url}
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
              Sesión sujeta a mínimo {event.minParticipants} personas. No admite cancelación; puedes avisar ausencia o solicitar ceder tu plaza a una amiga vía Laura.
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
        ) : (
          <button
            type="button"
            disabled={
              isEnrolled ||
              (event.maxParticipants !== null && event.occupiedCount >= event.maxParticipants)
            }
            onClick={() => {
              const targetTypeMap = {
                RETREAT: 'RETREAT_DEPOSIT' as const,
                SUNDAY_INDOOR: 'SUNDAY_INDOOR' as const,
                SUNDAY_GALLECS: 'SUNDAY_GALLECS' as const,
                ARTE_Y_ASANA: 'ARTE_Y_ASANA_DEPOSIT' as const,
                PRIVATE_EVENT: 'SUNDAY_INDOOR' as const,
              };
              const payNow = event.depositCents > 0 ? event.depositCents : event.priceCents;
              onClose();
              onCheckout({
                title: event.title,
                targetType: targetTypeMap[event.kind],
                targetId: event.id,
                amountCents: payNow,
                totalAgreedCents: event.priceCents,
                requireNoCancelConsent: isSunday,
              });
            }}
            className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[14px] font-semibold shadow-warm disabled:opacity-45 active:scale-[0.98]"
          >
            {isEnrolled
              ? 'Ya estás inscrita'
              : event.maxParticipants !== null && event.occupiedCount >= event.maxParticipants
                ? 'Plazas completas'
                : event.depositCents > 0 && event.depositCents < event.priceCents
                  ? `Reservar con paga y señal (${formatEur(event.depositCents)})`
                  : `Reservar plaza (${formatEur(event.priceCents)})`}
          </button>
        )}
      </div>
    </BottomSheet>
  );
};
