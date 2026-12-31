import React, { useEffect, useMemo, useState } from 'react';
import {
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageCircle,
  Smartphone,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { formatEur } from '../../domain/financeMath';
import { buildWhatsAppUrl, generatePaymentReference } from '../../domain/quotaRules';
import type { PaymentMethod, PaymentSubmission } from '../../types/domain';
import { BottomSheet } from './BottomSheet';

export interface CheckoutPayload {
  title: string;
  subtitle?: string;
  targetType: PaymentSubmission['targetType'];
  targetId: string;
  amountCents: number;
  totalAgreedCents?: number;
  isBalancePayment?: boolean;
  requireNoCancelConsent?: boolean;
  dietaryIntolerances?: string[];
  dietaryNotes?: string;
  roomId?: string;
  defaultStudentName?: string;
  defaultStudentPhone?: string;
  defaultStudentEmail?: string;
  defaultMethod?: PaymentMethod;
}

interface HybridCheckoutSheetProps {
  payload: CheckoutPayload | null;
  onClose: () => void;
  onSuccess?: (submission: PaymentSubmission) => void;
}

const METHOD_OPTIONS: {
  id: PaymentMethod;
  icon: React.FC<{ className?: string; strokeWidth?: number }>;
}[] = [
  { id: 'BIZUM_P2P', icon: Smartphone },
  { id: 'CASH', icon: Banknote },
  { id: 'BANK_TRANSFER', icon: Building2 },
];

function isShaletaTarget(targetType: PaymentSubmission['targetType']): boolean {
  return (
    targetType === 'SHALETA_MONTHLY' ||
    targetType === 'SHALETA_DROP_IN' ||
    targetType === 'SHALETA_FIFTH_WEEK'
  );
}

export const HybridCheckoutSheet: React.FC<HybridCheckoutSheetProps> = ({
  payload,
  onClose,
  onSuccess,
}) => {
  const { t, lang } = useI18n();
  const { state, role, activeStudent, submitHybridPayment, toast } = useAppState();

  const [method, setMethod] = useState<PaymentMethod>('BIZUM_P2P');
  const [noCancelChecked, setNoCancelChecked] = useState(false);
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [payerEmail, setPayerEmail] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [result, setResult] = useState<PaymentSubmission | null>(null);

  useEffect(() => {
    if (!payload) return;
    const defaultName =
      payload.defaultStudentName ?? (role === 'VISITOR' ? '' : activeStudent.fullName);
    const defaultPhone =
      payload.defaultStudentPhone ?? (role === 'VISITOR' ? '' : activeStudent.phoneE164);
    const defaultEmail =
      payload.defaultStudentEmail ?? (role === 'VISITOR' ? '' : activeStudent.email || '');
    const shaletaOnly = isShaletaTarget(payload.targetType);
    setPayerName(defaultName);
    setPayerPhone(defaultPhone);
    setPayerEmail(defaultEmail);
    setMethod(shaletaOnly ? 'CASH' : payload.defaultMethod ?? 'BIZUM_P2P');
    setNoCancelChecked(false);
    setCopiedKey(null);
    setResult(null);
  }, [payload, activeStudent.fullName, activeStudent.phoneE164, activeStudent.email, role]);

  const referenceCode = useMemo(() => {
    if (!payload) return '';
    return generatePaymentReference(
      payload.targetType.slice(0, 5),
      payerName.trim() || (role === 'VISITOR' ? 'VISITANTE' : activeStudent.fullName)
    );
  }, [payload?.targetId, payload?.targetType, payerName, activeStudent.fullName, role]);

  const handleClose = () => {
    setResult(null);
    setNoCancelChecked(false);
    setMethod('BIZUM_P2P');
    setCopiedKey(null);
    onClose();
  };

  if (!payload) return null;

  const shaletaOnly = isShaletaTarget(payload.targetType);
  const visibleMethods = shaletaOnly
    ? METHOD_OPTIONS.filter((m) => m.id === 'CASH')
    : METHOD_OPTIONS;
  const missingPayerInfo = !payerName.trim() || !payerPhone.trim();
  const gateBlocked = Boolean(payload.requireNoCancelConsent && !noCancelChecked) || missingPayerInfo;
  const showEmailField = role === 'VISITOR' || !activeStudent.email;

  const methodLabel = (m: PaymentMethod): string => {
    if (m === 'BIZUM_P2P') return t.checkout.bizumP2P;
    if (m === 'CASH') return t.checkout.cash;
    return t.checkout.bankTransfer;
  };

  const copyField = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand('copy');
      } catch {
        // ignore fallback error
      }
      document.body.removeChild(ta);
    }
    setCopiedKey(key);
    toast(t.common.copied, 'success');
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleSubmit = (openWhatsApp: boolean) => {
    if (gateBlocked) return;
    const sub = submitHybridPayment({
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetLabel: payload.title,
      amountCents: payload.amountCents,
      track: 'MANUAL_ASSISTED',
      method,
      referenceCode,
      whatsappSent: openWhatsApp,
      studentName: payerName.trim(),
      studentPhone: payerPhone.trim(),
      dietaryIntolerances: payload.dietaryIntolerances,
      dietaryNotes: payload.dietaryNotes,
      roomId: payload.roomId,
      agreedPriceCents: payload.totalAgreedCents ?? payload.amountCents,
      isBalancePayment: payload.isBalancePayment,
    });
    setResult(sub);
    onSuccess?.(sub);

    if (openWhatsApp) {
      const emailPart = payerEmail.trim() ? ` (${payerEmail.trim()})` : '';
      const methodText =
        method === 'BIZUM_P2P'
          ? 'Bizum'
          : method === 'CASH'
            ? lang === 'ca'
              ? 'pagament en efectiu'
              : 'pago en efectivo'
            : lang === 'ca'
              ? 'transferència'
              : 'transferencia';
      const msg =
        lang === 'ca'
          ? `Hola Laura! He registrat un ${methodText} de ${formatEur(payload.amountCents)} per a "${payload.title}" a nom de ${payerName.trim()}${emailPart}. Concepte: ${sub.referenceCode}. Gràcies!`
          : `¡Hola Laura! He registrado un ${methodText} de ${formatEur(payload.amountCents)} para "${payload.title}" a nombre de ${payerName.trim()}${emailPart}. Concepto: ${sub.referenceCode}. ¡Gracias!`;
      window.open(buildWhatsAppUrl(state.settings.whatsappContactE164, msg), '_blank', 'noopener,noreferrer');
    }
  };

  const remainingCents =
    !payload.isBalancePayment && payload.totalAgreedCents && payload.totalAgreedCents > payload.amountCents
      ? payload.totalAgreedCents - payload.amountCents
      : 0;

  return (
    <BottomSheet
      open={Boolean(payload)}
      onClose={handleClose}
      title={t.checkout.title}
      subtitle={payload.title}
      maxHeightClass="max-h-[90%]"
    >
      {result ? (
        <div className="py-4 text-center space-y-4">
          <div className="w-16 h-16 mx-auto rounded-full flex items-center justify-center bg-ochre-soft text-ochre-deep">
            <CheckCircle2 className="w-8 h-8" strokeWidth={1.6} />
          </div>
          <div>
            <h4 className="font-serif text-[26px] text-ink-obsidian">
              {t.checkout.successPendingTitle}
            </h4>
            <p className="text-[13px] text-ink-earth mt-1.5 leading-relaxed">
              {shaletaOnly
                ? lang === 'ca'
                  ? 'Hem avisat la Laura del teu pagament en efectiu. Quan el confirmi al seu panell, veuràs la quota al dia.'
                  : 'Hemos avisado a Laura de tu pago en efectivo. En cuanto lo confirme en su panel, verás tu cuota al día.'
                : t.checkout.successPendingBody}
            </p>
          </div>
          <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5 text-left text-[12px] space-y-1.5">
            <div className="flex justify-between">
              <span className="text-ink-stone">{t.checkout.conceptLabel}</span>
              <span className="font-semibold tabular-nums text-ink-obsidian">{result.referenceCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-stone">{lang === 'ca' ? 'Mètode' : 'Método'}</span>
              <span className="font-semibold text-ink-obsidian">{methodLabel(result.method)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-stone">{t.checkout.amountExact}</span>
              <span className="font-semibold tabular-nums text-ink-obsidian">{formatEur(result.amountCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-stone">{lang === 'ca' ? 'Estat' : 'Estado'}</span>
              <span className="font-semibold text-ochre-deep">
                {lang === 'ca' ? 'Pendent de verificar' : 'Pendiente de verificar'}
              </span>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-full py-3.5 rounded-full bg-ink-obsidian text-linen-ivory text-[14px] font-medium active:scale-[0.98]"
          >
            {t.common.close}
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {/* Amount summary card */}
          <div className="bg-linen-ivory rounded-2xl border border-sand p-4 flex items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-wider text-ink-stone font-medium">
                {payload.isBalancePayment
                  ? lang === 'ca'
                    ? 'Resta pendent avui'
                    : 'Resto pendiente hoy'
                  : remainingCents > 0
                    ? t.checkout.depositNow
                    : t.checkout.amountExact}
              </p>
              <p className="font-serif text-[32px] leading-none text-ink-obsidian tabular-nums mt-1">
                {formatEur(payload.amountCents)}
              </p>
              {remainingCents > 0 && (
                <p className="text-[11px] text-ink-earth mt-1.5 tabular-nums">
                  {t.checkout.remainingLater}: <strong>{formatEur(remainingCents)}</strong>
                </p>
              )}
            </div>
            <span className="px-2.5 py-1 rounded-full bg-travertine border border-sand text-[11px] font-medium text-ink-earth">
              EUR
            </span>
          </div>

          {/* Attendee contact fields */}
          <div className="space-y-2.5">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="block">
                <span className="text-[11px] text-ink-stone font-medium">
                  {lang === 'ca' ? 'Nom' : 'Nombre'}
                </span>
                <input
                  type="text"
                  value={payerName}
                  onChange={(e) => setPayerName(e.target.value)}
                  placeholder={lang === 'ca' ? 'Nom i cognoms' : 'Nombre y apellidos'}
                  className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                />
              </label>
              <label className="block">
                <span className="text-[11px] text-ink-stone font-medium">WhatsApp</span>
                <input
                  type="tel"
                  value={payerPhone}
                  onChange={(e) => setPayerPhone(e.target.value)}
                  placeholder="+34 600 123 456"
                  className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                />
              </label>
            </div>
            {showEmailField && (
              <label className="block">
                <span className="text-[11px] text-ink-stone font-medium">{t.checkout.emailLabel}</span>
                <input
                  type="email"
                  value={payerEmail}
                  onChange={(e) => setPayerEmail(e.target.value)}
                  placeholder="tu@correo.es"
                  className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
                />
              </label>
            )}
          </div>

          {/* Mandatory Sunday No-Cancellation Gate */}
          {payload.requireNoCancelConsent && (
            <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-clay-soft/75 border border-clay/25 cursor-pointer">
              <input
                type="checkbox"
                checked={noCancelChecked}
                onChange={(e) => setNoCancelChecked(e.target.checked)}
                className="mt-0.5 w-4 h-4 accent-[#A94D42] rounded shrink-0"
              />
              <span className="text-[12px] text-ink-obsidian leading-snug">
                {t.checkout.noCancelLabel}
              </span>
            </label>
          )}

          {/* 3 Direct Payment Method Pills */}
          <div className="space-y-2">
            <p className="text-[11px] uppercase tracking-wider text-ink-stone font-medium">
              {lang === 'ca' ? 'Mètode de pagament' : 'Método de pago'}
            </p>
            <div
              className={`grid gap-2 ${
                visibleMethods.length === 1
                  ? 'grid-cols-1'
                  : visibleMethods.length === 2
                    ? 'grid-cols-2'
                    : 'grid-cols-3'
              }`}
            >
              {visibleMethods.map(({ id, icon: Icon }) => {
                const active = method === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setMethod(id)}
                    className={`py-2.5 px-2 rounded-2xl border flex flex-col items-center justify-center gap-1 text-[12px] font-semibold transition-all active:scale-[0.98] ${
                      active
                        ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark shadow-card'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.6} />
                    <span>{methodLabel(id)}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Method Instructions */}
          <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5 space-y-3">
            {method === 'BIZUM_P2P' && (
              <CopyRow
                label={t.checkout.bizumPhone}
                value={state.settings.bizumPhone}
                copied={copiedKey === 'bizum'}
                onCopy={() => copyField('bizum', state.settings.bizumPhone)}
              />
            )}

            {method === 'CASH' && (
              <div className="flex items-start gap-2.5 rounded-xl bg-ochre-soft/65 border border-ochre/25 px-3 py-2.5">
                <Banknote className="w-4 h-4 text-ochre-deep shrink-0 mt-0.5" strokeWidth={1.6} />
                <p className="text-[12px] text-ink-obsidian leading-snug">
                  {shaletaOnly
                    ? lang === 'ca'
                      ? 'Posa’t en contacte amb la Laura per fer el pagament en efectiu i prem a sota per avisar que ja has pagat. Li arribarà al seu panell per confirmar-ho.'
                      : 'Ponte en contacto con Laura para hacer el pago en efectivo y pulsa abajo para avisar que ya has pagado. Le llegará a su panel para confirmarlo.'
                    : t.checkout.cashHint}
                </p>
              </div>
            )}

            {method === 'BANK_TRANSFER' && (
              <>
                <CopyRow
                  label={t.checkout.ibanLabel}
                  value={state.settings.bankIban}
                  copied={copiedKey === 'iban'}
                  onCopy={() => copyField('iban', state.settings.bankIban)}
                />
                <div className="text-[12px] flex justify-between gap-2">
                  <span className="text-ink-stone">{t.checkout.holderLabel}</span>
                  <span className="font-medium text-ink-obsidian text-right">{state.settings.bankHolder}</span>
                </div>
              </>
            )}

            <CopyRow
              label={t.checkout.conceptLabel}
              value={referenceCode}
              copied={copiedKey === 'ref'}
              onCopy={() => copyField('ref', referenceCode)}
              highlight
            />
          </div>

          <p className="text-[11px] text-ink-stone leading-relaxed px-1">{t.checkout.manualHint}</p>

          <div className="space-y-2">
            <button
              type="button"
              disabled={gateBlocked}
              onClick={() => handleSubmit(true)}
              className="w-full py-3.5 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 shadow-warm disabled:opacity-45 active:scale-[0.98]"
            >
              <MessageCircle className="w-4 h-4" strokeWidth={1.7} />
              <span>
                {shaletaOnly
                  ? lang === 'ca'
                    ? 'Ja he pagat · Avisar per WhatsApp'
                    : 'Ya he pagado · Avisar por WhatsApp'
                  : t.checkout.sendWhatsAppReceipt}
              </span>
              <ExternalLink className="w-3.5 h-3.5 opacity-80" />
            </button>
            <button
              type="button"
              disabled={gateBlocked}
              onClick={() => handleSubmit(false)}
              className="w-full py-2.5 rounded-full border border-sand bg-linen-ivory text-ink-earth text-[12px] font-medium disabled:opacity-45 active:scale-[0.98]"
            >
              {shaletaOnly
                ? lang === 'ca'
                  ? 'Ja he pagat (enviar a Laura)'
                  : 'Ya he pagado (enviar a Laura)'
                : t.checkout.markSentNoWa}
            </button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

const CopyRow: React.FC<{
  label: string;
  value: string;
  copied: boolean;
  onCopy: () => void;
  highlight?: boolean;
}> = ({ label, value, copied, onCopy, highlight }) => (
  <div className="flex items-center justify-between gap-2">
    <div className="min-w-0">
      <p className="text-[10px] uppercase tracking-wider text-ink-stone font-medium">{label}</p>
      <p
        className={`text-[13px] tabular-nums truncate ${
          highlight ? 'font-bold text-terracotta-dark' : 'font-semibold text-ink-obsidian'
        }`}
      >
        {value}
      </p>
    </div>
    <button
      type="button"
      onClick={onCopy}
      className={`px-2.5 py-1.5 rounded-full border text-[11px] font-medium inline-flex items-center gap-1 shrink-0 transition-colors active:scale-95 ${
        copied
          ? 'bg-eucalyptus-soft border-eucalyptus/40 text-eucalyptus-deep'
          : 'bg-travertine border-sand text-ink-earth'
      }`}
    >
      {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
      <span>{copied ? 'OK' : 'Copiar'}</span>
    </button>
  </div>
);
