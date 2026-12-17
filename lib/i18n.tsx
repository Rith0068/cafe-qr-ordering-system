'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { DICT } from '@/lib/i18n-dict';

/** English, Khmer and Chinese. Text in the code is the English; DICT holds the Khmer and Chinese for it. */
export type Lang = 'en' | 'km' | 'zh';
export const LANGS: { code: Lang; label: string; html: string }[] = [
  { code: 'en', label: 'EN', html: 'en' },
  { code: 'km', label: 'ខ្មែរ', html: 'km' },
  { code: 'zh', label: '中文', html: 'zh-CN' },
];

type Vars = Record<string, string | number>;
interface Ctx { lang: Lang; setLang: (l: Lang) => void; t: (s: string, v?: Vars) => string }

const LangCtx = createContext<Ctx>({ lang: 'en', setLang: () => {}, t: (s) => s });

export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>('en');
  const userSelected = useRef(false);
  const originalTextRef = useRef(new WeakMap<Text, string>());
  const originalAttrsRef = useRef(new WeakMap<Element, Map<string, string>>());

  useEffect(() => {
    let l: Lang = 'en';
    try {
      const saved = localStorage.getItem('cafe_lang');
      if (saved === 'km' || saved === 'zh' || saved === 'en') l = saved;
      else {
        const n = navigator.language.toLowerCase();
        if (n.startsWith('km')) l = 'km';
        else if (n.startsWith('zh')) l = 'zh';
      }
    } catch {
      // storage blocked: stay on English
    }
    // Do not let the initial preference lookup overwrite a click made during hydration.
    if (!userSelected.current) setLangState(l);
  }, []);

  useEffect(() => {
    document.documentElement.lang = LANGS.find((x) => x.code === lang)?.html ?? 'en';
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    userSelected.current = true;
    setLangState(l);
    try { localStorage.setItem('cafe_lang', l); } catch { /* ignore */ }
  }, []);

  const t = useCallback(
    (s: string, v?: Vars) => {
      const base = lang === 'en' ? s : DICT[s]?.[lang] ?? s;
      return v ? base.replace(/\{(\w+)\}/g, (_, k: string) => String(v[k] ?? `{${k}}`)) : base;
    },
    [lang]
  );

  // Translate visible interface text across customer and admin pages, including dialogs and live updates.
  useEffect(() => {
    const originals = originalTextRef.current;
    const attrOriginals = originalAttrsRef.current;
    const translateText = (node: Text) => {
      const parent = node.parentElement;
      if (!parent || parent.closest('script,style,noscript,textarea,[contenteditable="true"]')) return;
      const original = originals.get(node) ?? node.nodeValue ?? '';
      if (!original.trim()) return;
      originals.set(node, original);
      const leading = original.match(/^\\s*/)?.[0] ?? '';
      const trailing = original.match(/\\s*$/)?.[0] ?? '';
      const key = original.trim();
      const translated = lang === 'en' ? key : DICT[key]?.[lang];
      if (translated) {
        const next = `${leading}${translated}${trailing}`;
        if (node.nodeValue !== next) node.nodeValue = next;
      }
    };
    const translateElement = (el: Element) => {
      const attrs = ['placeholder', 'aria-label', 'title'];
      let saved = attrOriginals.get(el);
      if (!saved) { saved = new Map(); attrOriginals.set(el, saved); }
      attrs.forEach((name) => {
        const current = el.getAttribute(name);
        if (current === null) return;
        const original = saved!.get(name) ?? current;
        saved!.set(name, original);
        const translated = lang === 'en' ? original : DICT[original]?.[lang];
        if (translated && current !== translated) el.setAttribute(name, translated);
      });
    };
    const scan = (root: ParentNode) => {
      root.querySelectorAll?.('*').forEach(translateElement);
      const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
      let node: Node | null;
      while ((node = walker.nextNode())) translateText(node as Text);
      if (root instanceof Element) translateElement(root);
    };
    scan(document.body);
    const observer = new MutationObserver((records) => {
      records.forEach((record) => {
        if (record.type === 'characterData') translateText(record.target as Text);
        record.addedNodes.forEach((node) => {
          if (node.nodeType === Node.TEXT_NODE) translateText(node as Text);
          else if (node instanceof Element) scan(node);
        });
        if (record.type === 'attributes' && record.target instanceof Element) translateElement(record.target);
      });
    });
    observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'aria-label', 'title'] });
    return () => observer.disconnect();
  }, [lang]);

  const value = useMemo(() => ({ lang, setLang, t }), [lang, setLang, t]);
  return <LangCtx.Provider value={value}>{children}</LangCtx.Provider>;
}

export const useLang = () => useContext(LangCtx);

/** A menu item's or category's name or description in the chosen language, falling back to English. */
export function pick(o: object, field: 'name' | 'description', lang: Lang): string {
  const rec = o as Record<string, unknown>;
  const base = String(rec[field] ?? '');
  if (lang === 'en') return base;
  const v = rec[`${field}_${lang}`];
  return typeof v === 'string' && v.trim() ? v : base;
}
