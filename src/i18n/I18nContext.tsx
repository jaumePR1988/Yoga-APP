import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import type { BilingualText, Language } from '../types/domain';
import { translations, type TranslationDict } from './translations';

interface I18nValue {
  lang: Language;
  setLang: (lang: Language) => void;
  toggleLang: () => void;
  t: TranslationDict;
  pick: (b?: BilingualText | null) => string;
}

const I18nContext = createContext<I18nValue | null>(null);

export const I18nProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<Language>(() => {
    try {
      const saved = window.localStorage.getItem('shaleta_lang');
      return saved === 'ca' ? 'ca' : 'es';
    } catch {
      return 'es';
    }
  });

  const setLang = (next: Language) => {
    setLangState(next);
    try {
      window.localStorage.setItem('shaleta_lang', next);
    } catch {
      // ignore storage errors
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<I18nValue>(
    () => ({
      lang,
      setLang,
      toggleLang: () => setLang(lang === 'es' ? 'ca' : 'es'),
      t: translations[lang],
      pick: (b?: BilingualText | null) => {
        if (!b) return '';
        return b[lang] || b.es || '';
      },
    }),
    [lang]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
};

export function useI18n(): I18nValue {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error('useI18n must be used inside I18nProvider');
  return ctx;
}
