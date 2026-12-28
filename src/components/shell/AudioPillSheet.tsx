import React, { useEffect, useState } from 'react';
import { Pause, Play, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import { useYogaAudio } from '../../audio/AudioContext';
import type { AudioPresetId } from '../../audio/ambientAudioEngine';
import { useI18n } from '../../i18n/I18nContext';
import { BottomSheet } from './BottomSheet';

export const AudioPillButton: React.FC = () => {
  const { playing, setSheetOpen } = useYogaAudio();
  const { t } = useI18n();

  return (
    <button
      type="button"
      onClick={() => setSheetOpen(true)}
      aria-label={t.audio.sheetTitle}
      className={`h-9 px-3 rounded-full border inline-flex items-center gap-2 text-[11px] font-medium transition-all active:scale-95 ${
        playing
          ? 'bg-eucalyptus-soft border-eucalyptus/40 text-eucalyptus-deep'
          : 'bg-linen-ivory/85 border-sand text-ink-earth'
      }`}
    >
      {playing ? (
        <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
          <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-1" />
          <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-2" />
          <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-3" />
        </span>
      ) : (
        <Waves className="w-3.5 h-3.5" strokeWidth={1.6} />
      )}
      <span>{playing ? t.audio.playing : t.audio.sound}</span>
    </button>
  );
};

export const AudioControlSheet: React.FC = () => {
  const { playing, preset, volume, sheetOpen, setSheetOpen, togglePlay, selectPreset, changeVolume } =
    useYogaAudio();
  const { t } = useI18n();
  const [breathActive, setBreathActive] = useState(false);
  const [breathSec, setBreathSec] = useState(0);

  useEffect(() => {
    if (!breathActive || !sheetOpen) return;
    const id = window.setInterval(() => {
      setBreathSec((s) => (s + 1) % 14); // 4s Inhala + 4s Mantén + 6s Exhala = 14s cycle
    }, 1000);
    return () => window.clearInterval(id);
  }, [breathActive, sheetOpen]);

  useEffect(() => {
    if (!sheetOpen) {
      setBreathActive(false);
      setBreathSec(0);
    }
  }, [sheetOpen]);

  const breathPhase =
    breathSec < 4
      ? { label: 'Inhala suave', count: 4 - breathSec }
      : breathSec < 8
        ? { label: 'Mantén en calma', count: 8 - breathSec }
        : { label: 'Exhala despacio', count: 14 - breathSec };

  const presets: AudioPresetId[] = ['bowls', 'gallecs', 'shaleta'];
  const presetBackdrop: Record<AudioPresetId, string> = {
    bowls: '/images/bg-zen-water.jpg',
    gallecs: '/images/bg-zen-bamboo.jpg',
    shaleta: '/images/hero-shaleta.jpg',
  };

  return (
    <BottomSheet
      open={sheetOpen}
      onClose={() => setSheetOpen(false)}
      title={t.audio.sheetTitle}
      subtitle={t.audio.sheetSubtitle}
    >
      <div className="space-y-5">
        {/* Breathing play control over serene zen water / bamboo backdrop */}
        <div className="relative overflow-hidden flex flex-col items-center py-5 rounded-2xl border border-sand/80">
          <img
            src={presetBackdrop[preset]}
            alt=""
            aria-hidden="true"
            className="absolute inset-0 w-full h-full object-cover scale-105 transition-all duration-700"
          />
          <div className="absolute inset-0 bg-linen-ivory/72 backdrop-blur-[1.5px]" />
          <div className="relative z-10 flex items-center justify-center w-24 h-24">
            {(playing || breathActive) && (
              <span className="absolute inset-0 rounded-full bg-eucalyptus-soft/90 border border-eucalyptus/35 animate-breathe" />
            )}
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pausar música' : 'Reproducir música'}
              className={`relative z-10 w-16 h-16 rounded-full flex items-center justify-center shadow-warm active:scale-95 transition-all ${
                playing ? 'bg-eucalyptus text-linen-ivory' : 'bg-terracotta text-linen-ivory'
              }`}
            >
              {playing ? (
                <Pause className="w-6 h-6" strokeWidth={1.8} />
              ) : (
                <Play className="w-6 h-6 ml-0.5" strokeWidth={1.8} />
              )}
            </button>
          </div>
          {breathActive ? (
            <div className="relative z-10 mt-2 text-center">
              <p className="font-serif text-[20px] text-ink-obsidian leading-tight">
                {breathPhase.label} · <span className="tabular-nums text-eucalyptus-deep">{breathPhase.count}s</span>
              </p>
              <button
                type="button"
                onClick={() => {
                  setBreathActive(false);
                  setBreathSec(0);
                }}
                className="mt-1.5 text-[10px] uppercase tracking-wider font-semibold text-ink-stone underline"
              >
                Detener guía 4-4-6
              </button>
            </div>
          ) : (
            <div className="relative z-10 mt-2 flex flex-col items-center gap-1.5">
              <p className="text-[11px] font-medium text-ink-earth">{t.audio.breathe}</p>
              <button
                type="button"
                onClick={() => {
                  setBreathSec(0);
                  setBreathActive(true);
                  if (!playing) togglePlay();
                }}
                className="px-3 py-1 rounded-full bg-linen-ivory/90 border border-sand text-[10px] font-semibold text-eucalyptus-deep inline-flex items-center gap-1 active:scale-95"
              >
                <Wind className="w-3 h-3" />
                <span>Respiración guiada 4-4-6</span>
              </button>
            </div>
          )}
        </div>

        {/* 3 Organic presets */}
        <div className="space-y-2.5">
          {presets.map((id) => {
            const active = preset === id;
            const info = t.audio.presets[id];
            return (
              <button
                key={id}
                type="button"
                onClick={() => selectPreset(id)}
                className={`w-full text-left p-3.5 rounded-2xl border transition-all active:scale-[0.98] ${
                  active
                    ? 'bg-travertine border-terracotta/50 shadow-card'
                    : 'bg-linen-ivory border-sand/70 hover:bg-travertine/50'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-medium text-[14px] text-ink-obsidian">{info.name}</span>
                  {active && playing ? (
                    <span className="inline-flex items-end gap-[2px] h-3" aria-hidden="true">
                      <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-1" />
                      <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-2" />
                      <span className="w-[2px] h-3 bg-eucalyptus-deep rounded-full wave-bar-3" />
                    </span>
                  ) : (
                    <span
                      className={`w-2.5 h-2.5 rounded-full ${active ? 'bg-terracotta' : 'bg-sand'}`}
                    />
                  )}
                </div>
                <p className="text-[12px] text-ink-stone mt-0.5">{info.desc}</p>
              </button>
            );
          })}
        </div>

        {/* Volume */}
        <div className="bg-linen-ivory rounded-2xl border border-sand/70 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="inline-flex items-center gap-2 text-[12px] font-medium text-ink-earth">
              {volume === 0 ? (
                <VolumeX className="w-4 h-4 text-ink-stone" strokeWidth={1.5} />
              ) : (
                <Volume2 className="w-4 h-4" strokeWidth={1.5} />
              )}
              {t.audio.volume}
            </span>
            <span className="text-[12px] font-semibold tabular-nums text-ink-obsidian">
              {Math.round(volume * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={volume}
            onChange={(e) => changeVolume(Number(e.target.value))}
            aria-label={t.audio.volume}
            className="w-full shaleta-range"
          />
        </div>
      </div>
    </BottomSheet>
  );
};
