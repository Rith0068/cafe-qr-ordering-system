'use client';

import { createContext, useContext, useEffect, useState } from 'react';
import { Coffee } from 'lucide-react';

export type CafeBrand = {
  name: string;
  logo: string;
  favicon: string;
  primary: string;
  secondary: string;
  background: string;
  text: string;
  button: string;
};

const DEFAULT_BRAND: CafeBrand = {
  name: 'Brew & Bean',
  logo: '',
  favicon: '',
  primary: '#6F4E37',
  secondary: '#E8DDCC',
  background: '#F8F5EF',
  text: '#292522',
  button: '#6F4E37',
};

const BrandContext = createContext<CafeBrand>(DEFAULT_BRAND);

export function CafeBrandingProvider({ children }: { children: React.ReactNode }) {
  const [brand, setBrand] = useState<CafeBrand>(DEFAULT_BRAND);

  useEffect(() => {
    let alive = true;
    fetch('/api/public/settings', { cache: 'no-store' })
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (!alive || !data?.branding) return;
        const next = { ...DEFAULT_BRAND, ...data.branding } as CafeBrand;
        setBrand(next);
        const root = document.documentElement;
        root.style.setProperty('--d-accent', next.button);
        root.style.setProperty('--d-accent-ink', next.primary);
        root.style.setProperty('--d-accent-2', next.secondary);
        root.style.setProperty('--d-accent-2-ink', next.primary);
        root.style.setProperty('--d-soft', next.secondary);
        root.style.setProperty('--d-bg', next.background);
        root.style.setProperty('--d-text', next.text);
        root.style.setProperty('--d-on-accent', '#FFFFFF');
        document.title = next.name;
        if (next.favicon) {
          let icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
          if (!icon) {
            icon = document.createElement('link');
            icon.rel = 'icon';
            document.head.appendChild(icon);
          }
          icon.href = next.favicon;
        }
      })
      .catch(() => undefined);
    return () => { alive = false; };
  }, []);

  return <BrandContext.Provider value={brand}>{children}</BrandContext.Provider>;
}

export function useCafeBranding() {
  return useContext(BrandContext);
}

export function CafeMark({ size = 20, className = '' }: { size?: number; className?: string }) {
  const { logo } = useCafeBranding();
  return logo
    // eslint-disable-next-line @next/next/no-img-element
    ? <img src={logo} alt="" className={className} style={{ width: size, height: size, objectFit: 'contain', borderRadius: 6 }} />
    : <Coffee size={size} aria-hidden className={className} />;
}
