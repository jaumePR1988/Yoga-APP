import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { ambientAudio, type AudioPresetId } from './ambientAudioEngine';

interface AudioContextValue {
  playing: boolean;
  preset: AudioPresetId;
  volume: number;
  sheetOpen: boolean;
  setSheetOpen: (open: boolean) => void;
  startWithPreset: (preset?: AudioPresetId) => Promise<void>;
  togglePlay: () => Promise<void>;
  selectPreset: (preset: AudioPresetId) => Promise<void>;
  changeVolume: (v: number) => void;
}

const YogaAudioContext = createContext<AudioContextValue | null>(null);

export const YogaAudioProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [playing, setPlaying] = useState(false);
  const [preset, setPreset] = useState<AudioPresetId>(() => {
    try {
      const saved = window.localStorage.getItem('shaleta_audio_preset');
      if (saved === 'bowls' || saved === 'gallecs' || saved === 'shaleta') return saved;
    } catch {
      // ignore
    }
    return 'bowls';
  });
  const [volume, setVolume] = useState<number>(() => {
    try {
      const saved = Number(window.localStorage.getItem('shaleta_audio_vol'));
      if (!Number.isNaN(saved) && saved >= 0 && saved <= 1 && saved > 0) return saved;
    } catch {
      // ignore
    }
    return 0.28;
  });
  const [sheetOpen, setSheetOpen] = useState(false);

  const startWithPreset = useCallback(
    async (next?: AudioPresetId) => {
      const target = next ?? preset;
      setPreset(target);
      ambientAudio.setVolume(volume);
      try {
        await ambientAudio.play(target);
        setPlaying(true);
      } catch {
        setPlaying(false);
      }
    },
    [preset, volume]
  );

  const togglePlay = useCallback(async () => {
    if (playing) {
      ambientAudio.pause();
      setPlaying(false);
    } else {
      await startWithPreset(preset);
    }
  }, [playing, preset, startWithPreset]);

  const selectPreset = useCallback(
    async (next: AudioPresetId) => {
      setPreset(next);
      try {
        window.localStorage.setItem('shaleta_audio_preset', next);
      } catch {
        // ignore
      }
      if (playing) {
        await ambientAudio.setPreset(next);
      } else {
        await startWithPreset(next);
      }
    },
    [playing, startWithPreset]
  );

  const changeVolume = useCallback((v: number) => {
    const clamped = Math.max(0, Math.min(1, v));
    setVolume(clamped);
    ambientAudio.setVolume(clamped);
    try {
      window.localStorage.setItem('shaleta_audio_vol', String(clamped));
    } catch {
      // ignore
    }
  }, []);

  const value = useMemo<AudioContextValue>(
    () => ({
      playing,
      preset,
      volume,
      sheetOpen,
      setSheetOpen,
      startWithPreset,
      togglePlay,
      selectPreset,
      changeVolume,
    }),
    [playing, preset, volume, sheetOpen, startWithPreset, togglePlay, selectPreset, changeVolume]
  );

  return <YogaAudioContext.Provider value={value}>{children}</YogaAudioContext.Provider>;
};

export function useYogaAudio(): AudioContextValue {
  const ctx = useContext(YogaAudioContext);
  if (!ctx) throw new Error('useYogaAudio must be used inside YogaAudioProvider');
  return ctx;
}
