import React from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { useAppState } from '../../context/AppStateContext';

export const ToastBanner: React.FC = () => {
  const { toastItem } = useAppState();

  return (
    <div className="pointer-events-none absolute top-14 left-4 right-4 z-[80] flex justify-center">
      <AnimatePresence>
        {toastItem && (
          <motion.div
            key={toastItem.id}
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -10, scale: 0.96 }}
            transition={{ duration: 0.24 }}
            className={`px-4 py-2.5 rounded-2xl border shadow-float text-[12px] font-medium flex items-center gap-2 max-w-full ${
              toastItem.tone === 'success'
                ? 'bg-eucalyptus-soft border-eucalyptus/40 text-eucalyptus-deep'
                : toastItem.tone === 'warning'
                  ? 'bg-ochre-soft border-ochre/40 text-ochre-deep'
                  : toastItem.tone === 'alert'
                    ? 'bg-clay-soft border-clay/40 text-clay'
                    : 'bg-linen-ivory border-sand text-ink-obsidian'
            }`}
          >
            {toastItem.tone === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0" />
            ) : toastItem.tone === 'warning' || toastItem.tone === 'alert' ? (
              <AlertCircle className="w-4 h-4 shrink-0" />
            ) : (
              <Info className="w-4 h-4 shrink-0" />
            )}
            <span className="leading-snug">{toastItem.msg}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
