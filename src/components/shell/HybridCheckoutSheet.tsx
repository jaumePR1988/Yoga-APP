import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  MessageCircle,
  ShieldCheck,
  Smartphone,
} from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import { useAppState } from '../../context/AppStateContext';
import { formatEur } from '../../domain/financeMath';
import { buildWhatsAppUrl, generatePaymentReference } from '../../domain/quotaRules';
import { paymentGatewayAdapter } from '../../domain/paymentAdapter';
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
}

interface HybridCheckoutSheetProps {
  payload: CheckoutPayload | null;
  onClose: () => void;
  onSuccess?: (submission: PaymentSubmission) => void;
}

export const HybridCheckoutSheet: React.FC<HybridCheckoutSheetProps> = ({
  payload,
  onClose,
  onSuccess,
}) => {
  const { t, lang } = useI18n();
  const { state, role, activeStudent, submitHybridPayment, toast } = useAppState();

  const [track, setTrack] = useState<'MANUAL_ASSISTED' | 'GATEWAY'>('MANUAL_ASSISTED');
  const [manualMethod, setManualMethod] = useState<'BIZUM_P2P' | 'BANK_TRANSFER'>('BIZUM_P2P');
  const [gatewayMethod, setGatewayMethod] = useState<'BIZUM_ECOMMERCE' | 'CARD' | 'APPLE_PAY'>('BIZUM_ECOMMERCE');
  const [noCancelChecked, setNoCancelChecked] = useState(false);
  const [bizumPhoneInput, setBizumPhoneInput] = useState('');
  const [cardNumber, setCardNumber] = useState('4539 •••• •••• 1488');
  const [payerName, setPayerName] = useState('');
  const [payerPhone, setPayerPhone] = useState('');
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);
  const [result, setResult] = useState<PaymentSubmission | null>(null);

  useEffect(() => {
    if (!payload) return;
    const defaultName =
      payload.defaultStudentName ?? (role === 'VISITOR' ? '' : activeStudent.fullName);
    const defaultPhone =
      payload.defaultStudentPhone ?? (role === 'VISITOR' ? '' : activeStudent.phoneE164);
    setPayerName(defaultName);
    setPayerPhone(defaultPhone);
    setBizumPhoneInput(defaultPhone.replace('+34', '').trim());
    setNoCancelChecked(false);
    setResult(null);
  }, [payload, activeStudent.fullName, activeStudent.phoneE164, role]);

  const referenceCode = useMemo(() => {
    if (!payload) return '';
    return generatePaymentReference(
      payload.targetType.slice(0, 5),
      payerName.trim() || (role === 'VISITOR' ? 'INVITADA' : activeStudent.fullName)
    );
  }, [payload?.targetId, payload?.targetType, payerName, activeStudent.fullName, role]);

  const handleClose = () => {
    setResult(null);
    setProcessing(false);
    setNoCancelChecked(false);
    setTrack('MANUAL_ASSISTED');
    setCopiedKey(null);
    onClose();
  };

  if (!payload) return null;

  const missingPayerInfo = !payerName.trim() || !payerPhone.trim();
  const gateBlocked = Boolean(payload.requireNoCancelConsent && !noCancelChecked) || missingPayerInfo;

  const copyField = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // fallback ignore
    }
    setCopiedKey(key);
    toast(t.common.copied, 'success');
    window.setTimeout(() => setCopiedKey(null), 1800);
  };

  const handleManualSubmit = (openWhatsApp: boolean) => {
    if (gateBlocked) return;
    const sub = submitHybridPayment({
      targetType: payload.targetType,
      targetId: payload.targetId,
      targetLabel: payload.title,
      amountCents: payload.amountCents,
      track: 'MANUAL_ASSISTED',
      method: manualMethod,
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
      const msg =
        lang === 'ca'
          ? `Hola Laura! Acabo de fer un ${manualMethod === 'BIZUM_P2P' ? 'Bizum' : 'transferència'} de ${formatEur(payload.amountCents)} per a "${payload.title}". Concepte: ${sub.referenceCode}. Gràcies!`
          : `¡Hola Laura! Acabo de hacer un ${manualMethod === 'BIZUM_P2P' ? 'Bizum' : 'transferencia'} de ${formatEur(payload.amountCents)} para "${payload.title}". Concepto: ${sub.referenceCode}. ¡Gracias!`;
      window.open(buildWhatsAppUrl(state.settings.whatsappContactE164, msg), '_blank', 'noopener,noreferrer');
    }
  };

  const handleGatewaySubmit = async () => {
    if (gateBlocked) return;
    setProcessing(true);
    try {
      const res = await paymentGatewayAdapter.processPayment({
        referenceCode,
        amountCents: payload.amountCents,
        method: gatewayMethod,
        payerPhone: bizumPhoneInput,
        description: payload.title,
      });
      const sub = submitHybridPayment({
        targetType: payload.targetType,
        targetId: payload.targetId,
        targetLabel: payload.title,
        amountCents: payload.amountCents,
        track: 'GATEWAY',
        method: gatewayMethod as PaymentMethod,
        referenceCode,
        gatewayTxId: res.transactionId,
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
    } finally {
      setProcessing(false);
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
          <div
            className={`w-16 h-16 mx-auto rounded-full flex items-center justify-center ${
              result.status === 'VERIFIED_PAID' ? 'bg-eucalyptus-soft text-eucalyptus-deep' : 'bg-ochre-soft text-ochre-deep'
            }`}
          >
            <CheckCircle2 className="w-8 h-8" strokeWidth={1.6} />
          </div>
          <div>
            <h4 className="font-serif text-[26px] text-ink-obsidian">
              {result.status === 'VERIFIED_PAID' ? t.checkout.successTitle : t.checkout.successPendingTitle}
            </h4>
            <p className="text-[13px] text-ink-earth mt-1.5 leading-relaxed">
              {result.status === 'VERIFIED_PAID' ? t.checkout.successBody : t.checkout.successPendingBody}
            </p>
          </div>
          <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5 text-left text-[12px] space-y-1.5">
            <div className="flex justify-between">
              <span className="text-ink-stone">{t.checkout.conceptLabel}</span>
              <span className="font-semibold tabular-nums text-ink-obsidian">{result.referenceCode}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-stone">{t.checkout.amountExact}</span>
              <span className="font-semibold tabular-nums text-ink-obsidian">{formatEur(result.amountCents)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-stone">Estado</span>
              <span
                className={`font-semibold ${
                  result.status === 'VERIFIED_PAID' ? 'text-eucalyptus-deep' : 'text-ochre-deep'
                }`}
              >
                {result.status === 'VERIFIED_PAID' ? t.common.paid : 'Pendiente de verificar'}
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
                  ? (lang === 'ca' ? 'Resta pendent avui' : 'Resto pendiente hoy')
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

          {/* Attendee quick fields */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="block">
              <span className="text-[11px] text-ink-stone font-medium">Nombre</span>
              <input
                type="text"
                value={payerName}
                onChange={(e) => setPayerName(e.target.value)}
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
              />
            </label>
            <label className="block">
              <span className="text-[11px] text-ink-stone font-medium">Teléfono</span>
              <input
                type="tel"
                value={payerPhone}
                onChange={(e) => setPayerPhone(e.target.value)}
                className="mt-1 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[13px] text-ink-obsidian focus:outline-none focus:border-terracotta"
              />
            </label>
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

          {/* 2-Track Hybrid Switcher */}
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand/70">
            <button
              type="button"
              onClick={() => setTrack('MANUAL_ASSISTED')}
              className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                track === 'MANUAL_ASSISTED'
                  ? 'bg-linen-ivory text-ink-obsidian shadow-card'
                  : 'text-ink-stone'
              }`}
            >
              {t.checkout.trackManual}
            </button>
            <button
              type="button"
              onClick={() => setTrack('GATEWAY')}
              className={`py-2 rounded-xl text-[12px] font-semibold transition-all ${
                track === 'GATEWAY'
                  ? 'bg-linen-ivory text-ink-obsidian shadow-card'
                  : 'text-ink-stone'
              }`}
            >
              {t.checkout.trackGateway}
            </button>
          </div>

          {track === 'MANUAL_ASSISTED' ? (
            <div className="space-y-3">
              <div className="flex gap-2">
                {(['BIZUM_P2P', 'BANK_TRANSFER'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setManualMethod(m)}
                    className={`flex-1 py-2 rounded-xl border text-[12px] font-medium transition-colors ${
                      manualMethod === m
                        ? 'bg-terracotta-soft border-terracotta/40 text-terracotta-dark'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    {m === 'BIZUM_P2P' ? t.checkout.bizumP2P : t.checkout.bankTransfer}
                  </button>
                ))}
              </div>

              <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5 space-y-3">
                {manualMethod === 'BIZUM_P2P' ? (
                  <CopyRow
                    label={t.checkout.bizumPhone}
                    value={state.settings.bizumPhone}
                    copied={copiedKey === 'bizum'}
                    onCopy={() => copyField('bizum', state.settings.bizumPhone)}
                  />
                ) : (
                  <>
                    <CopyRow
                      label={t.checkout.ibanLabel}
                      value={state.settings.bankIban}
                      copied={copiedKey === 'iban'}
                      onCopy={() => copyField('iban', state.settings.bankIban)}
                    />
                    <div className="text-[12px] flex justify-between">
                      <span className="text-ink-stone">{t.checkout.holderLabel}</span>
                      <span className="font-medium text-ink-obsidian">{state.settings.bankHolder}</span>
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

              <button
                type="button"
                disabled={gateBlocked}
                onClick={() => handleManualSubmit(true)}
                className="w-full py-3.5 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold flex items-center justify-center gap-2 shadow-warm disabled:opacity-45 active:scale-[0.98]"
              >
                <MessageCircle className="w-4 h-4" strokeWidth={1.7} />
                <span>{t.checkout.sendWhatsAppReceipt}</span>
                <ExternalLink className="w-3.5 h-3.5 opacity-80" />
              </button>
              <button
                type="button"
                disabled={gateBlocked}
                onClick={() => handleManualSubmit(false)}
                className="w-full py-2.5 rounded-full border border-sand bg-linen-ivory text-ink-earth text-[12px] font-medium disabled:opacity-45 active:scale-[0.98]"
              >
                {t.checkout.markSentNoWa}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'BIZUM_ECOMMERCE' as const, label: 'Bizum', icon: Smartphone },
                  { id: 'CARD' as const, label: t.checkout.payWithCard, icon: CreditCard },
                  { id: 'APPLE_PAY' as const, label: 'Wallet', icon: ShieldCheck },
                ].map(({ id, label, icon: Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setGatewayMethod(id)}
                    className={`p-2.5 rounded-xl border flex flex-col items-center gap-1 text-[11px] font-medium transition-all ${
                      gatewayMethod === id
                        ? 'bg-terracotta-soft border-terracotta/50 text-terracotta-dark'
                        : 'bg-linen-ivory border-sand text-ink-earth'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={1.5} />
                    <span>{label}</span>
                  </button>
                ))}
              </div>

              {gatewayMethod === 'BIZUM_ECOMMERCE' && (
                <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5">
                  <label className="block">
                    <span className="text-[11px] text-ink-stone font-medium">{t.checkout.phonePrompt}</span>
                    <input
                      type="tel"
                      value={bizumPhoneInput}
                      onChange={(e) => setBizumPhoneInput(e.target.value)}
                      placeholder="600 123 456"
                      className="mt-1.5 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2.5 text-[14px] tabular-nums text-ink-obsidian focus:outline-none focus:border-terracotta"
                    />
                  </label>
                </div>
              )}

              {gatewayMethod === 'CARD' && (
                <div className="bg-linen-ivory rounded-2xl border border-sand p-3.5 space-y-2.5">
                  <label className="block">
                    <span className="text-[11px] text-ink-stone font-medium">Número de tarjeta</span>
                    <input
                      type="text"
                      value={cardNumber}
                      onChange={(e) => setCardNumber(e.target.value)}
                      className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[13px] tabular-nums text-ink-obsidian focus:outline-none focus:border-terracotta"
                    />
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="text"
                      defaultValue="09/29"
                      aria-label="Caducidad"
                      className="rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[13px] tabular-nums"
                    />
                    <input
                      type="text"
                      defaultValue="482"
                      aria-label="CVC"
                      className="rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[13px] tabular-nums"
                    />
                  </div>
                </div>
              )}

              {gatewayMethod === 'APPLE_PAY' && (
                <div className="bg-linen-ivory rounded-2xl border border-sand p-4 text-center">
                  <p className="text-[13px] font-medium text-ink-obsidian">{t.checkout.payWithWallet}</p>
                  <p className="text-[11px] text-ink-stone mt-1">Confirmación instantánea en un toque.</p>
                </div>
              )}

              <button
                type="button"
                disabled={gateBlocked || processing}
                onClick={handleGatewaySubmit}
                className="w-full py-3.5 rounded-full bg-terracotta text-linen-ivory text-[14px] font-semibold flex items-center justify-center gap-2 shadow-warm disabled:opacity-45 active:scale-[0.98]"
              >
                {processing ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>{t.checkout.processing}</span>
                  </>
                ) : (
                  <span>
                    {t.checkout.confirmGatewayPay} {formatEur(payload.amountCents)}
                  </span>
                )}
              </button>
              <p className="text-center text-[10px] text-ink-stone">{t.checkout.gatewayMode}</p>
            </div>
          )}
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
