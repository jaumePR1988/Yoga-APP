import React, { useEffect, useMemo, useState } from 'react';
import {
  CalendarPlus,
  Camera,
  Cloud,
  Download,
  FileText,
  Image as ImageIcon,
  LogOut,
  Plus,
  ShieldCheck,
  Trash2,
  Upload,
} from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';
import { useI18n } from '../../i18n/I18nContext';
import { signOutUser } from '../../firebase/auth';
import type { GalleryItem, StudentRecord } from '../../types/domain';
import { AnnualCalendarGrid } from '../../components/shared/AnnualCalendarGrid';
import { BottomSheet } from '../../components/shell/BottomSheet';

interface AdminStudioViewProps {
  onOpenAccess: () => void;
}

const PRESET_GALLERY_IMAGES = [
  { label: 'Sala Shaleta', url: '/images/hero-shaleta.jpg' },
  { label: 'Práctica tarde', url: '/images/shaleta-evening.jpg' },
  { label: 'Domingo Sala', url: '/images/sunday-sala.jpg' },
  { label: 'Gallecs', url: '/images/gallecs-outdoor.jpg' },
  { label: 'Retiro Masía', url: '/images/retreat-masia.jpg' },
  { label: 'Arte y Asana', url: '/images/arte-y-asana.jpg' },
];

const ROLE_LABEL: Record<StudentRecord['role'], string> = {
  STUDENT: 'Miembro',
  COACH: 'Coach puntual',
  COFOUNDER: 'Cofundadora Arte y Asana',
  ADMIN: 'Directora',
};

const ROLE_BADGE_CLASS: Record<StudentRecord['role'], string> = {
  STUDENT: 'bg-travertine text-ink-earth',
  COACH: 'bg-eucalyptus-soft text-eucalyptus-deep',
  COFOUNDER: 'bg-terracotta-soft text-terracotta-dark',
  ADMIN: 'bg-ink-obsidian text-linen-ivory',
};

