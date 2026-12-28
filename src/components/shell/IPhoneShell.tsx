import React, { useEffect, useState } from 'react';
import { Maximize2, Minimize2, Signal, Wifi } from 'lucide-react';
import { useYogaAudio } from '../../audio/AudioContext';

interface IPhoneShellProps {
  children: React.ReactNode;
}

/**
 * Pure immersive mobile-first shell:
 * - Desktop (>= 768px): Centered iPhone 16 Pro Natural Titanium showcase with ZERO top role bars.
 * - Mobile (< 768px): Full-bleed 100dvh native iOS/Android PWA without any developer overlay.
 */
export const IPhoneShell: React.FC<IPhoneShellProps> = ({ children }) => {
  const { playing, volume, setSheetOpen } = useYogaAudio();
  const [fullscreen, setFullscreen] = useState(false);
  const [clock, setClock] = useState('09:41');

  useEffect(() => {
    const updateClock = () => {
      const now = new Date();
      setClock(
        `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`
      );
    };
    updateClock();
    const timer = window.setInterval(updateClock, 30000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="relative min-h-[100dvh] w-full studio-backdrop flex flex-col items-center justify-center md:px-6 md:py-5">
      {/* Subtle corner expand button on desktop backdrop only */}
      <button
        type="button"
        onClick={() => setFullscreen((v) => !v)}
        aria-label={fullscreen ? 'Ver con marco iPhone' : 'Vista ampliada'}
        className="hidden md:flex fixed top-5 right-5 w-10 h-10 rounded-full bg-linen-ivory/75 backdrop-blur border border-sand shadow-card items-center justify-center text-ink-earth hover:text-ink-obsidian transition-colors z-40"
      >
        {fullscreen ? <Minimize2 className="w-4 h-4" strokeWidth={1.6} /> : <Maximize2 className="w-4 h-4" strokeWidth={1.6} />}
      </button>

      {/* Phone container: full-bleed native on mobile (<768px), realistic iPhone 16 Pro on desktop */}
      <div
        className={`relative w-full h-[100dvh] md:h-auto transition-all duration-300 ${
          fullscreen
            ? 'md:w-[430px] md:h-[min(900px,calc(100vh-40px))] md:rounded-[38px] md:border md:border-sand md:shadow-float overflow-hidden'
            : 'md:w-[417px] md:p-[12px] md:rounded-[56px] md:iphone-bezel'
        }`}
      >
        {/* Side hardware buttons on desktop titanium frame */}
        {!fullscreen && (
          <>
            <span className="hidden md:block absolute -left-[3px] top-[120px] w-[3px] h-7 rounded-l bg-[#8e887c]" />
            <span className="hidden md:block absolute -left-[3px] top-[168px] w-[3px] h-12 rounded-l bg-[#8e887c]" />
            <span className="hidden md:block absolute -left-[3px] top-[226px] w-[3px] h-12 rounded-l bg-[#8e887c]" />
            <span className="hidden md:block absolute -right-[3px] top-[185px] w-[3px] h-16 rounded-r bg-[#8e887c]" />
          </>
        )}

        {/* Inner iPhone Screen (393x852 iPhone 16 Pro proportions) */}
        <div
          className={`relative w-full h-full bg-linen-canvas linen-grain overflow-hidden flex flex-col ${
            fullscreen
              ? 'md:rounded-[37px]'
              : 'md:w-[393px] md:h-[min(852px,calc(100vh-48px))] md:rounded-[44px] md:ring-[5px] md:ring-[#1e1b18]'
          }`}
        >
          {/* Mobile-native 9:16 bamboo & eucalyptus ambient layer inside the phone screen */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0 opacity-[0.26] bg-cover bg-center"
            style={{ backgroundImage: "url('/images/bg-zen-mobile.jpg')" }}
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 z-0"
            style={{
              background:
                'linear-gradient(180deg, rgba(246,244,236,0.38) 0%, rgba(246,244,236,0.52) 45%, rgba(246,244,236,0.62) 100%)',
            }}
          />

          {/* Realistic iOS Status Bar + Dynamic Island (Desktop bezel mode only) */}
          {!fullscreen && (
            <div className="hidden md:flex items-center justify-between px-6 pt-3 pb-2 shrink-0 bg-transparent relative z-30 select-none">
              <span className="text-[13px] font-semibold tabular-nums text-ink-obsidian w-12">
                {clock}
              </span>
              <button
                type="button"
                onClick={() => setSheetOpen(true)}
                aria-label="Control de música"
                className="h-[28px] min-w-[112px] px-3 rounded-full bg-ink-obsidian flex items-center justify-center gap-2 transition-all active:scale-95"
              >
                {playing && volume > 0 ? (
                  <>
                    <span className="w-2 h-2 rounded-full bg-eucalyptus" />
                    <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                      <span className="w-[2px] h-3 bg-linen-logo rounded-full wave-bar-1" />
                      <span className="w-[2px] h-3 bg-linen-logo rounded-full wave-bar-2" />
                      <span className="w-[2px] h-3 bg-linen-logo rounded-full wave-bar-3" />
                    </span>
                  </>
                ) : (
                  <span className="w-2 h-2 rounded-full bg-ink-earth/60 ml-auto" />
                )}
              </button>
              <div className="flex items-center justify-end gap-1.5 w-12 text-ink-obsidian">
                <Signal className="w-3.5 h-3.5" strokeWidth={2} />
                <Wifi className="w-3.5 h-3.5" strokeWidth={2} />
                <span className="w-5 h-2.5 rounded-[3px] border border-ink-obsidian p-[1px] flex items-center">
                  <span className="w-full h-full rounded-[1px] bg-ink-obsidian" />
                </span>
              </div>
            </div>
          )}

          {/* Main App Viewport */}
          <div className="relative z-10 flex-1 flex flex-col min-h-0 overflow-hidden">
            {children}
          </div>

          {/* Transparent iOS Home Indicator on desktop bezel */}
          {!fullscreen && (
            <div className="hidden md:flex justify-center pb-2 pt-0.5 pointer-events-none shrink-0 bg-transparent absolute bottom-0 left-0 right-0 z-40">
              <span className="w-[128px] h-[4px] rounded-full bg-ink-obsidian/20" />
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
