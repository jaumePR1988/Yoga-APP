import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Camera,
  CloudRain,
  Copy,
  ExternalLink,
  FileText,
  Home,
  MapPin,
  MessageCircle,
  Plus,
  Trash2,
  UserCheck,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { calculateEventFinancials, formatEur } from '../../domain/financeMath';
import {
  formatHumanDateRange,
  formatWeekdayLong,
  isSunday,
  nearestSunday,
} from '../../domain/dateUtils';
import { buildWhatsAppUrl } from '../../domain/quotaRules';
import type { EventExpense, RetreatHouse, StudioEvent } from '../../types/domain';
import { BottomSheet } from '../../components/shell/BottomSheet';

export const AdminEventsView: React.FC = () => {
  const {
    state,
    upsertEvent,
    duplicateEvent,
    upsertRetreatHouse,
    deleteRetreatHouse,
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
    toast,
  } = useAppState();

  const [sub, setSub] = useState<'retreats' | 'sundays' | 'arte' | 'private'>('retreats');
  const [retreatView, setRetreatView] = useState<'list' | 'houses'>('list');
  const [activeEventId, setActiveEventId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'finance' | 'people' | 'schedule' | 'canva'>('finance');

  // Target headcount slider for break-even / suggested price
  const [simPax, setSimPax] = useState(10);

  // Add expense form
  const [expLabel, setExpLabel] = useState('');
  const [expAmt, setExpAmt] = useState('');
  const [expMode, setExpMode] = useState<'FIXED' | 'PER_PERSON'>('FIXED');
  const [expIncOrg, setExpIncOrg] = useState(false);

  // Add schedule item form
  const [scDay, setScDay] = useState('Sábado');
  const [scStart, setScStart] = useState('17:00');
  const [scTitle, setScTitle] = useState('');

  // House form
  const [houseSheetOpen, setHouseSheetOpen] = useState(false);
  const [hName, setHName] = useState('');
  const [hRegion, setHRegion] = useState('');
  const [hModel, setHModel] = useState<'WHOLE_HOUSE' | 'PER_PERSON'>('WHOLE_HOUSE');
  const [hTotal, setHTotal] = useState('1200');
  const [hPerPax, setHPerPax] = useState('75');
  const [hOrgPays, setHOrgPays] = useState(false);
  const [hCap, setHCap] = useState('14');

  // New event form (default to real upcoming Sunday)
  const [newEvtOpen, setNewEvtOpen] = useState(false);
  const [neKind, setNeKind] = useState<'RETREAT' | 'SUNDAY_INDOOR' | 'SUNDAY_GALLECS' | 'ARTE_Y_ASANA'>('SUNDAY_INDOOR');
  const [neTitle, setNeTitle] = useState('');
  const [neDate, setNeDate] = useState(() => nearestSunday(new Date().toISOString().slice(0, 10)));
  const [nePrice, setNePrice] = useState('18');
  const [neDeposit, setNeDeposit] = useState('0');
  const [neLocation, setNeLocation] = useState('Espai Shaleta · Mollet del Vallès');
  const [neCoverUrl, setNeCoverUrl] = useState('');

  // Edit existing event fields
  const [edTitle, setEdTitle] = useState('');
  const [edStartDate, setEdStartDate] = useState('');
  const [edEndDate, setEdEndDate] = useState('');
  const [edStartTime, setEdStartTime] = useState('');
  const [edEndTime, setEdEndTime] = useState('');
  const [edLocationName, setEdLocationName] = useState('');
  const [edCoverUrl, setEdCoverUrl] = useState('');

  const compressEventPhoto = (file: File, onDone: (dataUrl: string) => void) => {
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxW = 900;
        const scale = img.width > maxW ? maxW / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        onDone(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  };

  // Sunday cancel confirmation sheet
  const [sundayCancelTarget, setSundayCancelTarget] = useState<StudioEvent | null>(null);

  // Private inquiry quotes
  const [inquiryQuotes, setInquiryQuotes] = useState<Record<string, string>>({});

  // Transfer spot modal
  const [transferModal, setTransferModal] = useState<{ eventId: string; pid: string; fromName: string } | null>(null);
  const [trName, setTrName] = useState('');
  const [trPhone, setTrPhone] = useState('+346');

  // Canva edit state
  const [canvaTitle, setCanvaTitle] = useState('');
  const [canvaUrl, setCanvaUrl] = useState('');

  const activeEvent = useMemo(
    () => state.events.find((e) => e.id === activeEventId) ?? null,
    [state.events, activeEventId]
  );

  const openDetail = (evt: StudioEvent) => {
    setActiveEventId(evt.id);
    setDetailTab('finance');
    setCanvaTitle(evt.canvaAsset?.title ?? '');
    setCanvaUrl(evt.canvaAsset?.url ?? '');
    setEdTitle(evt.title);
    setEdStartDate(evt.startDate);
    setEdEndDate(evt.endDate);
    setEdStartTime(evt.startTime);
    setEdEndTime(evt.endTime);
    setEdLocationName(evt.location.exactName);
    setEdCoverUrl(evt.coverImageUrl);
    setSimPax(evt.maxParticipants ? Math.min(10, evt.maxParticipants) : 10);
  };

  const retreats = state.events.filter((e) => e.kind === 'RETREAT');
  const sundays = state.events.filter(
    (e) => e.kind === 'SUNDAY_INDOOR' || e.kind === 'SUNDAY_GALLECS'
  );
  const artes = state.events.filter((e) => e.kind === 'ARTE_Y_ASANA');

  const handleCreateEvent = (e: React.FormEvent) => {
    e.preventDefault();
    if (!neTitle.trim()) return;
    const priceCents = Math.max(0, Math.round((Number(nePrice) || 0) * 100));
    const depositCents = Math.max(0, Math.round((Number(neDeposit) || 0) * 100));
    const coverByKind: Record<typeof neKind, string> = {
      RETREAT: '/images/retreat-masia.jpg',
      SUNDAY_INDOOR: '/images/sunday-sala.jpg',
      SUNDAY_GALLECS: '/images/gallecs-outdoor.jpg',
      ARTE_Y_ASANA: '/images/arte-y-asana.jpg',
    };
    const isSunday = neKind === 'SUNDAY_INDOOR' || neKind === 'SUNDAY_GALLECS';
    const newEvt: StudioEvent = {
      id: `evt-${Date.now()}`,
      kind: neKind,
      title: neTitle.trim(),
      summary: `${neTitle.trim()} con Laura Griera.`,
      description: `Experiencia diseñada con calma en ${neLocation.trim() || 'Shaleta'}.`,
      coverImageUrl: neCoverUrl || coverByKind[neKind],
      startDate: neDate,
      endDate: neDate,
      accountingMonth: neDate.slice(0, 7),
      startTime: isSunday ? '10:00' : '17:00',
      endTime: isSunday ? '11:30' : '20:00',
      nights: neKind === 'RETREAT' ? 2 : 0,
      status: 'OPEN',
      isPublic: true,
      location: {
        publicArea: neLocation.trim() || 'Mollet del Vallès',
        exactName: neLocation.trim() || 'Espai Shaleta',
        address: neLocation.trim() || 'Mollet del Vallès',
        googleMapsUrl: `https://maps.google.com/?q=${encodeURIComponent(neLocation.trim() || 'Mollet del Vallès')}`,
        accessNotes: '',
      },
      locationVisibility: 'PUBLIC',
      minParticipants: isSunday ? 7 : 6,
      maxParticipants: neKind === 'SUNDAY_GALLECS' ? 20 : 14,
      confirmedCount: 0,
      pendingVerificationCount: 0,
      occupiedCount: 0,
      cancellationPolicy: isSunday ? 'NO_CANCELLATION' : 'NON_REFUNDABLE_DEPOSIT',
      rainAlertTriggered: false,
      priceCents,
      depositCents: neKind === 'RETREAT' || neKind === 'ARTE_Y_ASANA' ? depositCents : 0,
      targetMinProfitCents: neKind === 'RETREAT' ? 30000 : 15000,
      roomCostCents: neKind === 'SUNDAY_INDOOR' ? 6000 : 0,
      organizersCount: 1,
      includeTaxAndFees: false,
      ivaRate: 0.21,
      gatewayFeeRate: 0.015,
      gatewayFeeFixedCents: 25,
      collaboratorMode: 'NONE',
      collaboratorValue: 0,
      expenses: [],
      rooms: [],
      scheduleItems: [],
      participants: [],
      participantBilling: {},
      assignedCoachIds: [],
      coachNames: ['Laura Griera'],
      createdAt: new Date().toISOString(),
    };
    upsertEvent(newEvt);
    setNeTitle('');
    setNewEvtOpen(false);
    setSub(
      neKind === 'RETREAT' ? 'retreats' : neKind === 'ARTE_Y_ASANA' ? 'arte' : 'sundays'
    );
  };

  const handleSaveHouse = (e: React.FormEvent) => {
    e.preventDefault();
    if (!hName.trim()) return;
    const house: RetreatHouse = {
      id: `house-${Date.now()}`,
      name: hName.trim(),
      region: hRegion.trim() || 'Catalunya',
      address: hRegion.trim() || 'Catalunya',
      googleMapsUrl: 'https://maps.google.com/?q=Catalunya',
      contactName: 'Propietario',
      contactPhoneE164: '+34600000000',
      pricingModel: hModel,
      wholeHouseTotalCents: hModel === 'WHOLE_HOUSE' ? Math.round(Number(hTotal) * 100) : 0,
      ratePerPersonCents: hModel === 'PER_PERSON' ? Math.round(Number(hPerPax) * 100) : 0,
      rateUnit: 'PER_NIGHT',
      organizersPayPerPerson: hOrgPays,
      maxCapacity: Number(hCap) || 12,
      rooms: [
        { roomId: `rm-${Date.now()}-1`, label: 'Hab. Principal', capacity: 4, bedConfig: '4 individuales', hasPrivateBath: true, supplementCents: 0 },
      ],
      notes: '',
      imageUrl: '/images/retreat-masia.jpg',
    };
    upsertRetreatHouse(house);
    setHName('');
    setHRegion('');
    setHouseSheetOpen(false);
  };

  return (
    <div className="space-y-4">
      {/* Sub-navigation pills + New Event CTA */}
      <div className="flex items-center gap-2">
        <div className="flex-1 flex gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {([
            ['retreats', 'Retiros'],
            ['sundays', 'Domingos'],
            ['arte', 'Arte y Asana'],
            ['private', `Privados (${state.inquiries.filter((i) => i.status === 'NEW').length})`],
          ] as const).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setSub(id)}
              className={`shrink-0 px-3 py-2 rounded-full text-[11px] font-semibold border transition-colors ${
                sub === id
                  ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                  : 'bg-linen-ivory border-sand text-ink-earth'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setNewEvtOpen(true)}
          aria-label="Nuevo evento"
          className="shrink-0 w-9 h-9 rounded-full bg-terracotta text-linen-ivory flex items-center justify-center shadow-card active:scale-95"
        >
          <Plus className="w-4 h-4" />
        </button>
      </div>

      {sub === 'retreats' && (
        <div className="space-y-3">
          <div className="grid grid-cols-2 p-1 rounded-2xl bg-travertine border border-sand">
            <button
              type="button"
              onClick={() => setRetreatView('list')}
              className={`py-2 rounded-xl text-[11px] font-semibold ${
                retreatView === 'list' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
              }`}
            >
              Mis Retiros
            </button>
            <button
              type="button"
              onClick={() => setRetreatView('houses')}
              className={`py-2 rounded-xl text-[11px] font-semibold ${
                retreatView === 'houses' ? 'bg-linen-ivory text-ink-obsidian shadow-card' : 'text-ink-stone'
              }`}
            >
              Catálogo Casas ({state.houses.length})
            </button>
          </div>

          {retreatView === 'list' ? (
            retreats.map((evt) => {
              const fin = calculateEventFinancials(evt);
              return (
                <button
                  key={evt.id}
                  type="button"
                  onClick={() => openDetail(evt)}
                  className="w-full text-left bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card active:scale-[0.98]"
                >
                  <img src={evt.coverImageUrl} alt={evt.title} className="w-full aspect-[16/8] object-cover" />
                  <div className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-serif text-[21px] leading-tight text-ink-obsidian">{evt.title}</h3>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${
                          fin.health === 'GREEN'
                            ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                            : fin.health === 'AMBER'
                              ? 'bg-ochre-soft text-ochre-deep'
                              : 'bg-clay-soft text-clay'
                        }`}
                      >
                        {fin.health === 'GREEN' ? '≥300€ neto' : formatEur(fin.projectedOwnerProfitCents)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center pt-1">
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">Inscritas</p>
                        <p className="text-[13px] font-bold tabular-nums">{evt.participants.length}/{evt.maxParticipants}</p>
                      </div>
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">Cubrir gastos</p>
                        <p className="text-[13px] font-bold tabular-nums">{fin.breakEvenCostsPax ?? '∞'} px</p>
                      </div>
                      <div className="p-2 rounded-xl bg-travertine">
                        <p className="text-[9px] uppercase text-ink-stone">+300€ neto</p>
                        <p className="text-[13px] font-bold tabular-nums">{fin.breakEvenMinProfitPax ?? '∞'} px</p>
                      </div>
                    </div>
                  </div>
                </button>
              );
            })
          ) : (
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => setHouseSheetOpen(true)}
                className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold inline-flex items-center justify-center gap-1"
              >
                <Plus className="w-4 h-4" />
                <span>Añadir casa rural / masía</span>
              </button>
              {state.houses.map((h) => (
                <div key={h.id} className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[14px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                        <Home className="w-3.5 h-3.5 text-terracotta" />
                        <span>{h.name}</span>
                      </p>
                      <p className="text-[11px] text-ink-stone">{h.region} · máx. {h.maxCapacity} px</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteRetreatHouse(h.id)}
                      aria-label="Eliminar casa"
                      className="p-1.5 text-ink-stone hover:text-clay"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between text-[12px] pt-1 border-t border-sand/60">
                    <span className="px-2 py-0.5 rounded-full bg-travertine text-ink-earth text-[10px] font-semibold">
                      {h.pricingModel === 'WHOLE_HOUSE' ? 'Casa entera (fijo)' : 'Precio / persona'}
                    </span>
                    <span className="font-bold tabular-nums text-ink-obsidian">
                      {h.pricingModel === 'WHOLE_HOUSE'
                        ? formatEur(h.wholeHouseTotalCents)
                        : `${formatEur(h.ratePerPersonCents)}/px·noche`}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sub === 'sundays' && (
        <div className="space-y-3">
          {sundays.map((evt) => {
            const fin = calculateEventFinancials(evt);
            return (
              <div key={evt.id} className="p-4 rounded-3xl bg-linen-ivory border border-sand shadow-card space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                      {evt.kind === 'SUNDAY_INDOOR' ? 'Sala (7–14 px)' : 'Gallecs (mín. 7 px)'}
                    </span>
                    <h3 className="font-serif text-[21px] leading-tight text-ink-obsidian">{evt.title}</h3>
                    <p className="text-[11px] text-ink-stone tabular-nums">{evt.startDate} · {evt.startTime}</p>
                  </div>
                  <span
                    className={`px-2.5 py-1 rounded-full text-[11px] font-bold tabular-nums ${
                      evt.status === 'CANCELLED'
                        ? 'bg-clay-soft text-clay'
                        : evt.confirmedCount >= evt.minParticipants
                          ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                          : 'bg-ochre-soft text-ochre-deep'
                    }`}
                  >
                    {evt.status === 'CANCELLED'
                      ? 'Cancelado'
                      : `${evt.confirmedCount}/${evt.minParticipants} mín.`}
                  </span>
                </div>

                {evt.kind === 'SUNDAY_INDOOR' && (
                  <div className="flex items-center justify-between p-2.5 rounded-xl bg-travertine text-[12px]">
                    <span className="text-ink-earth">Coste sala (€)</span>
                    <input
                      type="number"
                      className="w-20 text-right font-bold tabular-nums bg-linen-ivory border border-sand rounded-lg px-2 py-1"
                      value={evt.roomCostCents / 100}
                      onChange={(e) =>
                        updateEventFinancialsConfig(evt.id, {
                          roomCostCents: Math.max(0, Math.round(Number(e.target.value) * 100)),
                        })
                      }
                    />
                  </div>
                )}

                <div className="grid grid-cols-3 gap-2 text-center text-[11px]">
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Ingresos</p>
                    <p className="font-bold tabular-nums text-eucalyptus-deep">{formatEur(fin.collectedRevenueCents)}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Costes</p>
                    <p className="font-bold tabular-nums text-clay">{formatEur(fin.projectedTotalCostCents)}</p>
                  </div>
                  <div className="p-2 rounded-xl bg-linen-canvas border border-sand/60">
                    <p className="text-ink-stone text-[9px] uppercase">Beneficio</p>
                    <p className="font-bold tabular-nums text-ink-obsidian">{formatEur(fin.projectedOwnerProfitCents)}</p>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[11px] font-semibold text-ink-stone">Asistentes ({evt.participants.length})</p>
                  {evt.participants.map((p) => (
                    <div key={p.id} className="flex items-center justify-between gap-2 text-[12px] py-1.5 border-b border-sand/50 last:border-0">
                      <div className="min-w-0">
                        <p className="font-medium text-ink-obsidian truncate">
                          {p.fullName}
                          {p.rosterStatus === 'TRANSFERRED_OUT' && (
                            <span className="ml-1 text-[10px] text-ink-stone">(cedida)</span>
                          )}
                        </p>
                        {p.transferredFromName && (
                          <p className="text-[10px] text-eucalyptus-deep">Viene por cesión de {p.transferredFromName}</p>
                        )}
                        {p.transferRequest && (
                          <p className="text-[10px] text-ochre-deep font-medium">
                            Solicita ceder a {p.transferRequest.friendName} ({p.transferRequest.friendPhoneE164})
                          </p>
                        )}
                      </div>
                      {p.rosterStatus === 'CONFIRMED' && evt.status !== 'CANCELLED' && (
                        <button
                          type="button"
                          onClick={() => {
                            setTrName(p.transferRequest?.friendName ?? '');
                            setTrPhone(p.transferRequest?.friendPhoneE164 ?? '+346');
                            setTransferModal({ eventId: evt.id, pid: p.id, fromName: p.fullName });
                          }}
                          className="px-2.5 py-1 rounded-full bg-terracotta-soft text-terracotta-dark text-[10px] font-semibold shrink-0"
                        >
                          {p.transferRequest ? 'Aprobar cesión' : 'Ceder plaza'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>

                {evt.status !== 'CANCELLED' && (
                  <div className="flex gap-2 pt-1">
                    {evt.kind === 'SUNDAY_GALLECS' && (
                      <button
                        type="button"
                        onClick={() => {
                          const next = !evt.rainAlertTriggered;
                          updateEventFinancialsConfig(evt.id, { rainAlertTriggered: next });
                          toast(
                            next ? 'Alerta de lluvia activada en Hoy.' : 'Alerta de lluvia desactivada.',
                            next ? 'warning' : 'calm'
                          );
                        }}
                        className={`flex-1 py-2 rounded-full border text-[11px] font-semibold inline-flex items-center justify-center gap-1 ${
                          evt.rainAlertTriggered
                            ? 'border-clay/40 bg-clay text-linen-ivory'
                            : 'border-ochre/40 bg-ochre-soft text-ochre-deep'
                        }`}
                      >
                        <CloudRain className="w-3.5 h-3.5" />
                        <span>{evt.rainAlertTriggered ? 'Quitar lluvia' : 'Aviso lluvia'}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setSundayCancelTarget(evt)}
                      className="flex-1 py-2 rounded-full border border-clay/35 bg-clay-soft/70 text-clay text-[11px] font-semibold"
                    >
                      Cancelar sesión…
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {sub === 'arte' && (
        <div className="space-y-3">
          {artes.map((evt) => {
            const fin = calculateEventFinancials(evt);
            return (
              <button
                key={evt.id}
                type="button"
                onClick={() => openDetail(evt)}
                className="w-full text-left bg-linen-ivory rounded-3xl border border-sand overflow-hidden shadow-card active:scale-[0.98]"
              >
                <img src={evt.coverImageUrl} alt={evt.title} className="w-full aspect-[16/8] object-cover" />
                <div className="p-4 space-y-2">
                  <h3 className="font-serif text-[21px] text-ink-obsidian">{evt.title}</h3>
                  <div className="grid grid-cols-3 gap-2 text-center">
                    <div className="p-2 rounded-xl bg-travertine">
                      <p className="text-[9px] uppercase text-ink-stone">Break-even</p>
                      <p className="text-[13px] font-bold tabular-nums">{fin.breakEvenCostsPax ?? '∞'} px</p>
                    </div>
                    <div className="p-2 rounded-xl bg-travertine">
                      <p className="text-[9px] uppercase text-ink-stone">Cobrado</p>
                      <p className="text-[13px] font-bold tabular-nums text-eucalyptus-deep">{formatEur(fin.collectedRevenueCents)}</p>
                    </div>
                    <div className="p-2 rounded-xl bg-travertine">
                      <p className="text-[9px] uppercase text-ink-stone">Benef. Laura</p>
                      <p className="text-[13px] font-bold tabular-nums">{formatEur(fin.projectedOwnerProfitCents)}</p>
                    </div>
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {sub === 'private' && (
        <div className="space-y-2.5">
          {state.inquiries.map((inq) => {
            const quoteStr =
              inquiryQuotes[inq.id] ?? String((inq.quotedAmountCents ?? 15000) / 100);
            const quoteCents = Math.max(0, Math.round((Number(quoteStr) || 0) * 100));
            return (
              <div key={inq.id} className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-terracotta">
                      {inq.serviceType === 'PRIVATE_WORKSHOP' ? 'Taller privado' : 'Clase particular'}
                    </span>
                    <h3 className="text-[14px] font-semibold text-ink-obsidian">{inq.requesterName}</h3>
                    <p className="text-[11px] text-ink-stone">
                      {inq.preferredDates} · {inq.estimatedPax} px · {inq.locationPreference}
                    </p>
                  </div>
                  <span
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                      inq.status === 'CONFIRMED'
                        ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                        : inq.status === 'ARCHIVED'
                          ? 'bg-travertine text-ink-stone'
                          : 'bg-ochre-soft text-ochre-deep'
                    }`}
                  >
                    {inq.status}
                  </span>
                </div>
                <p className="text-[12px] text-ink-earth leading-snug">{inq.message}</p>
                <div className="flex items-center gap-2 text-[12px]">
                  <span className="text-[11px] text-ink-stone shrink-0">Presupuesto (€)</span>
                  <input
                    type="number"
                    min={0}
                    value={quoteStr}
                    onChange={(e) =>
                      setInquiryQuotes((prev) => ({ ...prev, [inq.id]: e.target.value }))
                    }
                    className="w-24 rounded-lg bg-linen-canvas border border-sand px-2.5 py-1 text-right font-semibold tabular-nums"
                  />
                  <a
                    href={buildWhatsAppUrl(
                      inq.phoneE164,
                      `Hola ${inq.requesterName.split(' ')[0]}! Sobre tu solicitud en Shaleta, el presupuesto estimado es de ${formatEur(quoteCents)}.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto px-3 py-1.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/30 text-eucalyptus-deep text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WA</span>
                  </a>
                </div>
                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'CONFIRMED', quoteCents)}
                    className="flex-1 py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                  >
                    Confirmar (+Finanzas)
                  </button>
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'QUOTED', quoteCents)}
                    className="px-3 py-2 rounded-full bg-travertine border border-sand text-ink-earth text-[11px] font-semibold"
                  >
                    Presupuestar
                  </button>
                  <button
                    type="button"
                    onClick={() => updateInquiryStatus(inq.id, 'ARCHIVED')}
                    className="px-2.5 py-2 rounded-full border border-sand text-ink-stone text-[11px]"
                  >
                    Archivar
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Retreat / Arte y Asana Command Center Bottom Sheet */}
      <BottomSheet
        open={Boolean(activeEvent)}
        onClose={() => setActiveEventId(null)}
        title={activeEvent?.title}
        subtitle={activeEvent?.kind === 'RETREAT' ? 'Centro de control · Retiro' : 'Centro de control · Arte y Asana'}
        maxHeightClass="max-h-[92%]"
      >
        {activeEvent && (() => {
          const fin = calculateEventFinancials(activeEvent, { targetHeadcount: simPax });
          return (
            <div className="space-y-4">
              <div className="grid grid-cols-4 p-1 rounded-2xl bg-travertine border border-sand">
                {([
                  ['finance', 'Finanzas'],
                  ['people', 'Asistentes'],
                  ['schedule', 'Programa'],
                  ['canva', 'Canva/Mapa'],
                ] as const).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setDetailTab(id)}
                    className={`py-2 rounded-xl text-[10px] font-semibold transition-all ${
                      detailTab === id ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {detailTab === 'finance' && (
                <div className="space-y-3.5">
                  {/* Live Break-Even & Target Profit Summary */}
                  <div className="p-4 rounded-2xl bg-linen-logo border border-sand space-y-2.5">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <p className="text-[10px] uppercase text-ink-stone">Cubrir gastos</p>
                        <p className="font-serif text-[26px] leading-none tabular-nums text-ink-obsidian mt-0.5">
                          {fin.breakEvenCostsPax ?? '∞'} px
                        </p>
                      </div>
                      <div>
                        <p className="text-[10px] uppercase text-ink-stone">
                          Mín. +{formatEur(fin.targetMinProfitCents)} neto
                        </p>
                        <p className="font-serif text-[26px] leading-none tabular-nums text-eucalyptus-deep mt-0.5">
                          {fin.breakEvenMinProfitPax ?? '∞'} px
                        </p>
                      </div>
                    </div>
                    <div className="pt-2 border-t border-sand/80 flex items-center justify-between text-[12px]">
                      <span className="text-ink-earth">Precio sugerido ({simPax} px):</span>
                      <span className="font-bold tabular-nums text-terracotta-dark">
                        {formatEur(fin.suggestedPriceRoundedCents)} / px
                      </span>
                    </div>
                    <input
                      type="range"
                      min={4}
                      max={20}
                      value={simPax}
                      onChange={(e) => setSimPax(Number(e.target.value))}
                      aria-label="Personas estimadas"
                      className="w-full shaleta-range"
                    />
                  </div>

                  {/* Key Financial Numbers */}
                  <div className="grid grid-cols-2 gap-2 text-[12px]">
                    <div className="p-3 rounded-xl bg-linen-ivory border border-sand">
                      <p className="text-[10px] text-ink-stone uppercase">Costes totales</p>
                      <p className="font-bold tabular-nums text-clay text-[15px]">{formatEur(fin.projectedTotalCostCents)}</p>
                      <p className="text-[10px] text-ink-stone tabular-nums">Pagados: {formatEur(fin.expensesPaidCents)}</p>
                    </div>
                    <div className="p-3 rounded-xl bg-linen-ivory border border-sand">
                      <p className="text-[10px] text-ink-stone uppercase">Ingresos cobrados</p>
                      <p className="font-bold tabular-nums text-eucalyptus-deep text-[15px]">{formatEur(fin.collectedRevenueCents)}</p>
                      <p className="text-[10px] text-ink-stone tabular-nums">Resto pte: {formatEur(fin.pendingBalanceCents)}</p>
                    </div>
                  </div>

                  {/* Editable Price, Profit Target, IVA/Fee Toggle, House Switch */}
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5 text-[12px]">
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Precio (€/px)</span>
                        <input
                          type="number"
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 tabular-nums font-semibold"
                          value={activeEvent.priceCents / 100}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              priceCents: Math.max(0, Math.round(Number(e.target.value) * 100)),
                            })
                          }
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Beneficio mín. (€)</span>
                        <input
                          type="number"
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 tabular-nums font-semibold"
                          value={activeEvent.targetMinProfitCents / 100}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              targetMinProfitCents: Math.max(0, Math.round(Number(e.target.value) * 100)),
                            })
                          }
                        />
                      </label>
                    </div>

                    <label className="flex items-center justify-between pt-1">
                      <span className="text-ink-earth">Descontar 21% IVA y comisión pasarela</span>
                      <input
                        type="checkbox"
                        checked={activeEvent.includeTaxAndFees}
                        onChange={(e) =>
                          updateEventFinancialsConfig(activeEvent.id, { includeTaxAndFees: e.target.checked })
                        }
                        className="accent-[#B86B52] w-4 h-4"
                      />
                    </label>

                    {activeEvent.kind === 'RETREAT' && (
                      <label className="block pt-1">
                        <span className="text-[10px] text-ink-stone">Casa seleccionada</span>
                        <select
                          value={activeEvent.houseId ?? ''}
                          onChange={(e) => {
                            const h = state.houses.find((x) => x.id === e.target.value);
                            if (h) {
                              updateEventFinancialsConfig(activeEvent.id, {
                                houseId: h.id,
                                houseSnapshot: h,
                              });
                            }
                          }}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2"
                        >
                          {state.houses.map((h) => (
                            <option key={h.id} value={h.id}>
                              {h.name} ({h.pricingModel === 'WHOLE_HOUSE' ? `Entera ${formatEur(h.wholeHouseTotalCents)}` : `${formatEur(h.ratePerPersonCents)}/px`})
                            </option>
                          ))}
                        </select>
                      </label>
                    )}

                    {activeEvent.kind === 'ARTE_Y_ASANA' && (
                      <div className="grid grid-cols-2 gap-2 pt-1">
                        <select
                          value={activeEvent.collaboratorMode}
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              collaboratorMode: e.target.value as StudioEvent['collaboratorMode'],
                            })
                          }
                          className="rounded-xl bg-linen-canvas border border-sand px-2 py-1.5"
                        >
                          <option value="NONE">Sin colaborador</option>
                          <option value="FIXED">Artista fijo (€)</option>
                          <option value="PERCENT">Artista % benef.</option>
                        </select>
                        <input
                          type="number"
                          className="rounded-xl bg-linen-canvas border border-sand px-2 py-1.5 tabular-nums"
                          value={
                            activeEvent.collaboratorMode === 'FIXED'
                              ? activeEvent.collaboratorValue / 100
                              : activeEvent.collaboratorValue
                          }
                          onChange={(e) =>
                            updateEventFinancialsConfig(activeEvent.id, {
                              collaboratorValue:
                                activeEvent.collaboratorMode === 'FIXED'
                                  ? Math.round(Number(e.target.value) * 100)
                                  : Number(e.target.value),
                            })
                          }
                        />
                      </div>
                    )}
                  </div>

                  {/* Expenses CRUD */}
                  <div className="space-y-2">
                    <p className="text-[12px] font-semibold text-ink-obsidian">Gastos ({activeEvent.expenses.length})</p>
                    {activeEvent.expenses.map((ex) => (
                      <div
                        key={ex.id}
                        className="p-2.5 rounded-xl bg-linen-ivory border border-sand flex items-center justify-between gap-2 text-[12px]"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-ink-obsidian truncate">{ex.label}</p>
                          <p className="text-[10px] text-ink-stone tabular-nums">
                            {formatEur(ex.estimatedAmountCents)} {ex.costMode === 'PER_PERSON' ? '/px' : 'fijo'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => toggleEventExpensePaid(activeEvent.id, ex.id)}
                            className={`px-2 py-1 rounded-full text-[10px] font-semibold ${
                              ex.paymentStatus === 'PAID'
                                ? 'bg-eucalyptus-soft text-eucalyptus-deep'
                                : 'bg-ochre-soft text-ochre-deep'
                            }`}
                          >
                            {ex.paymentStatus === 'PAID' ? 'Pagado' : 'Pend.'}
                          </button>
                          <button
                            type="button"
                            onClick={() => deleteEventExpense(activeEvent.id, ex.id)}
                            aria-label="Borrar gasto"
                            className="p-1 text-ink-stone hover:text-clay"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                    <div className="p-3 rounded-xl bg-travertine border border-sand space-y-2">
                      <input
                        type="text"
                        value={expLabel}
                        onChange={(e) => setExpLabel(e.target.value)}
                        placeholder="Nuevo gasto…"
                        className="w-full rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px]"
                      />
                      <div className="grid grid-cols-2 gap-2">
                        <input
                          type="number"
                          value={expAmt}
                          onChange={(e) => setExpAmt(e.target.value)}
                          placeholder="Importe (€)"
                          className="rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                        <select
                          value={expMode}
                          onChange={(e) => setExpMode(e.target.value as 'FIXED' | 'PER_PERSON')}
                          className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]"
                        >
                          <option value="FIXED">Fijo</option>
                          <option value="PER_PERSON">/ persona</option>
                        </select>
                      </div>
                      <label className="flex items-center gap-2 text-[11px] text-ink-earth">
                        <input type="checkbox" checked={expIncOrg} onChange={(e) => setExpIncOrg(e.target.checked)} />
                        <span>Incluye organizadoras</span>
                      </label>
                      <button
                        type="button"
                        onClick={() => {
                          if (!expLabel.trim() || !Number(expAmt)) return;
                          const exp: EventExpense = {
                            id: `ex-${Date.now()}`,
                            label: expLabel.trim(),
                            category: 'OTHER',
                            costMode: expMode,
                            includesOrganizers: expIncOrg,
                            estimatedAmountCents: Math.round(Number(expAmt) * 100),
                            paidAmountCents: 0,
                            paymentStatus: 'PENDING',
                          };
                          upsertEventExpense(activeEvent.id, exp);
                          setExpLabel('');
                          setExpAmt('');
                        }}
                        className="w-full py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                      >
                        Añadir gasto
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {detailTab === 'people' && (
                <div className="space-y-3">
                  {/* Intolerance summary pills */}
                  <div className="p-3 rounded-2xl bg-ochre-soft/75 border border-ochre/30">
                    <p className="text-[10px] uppercase tracking-wider font-semibold text-ochre-deep flex items-center gap-1">
                      <AlertTriangle className="w-3.5 h-3.5" />
                      Resumen intolerancias
                    </p>
                    <p className="text-[12px] text-ink-obsidian mt-1">
                      {Array.from(new Set(activeEvent.participants.flatMap((p) => p.dietaryIntolerances))).join(' · ') ||
                        'Sin intolerancias registradas'}
                    </p>
                  </div>

                  {activeEvent.participants.map((p) => {
                    const b = activeEvent.participantBilling[p.id];
                    return (
                      <div key={p.id} className="p-3 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[13px] font-semibold text-ink-obsidian">{p.fullName}</p>
                            <p className="text-[10px] text-ink-stone tabular-nums">
                              Señal: {formatEur(b?.depositPaidCents ?? 0)} · Resto:{' '}
                              <strong className={b && b.balanceDueCents > 0 ? 'text-ochre-deep' : 'text-eucalyptus-deep'}>
                                {formatEur(b?.balanceDueCents ?? 0)}
                              </strong>
                            </p>
                          </div>
                          <a
                            href={buildWhatsAppUrl(
                              p.phoneE164,
                              `Hola ${p.fullName.split(' ')[0]}! Recordatorio sobre "${activeEvent.title}": resto pendiente ${formatEur(b?.balanceDueCents ?? 0)}.`
                            )}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="WhatsApp recordatorio"
                            className="p-2 rounded-full bg-eucalyptus-soft text-eucalyptus-deep"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                          </a>
                        </div>

                        {p.dietaryIntolerances.length > 0 && (
                          <div className="flex flex-wrap gap-1">
                            {p.dietaryIntolerances.map((d) => (
                              <span key={d} className="px-2 py-0.5 rounded-full bg-travertine text-[10px] text-ink-earth">
                                {d}
                              </span>
                            ))}
                          </div>
                        )}

                        <div className="flex gap-2 items-center">
                          {activeEvent.rooms.length > 0 && (
                            <select
                              value={p.roomId ?? ''}
                              onChange={(e) => assignParticipantRoom(activeEvent.id, p.id, e.target.value)}
                              className="flex-1 rounded-lg bg-linen-canvas border border-sand px-2 py-1.5 text-[11px]"
                            >
                              <option value="">Sin habitación</option>
                              {activeEvent.rooms.map((r) => (
                                <option key={r.roomId} value={r.roomId}>
                                  {r.label} ({r.assignedParticipantIds.length}/{r.capacity})
                                </option>
                              ))}
                            </select>
                          )}
                          {b && b.balanceDueCents > 0 && (
                            <button
                              type="button"
                              onClick={() => markParticipantBalancePaid(activeEvent.id, p.id)}
                              className="px-2.5 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[10px] font-semibold inline-flex items-center gap-1 shrink-0"
                            >
                              <UserCheck className="w-3 h-3" />
                              <span>Pagado</span>
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {detailTab === 'schedule' && (
                <div className="space-y-3">
                  {activeEvent.scheduleItems.map((it) => (
                    <div key={it.id} className="p-3 rounded-xl bg-linen-ivory border border-sand flex items-start justify-between gap-2">
                      <div>
                        <p className="text-[11px] font-semibold text-terracotta tabular-nums">
                          {it.dayLabel} · {it.startTime}
                        </p>
                        <p className="text-[13px] font-semibold text-ink-obsidian">{it.title}</p>
                        <p className="text-[11px] text-ink-earth">{it.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteScheduleItem(activeEvent.id, it.id)}
                        aria-label="Eliminar actividad"
                        className="p-1 text-ink-stone hover:text-clay"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
                  <div className="p-3 rounded-xl bg-travertine border border-sand space-y-2">
                    <div className="grid grid-cols-2 gap-2">
                      <select value={scDay} onChange={(e) => setScDay(e.target.value)} className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]">
                        <option>Viernes</option>
                        <option>Sábado</option>
                        <option>Domingo</option>
                      </select>
                      <input type="time" value={scStart} onChange={(e) => setScStart(e.target.value)} className="rounded-lg bg-linen-ivory border border-sand px-2 py-1.5 text-[12px]" />
                    </div>
                    <input
                      type="text"
                      value={scTitle}
                      onChange={(e) => setScTitle(e.target.value)}
                      placeholder="Título de la actividad…"
                      className="w-full rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        if (!scTitle.trim()) return;
                        upsertScheduleItem(activeEvent.id, {
                          id: `sc-${Date.now()}`,
                          dayIndex: scDay === 'Viernes' ? 1 : scDay === 'Sábado' ? 2 : 3,
                          dayLabel: scDay,
                          startTime: scStart,
                          endTime: scStart,
                          title: scTitle.trim(),
                          description: '',
                          category: 'YOGA',
                        });
                        setScTitle('');
                      }}
                      className="w-full py-2 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold"
                    >
                      Añadir actividad
                    </button>
                  </div>
                </div>
              )}

              {detailTab === 'canva' && (
                <div className="space-y-3">
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                    <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                      <FileText className="w-4 h-4 text-terracotta" />
                      Dossier Canva
                    </p>
                    <input
                      type="text"
                      value={canvaTitle}
                      onChange={(e) => setCanvaTitle(e.target.value)}
                      placeholder="Título (ej. Planning Retiro)"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <input
                      type="url"
                      value={canvaUrl}
                      onChange={(e) => setCanvaUrl(e.target.value)}
                      placeholder="https://www.canva.com/design/..."
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        updateEventFinancialsConfig(activeEvent.id, {
                          canvaAsset: {
                            type: 'IMAGE',
                            title: canvaTitle.trim() || 'Dossier Canva',
                            url: canvaUrl.trim() || 'https://www.canva.com',
                            previewImageUrl: activeEvent.coverImageUrl,
                          },
                        });
                        toast('Dossier Canva actualizado.', 'success');
                      }}
                      className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold"
                    >
                      Guardar Canva
                    </button>
                  </div>

                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2">
                    <p className="text-[12px] font-semibold text-ink-obsidian flex items-center gap-1.5">
                      <MapPin className="w-4 h-4 text-terracotta" />
                      Visibilidad de ubicación
                    </p>
                    <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
                      {(['PUBLIC', 'ENROLLED_ONLY'] as const).map((vis) => (
                        <button
                          key={vis}
                          type="button"
                          onClick={() => {
                            updateEventFinancialsConfig(activeEvent.id, { locationVisibility: vis });
                            toast(
                              vis === 'PUBLIC'
                                ? 'Ubicación exacta visible para todo el mundo.'
                                : 'Ubicación exacta visible solo para inscritas.',
                              'success'
                            );
                          }}
                          className={`py-2 rounded-lg text-[11px] font-semibold ${
                            activeEvent.locationVisibility === vis
                              ? 'bg-linen-ivory text-ink-obsidian shadow-sm'
                              : 'text-ink-stone'
                          }`}
                        >
                          {vis === 'PUBLIC' ? 'Pública' : 'Solo inscritas'}
                        </button>
                      ))}
                    </div>
                    <a
                      href={activeEvent.location.googleMapsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 text-[11px] text-terracotta-dark font-semibold"
                    >
                      <span>Abrir ubicación en Google Maps</span>
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>

                  {/* Full Event Details & Real-Calendar Dates Editor */}
                  <div className="p-3.5 rounded-2xl bg-linen-ivory border border-sand space-y-2.5">
                    <p className="text-[12px] font-semibold text-ink-obsidian">
                      Editar datos y fechas del evento
                    </p>
                    <input
                      type="text"
                      value={edTitle}
                      onChange={(e) => setEdTitle(e.target.value)}
                      placeholder="Título"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Inicio ({formatWeekdayLong(edStartDate)})</span>
                        <input
                          type="date"
                          value={edStartDate}
                          onChange={(e) => {
                            setEdStartDate(e.target.value);
                            if (edEndDate < e.target.value || activeEvent.kind !== 'RETREAT') {
                              setEdEndDate(e.target.value);
                            }
                          }}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                      </label>
                      <label className="block">
                        <span className="text-[10px] text-ink-stone">Fin ({formatWeekdayLong(edEndDate)})</span>
                        <input
                          type="date"
                          value={edEndDate}
                          onChange={(e) => setEdEndDate(e.target.value)}
                          className="mt-0.5 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                        />
                      </label>
                    </div>
                    {(activeEvent.kind === 'SUNDAY_INDOOR' || activeEvent.kind === 'SUNDAY_GALLECS') &&
                      edStartDate &&
                      !isSunday(edStartDate) && (
                        <div className="p-2.5 rounded-xl bg-ochre-soft border border-ochre/35 flex items-center justify-between gap-2">
                          <span className="text-[10.5px] text-ochre-deep font-medium">
                            El {formatHumanDateRange(edStartDate)} es {formatWeekdayLong(edStartDate)}, no domingo.
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              const sun = nearestSunday(edStartDate);
                              setEdStartDate(sun);
                              setEdEndDate(sun);
                            }}
                            className="px-2.5 py-1 rounded-full bg-ochre text-linen-ivory text-[10px] font-semibold shrink-0"
                          >
                            Ajustar a domingo
                          </button>
                        </div>
                      )}
                    <div className="grid grid-cols-2 gap-2">
                      <input
                        type="time"
                        value={edStartTime}
                        onChange={(e) => setEdStartTime(e.target.value)}
                        className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                      />
                      <input
                        type="time"
                        value={edEndTime}
                        onChange={(e) => setEdEndTime(e.target.value)}
                        className="rounded-xl bg-linen-canvas border border-sand px-2.5 py-1.5 text-[12px] tabular-nums"
                      />
                    </div>
                    <input
                      type="text"
                      value={edLocationName}
                      onChange={(e) => setEdLocationName(e.target.value)}
                      placeholder="Ubicación exacta"
                      className="w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
                    />
                    <div className="flex items-center gap-2.5">
                      <img
                        src={edCoverUrl || activeEvent.coverImageUrl}
                        alt="Portada"
                        className="w-16 h-11 rounded-xl object-cover border border-sand shrink-0"
                      />
                      <label className="flex-1 py-2 px-3 rounded-xl bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
                        <Camera className="w-3.5 h-3.5 text-terracotta" />
                        <span>Cambiar foto (galería móvil)</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(ev) => {
                            const f = ev.target.files?.[0];
                            if (f) compressEventPhoto(f, setEdCoverUrl);
                          }}
                        />
                      </label>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        upsertEvent({
                          ...activeEvent,
                          title: edTitle.trim() || activeEvent.title,
                          coverImageUrl: edCoverUrl || activeEvent.coverImageUrl,
                          startDate: edStartDate || activeEvent.startDate,
                          endDate: edEndDate || edStartDate || activeEvent.endDate,
                          startTime: edStartTime || activeEvent.startTime,
                          endTime: edEndTime || activeEvent.endTime,
                          accountingMonth: (edStartDate || activeEvent.startDate).slice(0, 7),
                          location: {
                            ...activeEvent.location,
                            exactName: edLocationName.trim() || activeEvent.location.exactName,
                          },
                        });
                        toast('Datos, foto y fechas del evento actualizados.', 'success');
                      }}
                      className="w-full py-2.5 rounded-full bg-ink-obsidian text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
                    >
                      Guardar cambios del evento
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      duplicateEvent(activeEvent.id);
                      setActiveEventId(null);
                    }}
                    className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[12px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
                  >
                    <Copy className="w-3.5 h-3.5 text-terracotta" />
                    <span>Duplicar como nueva edición</span>
                  </button>
                </div>
              )}
            </div>
          );
        })()}
      </BottomSheet>

      {/* New Event Creation Sheet */}
      <BottomSheet
        open={newEvtOpen}
        onClose={() => setNewEvtOpen(false)}
        title="Nuevo evento o retiro"
        subtitle="Se publicará en la agenda y podrás configurar gastos y Canva"
      >
        <form onSubmit={handleCreateEvent} className="space-y-3">
          <select
            value={neKind}
            onChange={(e) => {
              const k = e.target.value as typeof neKind;
              setNeKind(k);
              setNePrice(k === 'RETREAT' ? '260' : k === 'ARTE_Y_ASANA' ? '45' : k === 'SUNDAY_GALLECS' ? '15' : '18');
              setNeDeposit(k === 'RETREAT' ? '80' : k === 'ARTE_Y_ASANA' ? '15' : '0');
              if (k === 'SUNDAY_INDOOR' || k === 'SUNDAY_GALLECS') {
                setNeDate((d) => nearestSunday(d));
              }
            }}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          >
            <option value="SUNDAY_INDOOR">Domingo en Sala (7–14 px)</option>
            <option value="SUNDAY_GALLECS">Domingo en Gallecs (mín. 7 px)</option>
            <option value="RETREAT">Retiro de Yoga</option>
            <option value="ARTE_Y_ASANA">Taller Arte y Asana</option>
          </select>
          <input
            required
            type="text"
            value={neTitle}
            onChange={(e) => setNeTitle(e.target.value)}
            placeholder="Título del evento"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="text-[10px] text-ink-stone">Fecha ({formatWeekdayLong(neDate)})</span>
              <input
                type="date"
                value={neDate}
                onChange={(e) => setNeDate(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
            <label className="block">
              <span className="text-[10px] text-ink-stone">Precio (€)</span>
              <input
                type="number"
                min={0}
                value={nePrice}
                onChange={(e) => setNePrice(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
          </div>
          {(neKind === 'SUNDAY_INDOOR' || neKind === 'SUNDAY_GALLECS') && neDate && !isSunday(neDate) && (
            <div className="p-2.5 rounded-xl bg-ochre-soft border border-ochre/35 flex items-center justify-between gap-2">
              <span className="text-[10.5px] text-ochre-deep font-medium">
                Esta fecha cae en {formatWeekdayLong(neDate)}, no en domingo.
              </span>
              <button
                type="button"
                onClick={() => setNeDate(nearestSunday(neDate))}
                className="px-2.5 py-1 rounded-full bg-ochre text-linen-ivory text-[10px] font-semibold shrink-0"
              >
                Ajustar a domingo
              </button>
            </div>
          )}
          {(neKind === 'RETREAT' || neKind === 'ARTE_Y_ASANA') && (
            <label className="block">
              <span className="text-[10px] text-ink-stone">Paga y señal (€)</span>
              <input
                type="number"
                min={0}
                value={neDeposit}
                onChange={(e) => setNeDeposit(e.target.value)}
                className="mt-0.5 w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px] tabular-nums"
              />
            </label>
          )}
          <input
            type="text"
            value={neLocation}
            onChange={(e) => setNeLocation(e.target.value)}
            placeholder="Ubicación (ej. Espai Shaleta / Gallecs / Masía)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <div className="flex items-center gap-2.5">
            {neCoverUrl ? (
              <img
                src={neCoverUrl}
                alt="Vista previa"
                className="w-16 h-11 rounded-xl object-cover border border-sand shrink-0"
              />
            ) : (
              <div className="w-16 h-11 rounded-xl bg-travertine border border-sand flex items-center justify-center text-[10px] text-ink-stone shrink-0">
                Auto
              </div>
            )}
            <label className="flex-1 py-2.5 px-3 rounded-xl bg-linen-ivory border border-sand text-[12px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
              <Camera className="w-4 h-4 text-terracotta" />
              <span>{neCoverUrl ? 'Cambiar foto elegida' : 'Subir foto propia (casa / evento)'}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(ev) => {
                  const f = ev.target.files?.[0];
                  if (f) compressEventPhoto(f, setNeCoverUrl);
                }}
              />
            </label>
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold active:scale-[0.98]"
          >
            Crear evento
          </button>
        </form>
      </BottomSheet>

      {/* Sunday Cancel Confirmation Sheet */}
      <BottomSheet
        open={Boolean(sundayCancelTarget)}
        onClose={() => setSundayCancelTarget(null)}
        title="Cancelar sesión de domingo"
        subtitle={sundayCancelTarget?.title}
      >
        <div className="space-y-3">
          <p className="text-[12px] text-ink-earth leading-relaxed">
            Elige cómo resolver las plazas ya abonadas por lluvia o falta de quórum mínimo (7 px):
          </p>
          <button
            type="button"
            onClick={() => {
              if (sundayCancelTarget) cancelSundayEventAdmin(sundayCancelTarget.id, 'VOUCHER');
              setSundayCancelTarget(null);
            }}
            className="w-full py-3 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y emitir bono próximo domingo
          </button>
          <button
            type="button"
            onClick={() => {
              if (sundayCancelTarget) cancelSundayEventAdmin(sundayCancelTarget.id, 'REFUND');
              setSundayCancelTarget(null);
            }}
            className="w-full py-3 rounded-full bg-clay text-linen-ivory text-[13px] font-semibold"
          >
            Cancelar y registrar reembolso
          </button>
        </div>
      </BottomSheet>

      {/* New Retreat House Sheet */}
      <BottomSheet open={houseSheetOpen} onClose={() => setHouseSheetOpen(false)} title="Nueva casa rural">
        <form onSubmit={handleSaveHouse} className="space-y-3">
          <input required type="text" value={hName} onChange={(e) => setHName(e.target.value)} placeholder="Nombre de la masía / casa" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <input type="text" value={hRegion} onChange={(e) => setHRegion(e.target.value)} placeholder="Comarca / población" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <div className="grid grid-cols-2 p-1 rounded-xl bg-travertine border border-sand">
            {(['WHOLE_HOUSE', 'PER_PERSON'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setHModel(m)}
                className={`py-2 rounded-lg text-[11px] font-semibold ${
                  hModel === m ? 'bg-linen-ivory text-ink-obsidian shadow-sm' : 'text-ink-stone'
                }`}
              >
                {m === 'WHOLE_HOUSE' ? 'Casa entera' : 'Por persona'}
              </button>
            ))}
          </div>
          {hModel === 'WHOLE_HOUSE' ? (
            <input type="number" value={hTotal} onChange={(e) => setHTotal(e.target.value)} placeholder="Precio casa entera (€)" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums" />
          ) : (
            <div className="space-y-2">
              <input type="number" value={hPerPax} onChange={(e) => setHPerPax(e.target.value)} placeholder="Precio / persona / noche (€)" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums" />
              <label className="flex items-center gap-2 text-[12px] text-ink-earth">
                <input type="checkbox" checked={hOrgPays} onChange={(e) => setHOrgPays(e.target.checked)} />
                <span>Las organizadoras también pagan por persona</span>
              </label>
            </div>
          )}
          <input type="number" value={hCap} onChange={(e) => setHCap(e.target.value)} placeholder="Capacidad máxima" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px] tabular-nums" />
          <button type="submit" className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold">
            Guardar en catálogo
          </button>
        </form>
      </BottomSheet>

      {/* Transfer Sunday Spot Modal */}
      <BottomSheet
        open={Boolean(transferModal)}
        onClose={() => setTransferModal(null)}
        title="Ceder plaza pagada"
        subtitle={`De ${transferModal?.fromName ?? ''} a una amiga (sin doble cobro)`}
      >
        <div className="space-y-3">
          <input type="text" value={trName} onChange={(e) => setTrName(e.target.value)} placeholder="Nombre de la nueva asistente" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <input type="tel" value={trPhone} onChange={(e) => setTrPhone(e.target.value)} placeholder="Teléfono (+34...)" className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]" />
          <button
            type="button"
            disabled={!trName.trim()}
            onClick={() => {
              if (transferModal) {
                transferSundaySpotAdmin(transferModal.eventId, transferModal.pid, trName.trim(), trPhone.trim());
              }
              setTrName('');
              setTransferModal(null);
            }}
            className="w-full py-3 rounded-full bg-eucalyptus text-linen-ivory text-[13px] font-semibold disabled:opacity-40"
          >
            Confirmar cesión
          </button>
        </div>
      </BottomSheet>
    </div>
  );
};
