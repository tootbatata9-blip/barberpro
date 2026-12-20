import { createContext, useContext, type ReactNode } from 'react';
import fr from './fr';
import ar from './ar';
import type { Langue } from '../types';

const dictionaries: Record<Langue, Record<string, string>> = { fr, ar };

interface I18nContextValue {
  lang: Langue;
  t: (key: keyof typeof fr) => string;
  dir: 'rtl' | 'ltr';
}

const I18nContext = createContext<I18nContextValue>({
  lang: 'fr',
  t: (key) => fr[key] ?? key,
  dir: 'ltr',
});

export function I18nProvider({ lang, children }: { lang: Langue; children: ReactNode }) {
  const dict = dictionaries[lang] ?? fr;
  const t = (key: keyof typeof fr) => dict[key] ?? fr[key] ?? key;
  const dir: 'rtl' | 'ltr' = lang === 'ar' ? 'rtl' : 'ltr';

  return (
    <I18nContext.Provider value={{ lang, t, dir }}>
      {children}
    </I18nContext.Provider>
  );
}

export function useI18n() {
  return useContext(I18nContext);
}
