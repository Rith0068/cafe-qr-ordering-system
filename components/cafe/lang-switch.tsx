'use client';

import { LANGS, useLang } from '@/lib/i18n';

export function LangSwitch({ dark }: { dark?: boolean }) {
  const { lang, setLang } = useLang();
  return (
    <div className={`cf-lang ${dark ? 'is-dark' : ''}`} role="group" aria-label="Language">
      {LANGS.map((l) => (
        <button key={l.code} type="button" lang={l.html} aria-pressed={lang === l.code} onClick={() => setLang(l.code)}>
          {l.label}
        </button>
      ))}
    </div>
  );
}
