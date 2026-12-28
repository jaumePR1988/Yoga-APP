import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';

interface BottomSheetProps {
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  children: React.ReactNode;
  maxHeightClass?: string;
}

/**
 * Mobile-contained iOS Bottom Sheet (absolute inside phone frame, never escaping viewport).
 */
export const BottomSheet: React.FC<BottomSheetProps> = ({
  open,
  onClose,
  title,
  subtitle,
  children,
  maxHeightClass = 'max-h-[86%]',
}) => {
  return (
    <AnimatePresence>
      {open && (
        <div className="absolute inset-0 z-50 flex items-end justify-center">
          <motion.button
            type="button"
            aria-label="Cerrar panel"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="absolute inset-0 bg-ink-obsidian/35 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 360, damping: 36 }}
            className={`relative z-10 w-full ${maxHeightClass} bg-linen-canvas rounded-t-[28px] border-t border-sand shadow-float flex flex-col overflow-hidden`}
          >
            <div className="flex justify-center pt-2.5 pb-1 shrink-0">
              <span className="w-10 h-1 rounded-full bg-sand" />
            </div>
            {(title || subtitle) && (
              <div className="flex items-start justify-between gap-3 px-5 pb-3 pt-1 border-b border-sand/60 shrink-0">
                <div className="min-w-0">
                  {title && (
                    <h3 className="font-serif text-[23px] leading-tight text-ink-obsidian font-medium">
                      {title}
                    </h3>
                  )}
                  {subtitle && (
                    <p className="text-[12px] text-ink-stone mt-0.5 leading-snug">{subtitle}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Cerrar"
                  className="w-9 h-9 rounded-full bg-travertine border border-sand flex items-center justify-center text-ink-earth active:scale-95 shrink-0"
                >
                  <X className="w-4 h-4" strokeWidth={1.6} />
                </button>
              </div>
            )}
            <div className="overflow-y-auto no-scrollbar px-5 py-4 pb-8">{children}</div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
};