export const AdminStudioView: React.FC<AdminStudioViewProps> = ({ onOpenAccess }) => {
  const {
    state,
    updateStudioSettings,
    toggleHolidayDate,
    generateYearSessions,
    setUserRoleAdmin,
    upsertGalleryItem,
    deleteGalleryItem,
    syncSeedToCloud,
    authUser,
    firestoreSynced,
    toast,
  } = useAppState();
  const { lang, setLang, pick } = useI18n();

  const [wa, setWa] = useState(state.settings.whatsappContactE164);
  const [bizum, setBizum] = useState(state.settings.bizumPhone);
  const [iban, setIban] = useState(state.settings.bankIban);
  const [addr, setAddr] = useState(state.settings.studioLocation.address);
  const [p1, setP1] = useState(String(state.settings.pricing.plan1DayCents / 100));
  const [p2, setP2] = useState(String(state.settings.pricing.plan2DaysCents / 100));
  const [pDrop, setPDrop] = useState(String(state.settings.pricing.dropInCents / 100));
  const [calYear, setCalYear] = useState<number>(
    () => state.settings.calendarYear || new Date().getFullYear()
  );

  const [addPhotoOpen, setAddPhotoOpen] = useState(false);
  const [photoTitle, setPhotoTitle] = useState('');
  const [photoCaption, setPhotoCaption] = useState('');
  const [photoCategory, setPhotoCategory] = useState<GalleryItem['category']>('SHALETA');
  const [photoUrl, setPhotoUrl] = useState('/images/hero-shaleta.jpg');

  const assignedRoleUsers = useMemo(
    () =>
      state.students.filter(
        (s) => s.role === 'COACH' || s.role === 'COFOUNDER' || s.role === 'ADMIN'
      ),
    [state.students]
  );

  const compressGalleryPhoto = (file: File, onDone: (dataUrl: string) => void) => {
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

  const handleUploadMaterialImage = (file: File) => {
    compressGalleryPhoto(file, (dataUrl) => {
      updateStudioSettings({
        ...state.settings,
        materialImageUrl: dataUrl,
      });
      toast('Imagen de material necesario actualizada.', 'success');
    });
  };

  const handleUploadMaterialPdf = (file: File) => {
    if (file.size > 900 * 1024) {
      toast('El PDF supera 900 KB; usa un archivo más ligero para guardarlo en la nube.', 'warning');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      updateStudioSettings({
        ...state.settings,
        materialPdfUrl: dataUrl,
      });
      toast('PDF de material necesario actualizado.', 'success');
    };
    reader.readAsDataURL(file);
  };

  useEffect(() => {
    setWa(state.settings.whatsappContactE164);
    setBizum(state.settings.bizumPhone);
    setIban(state.settings.bankIban);
    setAddr(state.settings.studioLocation.address);
    setP1(String(state.settings.pricing.plan1DayCents / 100));
    setP2(String(state.settings.pricing.plan2DaysCents / 100));
    setPDrop(String(state.settings.pricing.dropInCents / 100));
    if (state.settings.calendarYear) {
      setCalYear(state.settings.calendarYear);
    }
  }, [state.settings]);

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault();
    updateStudioSettings({
      ...state.settings,
      whatsappContactE164: wa.trim(),
      bizumPhone: bizum.trim(),
      bankIban: iban.trim(),
      studioLocation: {
        ...state.settings.studioLocation,
        address: addr.trim(),
      },
      pricing: {
        plan1DayCents: Math.max(100, Math.round((Number(p1) || 30) * 100)),
        plan2DaysCents: Math.max(100, Math.round((Number(p2) || 50) * 100)),
        dropInCents: Math.max(100, Math.round((Number(pDrop) || 10) * 100)),
      },
    });
  };

  const handleAddPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!photoTitle.trim() || !photoUrl.trim()) return;
    upsertGalleryItem({
      id: `gal-${Date.now()}`,
      title: { es: photoTitle.trim(), ca: photoTitle.trim() },
      caption: {
        es: photoCaption.trim() || 'Momento en Shaleta.',
        ca: photoCaption.trim() || 'Moment a Shaleta.',
      },
      category: photoCategory,
      imageUrl: photoUrl.trim(),
      published: true,
      sortOrder: state.gallery.length + 1,
    });
    setPhotoTitle('');
    setPhotoCaption('');
    setAddPhotoOpen(false);
  };

  return (
    <div className="space-y-4">
      <form
        onSubmit={handleSave}
        className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3"
      >
        <h3 className="font-serif text-[21px] text-ink-obsidian">Datos y tarifas de Shaleta</h3>
        <div className="grid grid-cols-3 gap-2">
          <label className="block">
            <span className="text-[10px] text-ink-stone">1 día (€)</span>
            <input
              type="number"
              min={1}
              value={p1}
              onChange={(e) => setP1(e.target.value)}
              className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2 text-[12px] tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-ink-stone">2 días (€)</span>
            <input
              type="number"
              min={1}
              value={p2}
              onChange={(e) => setP2(e.target.value)}
              className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2 text-[12px] tabular-nums"
            />
          </label>
          <label className="block">
            <span className="text-[10px] text-ink-stone">Suelta (€)</span>
            <input
              type="number"
              min={1}
              value={pDrop}
              onChange={(e) => setPDrop(e.target.value)}
              className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-2.5 py-2 text-[12px] tabular-nums"
            />
          </label>
        </div>
        <label className="block">
          <span className="text-[11px] text-ink-stone">Teléfono WhatsApp (+34...)</span>
          <input
            type="tel"
            value={wa}
            onChange={(e) => setWa(e.target.value)}
            className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-ink-stone">
            Teléfono Bizum (Retiros, Domingos y Arte y Asana)
          </span>
          <input
            type="text"
            value={bizum}
            onChange={(e) => setBizum(e.target.value)}
            className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-ink-stone">
            IBAN transferencia (Retiros, Domingos y Arte y Asana)
          </span>
          <input
            type="text"
            value={iban}
            onChange={(e) => setIban(e.target.value)}
            className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
          />
        </label>
        <label className="block">
          <span className="text-[11px] text-ink-stone">Dirección estudio</span>
          <input
            type="text"
            value={addr}
            onChange={(e) => setAddr(e.target.value)}
            className="mt-1 w-full rounded-xl bg-linen-canvas border border-sand px-3 py-2 text-[12px]"
          />
        </label>
        <button
          type="submit"
          className="w-full py-2.5 rounded-full bg-terracotta text-linen-ivory text-[12px] font-semibold active:scale-[0.98]"
        >
          Guardar ajustes
        </button>
      </form>

      {/* Interactive Annual Calendar (replaces static closure pills) */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2 px-0.5">
          <div>
            <h3 className="font-serif text-[20px] text-ink-obsidian">
              Calendario y festivos ({calYear})
            </h3>
            <p className="text-[10px] text-ink-stone">
              {state.settings.closures.length} días marcados sin clase · toca M/J para activar o quitar festivo
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => generateYearSessions(calYear)}
          className="w-full py-2.5 rounded-full bg-travertine border border-sand text-ink-obsidian text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 active:scale-[0.98]"
        >
          <CalendarPlus className="w-3.5 h-3.5 text-terracotta" />
          <span>Generar clases del año {calYear}</span>
        </button>
        <AnnualCalendarGrid
          year={calYear}
          onYearChange={setCalYear}
          closures={state.settings.closures}
          sessions={state.sessions}
          events={state.events}
          editable
          onToggleHoliday={toggleHolidayDate}
          lang={lang}
        />
      </div>

      {/* Material Necesario (Curso 2026-2027) */}
      <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h3 className="font-serif text-[20px] text-ink-obsidian">
              Material Necesario (Curso 2026–2027)
            </h3>
            <p className="text-[11px] text-ink-stone">
              Visible para alumnado y visitantes en la ficha del estudio
            </p>
          </div>
          <a
            href={state.settings.materialPdfUrl}
            download="material-shaleta-2026-2027.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 rounded-full bg-eucalyptus text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 active:scale-95"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Descargar PDF</span>
          </a>
        </div>

        <div className="rounded-2xl overflow-hidden border border-sand bg-linen-canvas">
          <img
            src={state.settings.materialImageUrl}
            alt="Material necesario Shaleta 2026-2027"
            className="w-full max-h-64 object-contain bg-linen-logo"
          />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <label className="py-2.5 px-3 rounded-xl bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
            <ImageIcon className="w-3.5 h-3.5 text-terracotta" />
            <span>Reemplazar imagen</span>
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) handleUploadMaterialImage(f);
                ev.target.value = '';
              }}
            />
          </label>
          <label className="py-2.5 px-3 rounded-xl bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
            <Upload className="w-3.5 h-3.5 text-eucalyptus-deep" />
            <span>Reemplazar PDF</span>
            <input
              type="file"
              accept="application/pdf"
              className="hidden"
              onChange={(ev) => {
                const f = ev.target.files?.[0];
                if (f) handleUploadMaterialPdf(f);
                ev.target.value = '';
              }}
            />
          </label>
        </div>
        <p className="text-[10px] text-ink-stone inline-flex items-center gap-1">
          <FileText className="w-3 h-3" />
          <span>
            {state.settings.materialPdfUrl.startsWith('data:')
              ? 'PDF personalizado subido desde dispositivo'
              : state.settings.materialPdfUrl}
          </span>
        </p>
      </div>

      {/* Assigned Roles (Coach & Cofounder) */}
      <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-terracotta" />
          <div>
            <h3 className="font-serif text-[20px] leading-tight text-ink-obsidian">
              Roles asignados (Coach y Cofundadora)
            </h3>
            <p className="text-[10px] text-ink-stone">
              Puedes asignar más roles desde la ficha de cada persona en Shaleta
            </p>
          </div>
        </div>
        <div className="space-y-2">
          {assignedRoleUsers.length === 0 ? (
            <p className="text-[12px] text-ink-stone">Sin roles especiales asignados.</p>
          ) : (
            assignedRoleUsers.map((u) => {
              const isFounder = u.id === 'admin-laura';
              return (
                <div
                  key={u.id}
                  className="p-3 rounded-xl bg-linen-canvas border border-sand/80 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[13px] font-semibold text-ink-obsidian truncate">
                        {u.fullName}
                      </p>
                      <p className="text-[10px] text-ink-stone truncate">{u.email}</p>
                    </div>
                    <span
                      className={`px-2 py-0.5 rounded-full text-[10px] font-bold shrink-0 ${ROLE_BADGE_CLASS[u.role]}`}
                    >
                      {ROLE_LABEL[u.role]}
                    </span>
                  </div>
                  {!isFounder && (
                    <div className="flex items-center gap-2">
                      <select
                        value={u.role}
                        onChange={(e) =>
                          setUserRoleAdmin(u.id, e.target.value as StudentRecord['role'])
                        }
                        aria-label={`Cambiar rol de ${u.fullName}`}
                        className="flex-1 rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[11px]"
                      >
                        <option value="STUDENT">Miembro</option>
                        <option value="COACH">Coach puntual</option>
                        <option value="COFOUNDER">Cofundadora Arte y Asana</option>
                        <option value="ADMIN">Directora</option>
                      </select>
                      <button
                        type="button"
                        onClick={() => setUserRoleAdmin(u.id, 'STUDENT')}
                        className="px-2.5 py-1.5 rounded-full border border-sand bg-linen-ivory text-[10px] font-semibold text-ink-stone shrink-0"
                      >
                        Pasar a Miembro
                      </button>
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Editable Normativa del estudio */}
      <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="font-serif text-[20px] text-ink-obsidian">Normativa del estudio</h3>
          <button
            type="button"
            onClick={() =>
              updateStudioSettings({
                ...state.settings,
                normativaSections: [
                  ...state.settings.normativaSections,
                  {
                    id: `norm-${Date.now()}`,
                    title: { es: 'Nueva norma', ca: 'Nova norma' },
                    body: {
                      es: 'Escribe aquí el detalle de la norma.',
                      ca: 'Escriu aquí el detall de la norma.',
                    },
                  },
                ],
              })
            }
            className="px-2.5 py-1 rounded-full bg-travertine border border-sand text-[10px] font-semibold text-ink-obsidian"
          >
            + Apartado
          </button>
        </div>
        <div className="space-y-2.5">
          {state.settings.normativaSections.map((sec) => (
            <div
              key={sec.id}
              className="p-3 rounded-xl bg-linen-canvas border border-sand/80 space-y-1.5"
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={sec.title[lang]}
                  onChange={(e) =>
                    updateStudioSettings({
                      ...state.settings,
                      normativaSections: state.settings.normativaSections.map((x) =>
                        x.id === sec.id
                          ? { ...x, title: { ...x.title, [lang]: e.target.value } }
                          : x
                      ),
                    })
                  }
                  className="flex-1 rounded-lg bg-linen-ivory border border-sand px-2.5 py-1 text-[12px] font-semibold text-ink-obsidian"
                />
                <button
                  type="button"
                  onClick={() =>
                    updateStudioSettings({
                      ...state.settings,
                      normativaSections: state.settings.normativaSections.filter(
                        (x) => x.id !== sec.id
                      ),
                    })
                  }
                  aria-label="Eliminar apartado"
                  className="p-1 text-ink-stone hover:text-clay"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <textarea
                rows={2}
                value={sec.body[lang]}
                onChange={(e) =>
                  updateStudioSettings({
                    ...state.settings,
                    normativaSections: state.settings.normativaSections.map((x) =>
                      x.id === sec.id
                        ? { ...x, body: { ...x.body, [lang]: e.target.value } }
                        : x
                    ),
                  })
                }
                className="w-full rounded-lg bg-linen-ivory border border-sand px-2.5 py-1.5 text-[11px] text-ink-earth leading-snug"
              />
            </div>
          ))}
        </div>
      </div>

      {/* Gallery curation */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h3 className="font-serif text-[21px] text-ink-obsidian">
            Galería ({state.gallery.length})
          </h3>
          <button
            type="button"
            onClick={() => setAddPhotoOpen(true)}
            className="px-3 py-1.5 rounded-full bg-ink-obsidian text-linen-ivory text-[11px] font-semibold inline-flex items-center gap-1 active:scale-95"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Añadir foto</span>
          </button>
        </div>
        <div className="grid grid-cols-2 gap-2.5">
          {state.gallery.map((g) => (
            <div
              key={g.id}
              className="relative rounded-2xl overflow-hidden border border-sand bg-linen-ivory"
            >
              <img src={g.imageUrl} alt={pick(g.title)} className="w-full h-24 object-cover" />
              <div className="p-2 flex items-center justify-between gap-1">
                <span className="text-[10px] font-semibold truncate">{pick(g.title)}</span>
                <button
                  type="button"
                  onClick={() => deleteGalleryItem(g.id)}
                  aria-label="Retirar foto"
                  className="text-ink-stone hover:text-clay"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Language + Sync + Switch Profile */}
      <div className="p-4 rounded-2xl bg-linen-ivory border border-sand space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-[12px] font-medium text-ink-earth">Idioma</span>
          <div className="inline-flex p-0.5 rounded-full bg-travertine border border-sand">
            {(['es', 'ca'] as const).map((code) => (
              <button
                key={code}
                type="button"
                onClick={() => setLang(code)}
                className={`px-3 py-1 rounded-full text-[10px] font-bold uppercase ${
                  lang === code ? 'bg-ink-obsidian text-linen-ivory' : 'text-ink-stone'
                }`}
              >
                {code}
              </button>
            ))}
          </div>
        </div>

        <button
          type="button"
          onClick={syncSeedToCloud}
          className="w-full py-2.5 rounded-full bg-eucalyptus-soft border border-eucalyptus/35 text-eucalyptus-deep text-[12px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
        >
          <Cloud className="w-4 h-4" />
          <span>
            {firestoreSynced
              ? 'Sincronizar cambios en la nube'
              : 'Guardar datos iniciales en la nube'}
          </span>
        </button>

        <button
          type="button"
          onClick={async () => {
            if (authUser) await signOutUser();
            onOpenAccess();
          }}
          className="w-full py-2.5 rounded-full border border-sand bg-travertine text-ink-obsidian text-[12px] font-semibold flex items-center justify-center gap-2 active:scale-[0.98]"
        >
          <LogOut className="w-4 h-4" />
          <span>{authUser ? 'Cerrar sesión / Cambiar perfil' : 'Cambiar perfil'}</span>
        </button>
      </div>

      <BottomSheet
        open={addPhotoOpen}
        onClose={() => setAddPhotoOpen(false)}
        title="Añadir fotografía"
        subtitle="Visible en la pestaña Galería (Alumnado y Visitantes)"
      >
        <form onSubmit={handleAddPhoto} className="space-y-3">
          <input
            required
            type="text"
            value={photoTitle}
            onChange={(e) => setPhotoTitle(e.target.value)}
            placeholder="Título (ej. Práctica al atardecer)"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <input
            type="text"
            value={photoCaption}
            onChange={(e) => setPhotoCaption(e.target.value)}
            placeholder="Breve descripción"
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          />
          <select
            value={photoCategory}
            onChange={(e) => setPhotoCategory(e.target.value as GalleryItem['category'])}
            className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2.5 text-[13px]"
          >
            <option value="SHALETA">Shaleta</option>
            <option value="SUNDAY_INDOOR">Domingo en Sala</option>
            <option value="SUNDAY_GALLECS">Gallecs</option>
            <option value="RETREAT">Retiros</option>
            <option value="ARTE_Y_ASANA">Arte y Asana</option>
            <option value="PRIVATE">Privados</option>
          </select>
          <div className="space-y-2">
            <div className="flex items-center gap-2.5">
              <img
                src={photoUrl || '/images/hero-shaleta.jpg'}
                alt="Vista previa"
                className="w-16 h-12 rounded-xl object-cover border border-sand shrink-0"
              />
              <label className="flex-1 py-2.5 px-3 rounded-xl bg-linen-ivory border border-sand text-[12px] font-semibold text-ink-obsidian inline-flex items-center justify-center gap-1.5 cursor-pointer active:scale-95">
                <Camera className="w-4 h-4 text-terracotta" />
                <span>Subir foto desde mi móvil / galería</span>
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(ev) => {
                    const f = ev.target.files?.[0];
                    if (f) compressGalleryPhoto(f, setPhotoUrl);
                  }}
                />
              </label>
            </div>
            <p className="text-[11px] text-ink-stone">
              O elige imagen del estudio o pega una URL
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_GALLERY_IMAGES.map((p) => (
                <button
                  key={p.url}
                  type="button"
                  onClick={() => setPhotoUrl(p.url)}
                  className={`rounded-xl overflow-hidden border text-left ${
                    photoUrl === p.url ? 'border-terracotta ring-1 ring-terracotta' : 'border-sand'
                  }`}
                >
                  <img src={p.url} alt={p.label} className="w-full h-12 object-cover" />
                  <p className="text-[9px] px-1.5 py-0.5 truncate bg-linen-ivory">{p.label}</p>
                </button>
              ))}
            </div>
            <input
              type="text"
              value={photoUrl}
              onChange={(e) => setPhotoUrl(e.target.value)}
              placeholder="https://... o /images/..."
              className="w-full rounded-xl bg-linen-ivory border border-sand px-3 py-2 text-[12px]"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-full bg-terracotta text-linen-ivory text-[13px] font-semibold"
          >
            Publicar en galería
          </button>
        </form>
      </BottomSheet>
    </div>
  );
};
