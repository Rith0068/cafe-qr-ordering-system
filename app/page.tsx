'use client';

import Link from 'next/link';
import { QrCode, ShoppingBag, Smartphone } from 'lucide-react';
import { LangSwitch } from '@/components/cafe/lang-switch';
import { CAFE_TAGLINE } from '@/lib/cafe-config';
import { CafeMark, useCafeBranding } from '@/components/cafe/branding';
import { useLang } from '@/lib/i18n';

export default function Home() {
  const { t } = useLang();
  const brand = useCafeBranding();
  return (
    <div className="cf-page cf-home">
      <section className="cf-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://images.unsplash.com/photo-1559001724-fbad036dbc9e?auto=format&fit=crop&w=1400&q=75" alt="" className="cf-hero-img" />
        <div className="cf-hero-shade" />
        <div className="cf-hero-lang"><LangSwitch /></div>
        <div className="cf-wrap cf-hero-body">
          <span className="cf-logo cf-logo-lg"><CafeMark size={30} /></span>
          <h1>{brand.name}</h1>
          <p>{t(CAFE_TAGLINE)}</p>
          <Link href="/menu" className="cf-btn cf-btn-light">{t('View the menu')}</Link>
        </div>
      </section>

      <section className="cf-wrap cf-how">
        <h2>{t('Order from your table')}</h2>
        <ol>
          <li><QrCode size={22} aria-hidden /><div><strong>{t('Scan')}</strong><span>{t('Point your camera at the QR code on your table.')}</span></div></li>
          <li><ShoppingBag size={22} aria-hidden /><div><strong>{t('Choose')}</strong><span>{t('Pick your drinks and food and add them to your cart.')}</span></div></li>
          <li><Smartphone size={22} aria-hidden /><div><strong>{t('Relax')}</strong><span>{t('Place the order and follow it on your phone. No account needed.')}</span></div></li>
        </ol>
        <p className="cf-staff"><Link href="/admin/login">{t('Staff login')}</Link></p>
      </section>
    </div>
  );
}
