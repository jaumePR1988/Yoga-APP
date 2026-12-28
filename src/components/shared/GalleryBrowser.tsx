import React, { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import type { GalleryItem } from '../../types/domain';

interface GalleryBrowserProps {
  items: GalleryItem[];
  subtitle?: string;
}

type GalleryFilter = 'ALL' | GalleryItem['category'];

export const GalleryBrowser: React.FC<GalleryBrowserProps> = ({ items, subtitle }) => {
  const { t, pick } = useI18n();
  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('ALL');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const publishedItems = useMemo(
    () => items.filter((g) => g.published).sort((a, b) => a.sortOrder - b.sortOrder),
    [items]
  );

  const filteredGallery = useMemo(
    () =>
      galleryFilter === 'ALL'
        ? publishedItems
        : publishedItems.filter((g) => g.category === galleryFilter),
    [publishedItems, galleryFilter]
  );

  const activeItem = lightboxIdx !== null ? filteredGallery[lightboxIdx] : null;

  const filters: { id: GalleryFilter; label: string }[] = [
    { id: 'ALL', label: t.common.all },
    { id: 'SHALETA', label: 'Shaleta' },
    { id: 'SUNDAY_INDOOR', label: 'Dom. Sala' },
    { id: 'SUNDAY_GALLECS', label: 'Gallecs' },
    { id: 'RETREAT', label: 'Retiros' },
    { id: 'ARTE_Y_ASANA', label: 'Arte y Asana' },
    { id: 'PRIVATE', label: 'Privados' },
  ];

  return (
    <>
      <div>
        <h1 className="font-serif text-[29px] leading-tight text-ink-obsidian">Galería</h1>
        <p className="text-[12px] text-ink-stone mt-0.5">
          {subtitle ?? 'Imágenes de nuestras clases en sala, Gallecs, retiros y talleres creativos.'}
        </p>
      </div>

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4 pb-1">
        {filters.map((f) => (
          <button
            key={f.id}
            type="button"
            onClick={() => {
              setGalleryFilter(f.id);
              setLightboxIdx(null);
            }}
            className={`shrink-0 px-3.5 py-2 rounded-full text-[11px] font-semibold border transition-colors ${
              galleryFilter === f.id
                ? 'bg-ink-obsidian text-linen-ivory border-ink-obsidian'
                : 'bg-linen-ivory text-ink-earth border-sand'
            }`}
          >
            {f.label}
          </button>
        ))}
      </div>

      {filteredGallery.length === 0 ? (
        <div className="p-6 rounded-3xl bg-linen-ivory border border-sand text-center space-y-2">
          <p className="text-[12px] text-ink-stone">No hay fotografías en esta categoría todavía.</p>
          <button
            type="button"
            onClick={() => setGalleryFilter('ALL')}
            className="px-4 py-1.5 rounded-full bg-travertine border border-sand text-[11px] font-semibold text-ink-obsidian"
          >
            Ver toda la galería
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-3">
          {filteredGallery.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setLightboxIdx(idx)}
              className="text-left bg-linen-ivory rounded-2xl border border-sand overflow-hidden shadow-card active:scale-95 transition-transform"
            >
              <img src={item.imageUrl} alt={pick(item.title)} className="w-full aspect-[4/5] object-cover" />
              <div className="p-2.5">
                <p className="text-[12px] font-semibold text-ink-obsidian truncate">{pick(item.title)}</p>
                <p className="text-[10px] text-ink-stone line-clamp-1">{pick(item.caption)}</p>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Fullscreen swipeable Lightbox */}
      <AnimatePresence>
        {activeItem && lightboxIdx !== null && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onTouchStart={(e) => {
              touchStartX.current = e.touches[0].clientX;
            }}
            onTouchEnd={(e) => {
              if (touchStartX.current === null) return;
              const delta = e.changedTouches[0].clientX - touchStartX.current;
              touchStartX.current = null;
              if (Math.abs(delta) < 42) return;
              if (delta < 0) {
                setLightboxIdx((lightboxIdx + 1) % filteredGallery.length);
              } else {
                setLightboxIdx((lightboxIdx - 1 + filteredGallery.length) % filteredGallery.length);
              }
            }}
            className="fixed inset-0 z-[80] bg-ink-obsidian/95 flex flex-col justify-between p-5 text-linen-ivory"
          >
            <div className="w-full max-w-md mx-auto flex-1 flex flex-col justify-between min-h-0">
              <div className="flex items-center justify-between pt-2">
                <span className="text-[11px] uppercase tracking-wider opacity-75 tabular-nums">
                  {lightboxIdx + 1} / {filteredGallery.length}
                </span>
                <button
                  type="button"
                  onClick={() => setLightboxIdx(null)}
                  aria-label="Cerrar foto"
                  className="w-10 h-10 rounded-full bg-linen-ivory/15 flex items-center justify-center active:scale-95"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>

              <img
                src={activeItem.imageUrl}
                alt={pick(activeItem.title)}
                className="w-full max-h-[60vh] object-contain rounded-2xl my-auto"
              />

              <div className="space-y-3 pb-3 text-center">
                <div>
                  <h3 className="font-serif text-[24px] leading-tight">{pick(activeItem.title)}</h3>
                  <p className="text-[12px] opacity-80 mt-1">{pick(activeItem.caption)}</p>
                </div>
                <div className="flex justify-center gap-4">
                  <button
                    type="button"
                    onClick={() =>
                      setLightboxIdx((lightboxIdx - 1 + filteredGallery.length) % filteredGallery.length)
                    }
                    aria-label="Anterior"
                    className="w-11 h-11 rounded-full bg-linen-ivory/15 flex items-center justify-center active:scale-95"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setLightboxIdx((lightboxIdx + 1) % filteredGallery.length)}
                    aria-label="Siguiente"
                    className="w-11 h-11 rounded-full bg-linen-ivory/15 flex items-center justify-center active:scale-95"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
};
