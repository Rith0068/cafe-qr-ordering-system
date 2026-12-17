'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShoppingBag } from 'lucide-react';
import { CustomerProvider, useCustomer } from '@/components/cafe/customer';
import { LangSwitch } from '@/components/cafe/lang-switch';
import { CafeMark, useCafeBranding } from '@/components/cafe/branding';
import { money } from '@/lib/cafe-client';
import { useLang } from '@/lib/i18n';

function Header() {
  const { table } = useCustomer();
  const brand = useCafeBranding();
  return (
    <header className="cf-header">
      <div className="cf-wrap cf-header-row">
        <Link href="/menu" className="cf-brand">
          <span className="cf-logo"><CafeMark size={22} /></span>
          <span>{brand.name}</span>
        </Link>
        <div className="cf-header-right">
          {table && <span className="cf-table-pill">{table.table_number}</span>}
          <LangSwitch />
        </div>
      </div>
    </header>
  );
}

function CartBar() {
  const { count, subtotal, canOrder } = useCustomer();
  const { t } = useLang();
  const path = usePathname();
  const onMenu = path === '/menu' || path.startsWith('/menu/');
  if (!canOrder || count === 0 || !onMenu) return null;
  return (
    <div className="cf-cartbar">
      <Link href="/cart" className="cf-cartbar-btn">
        <span className="cf-cartbar-count"><ShoppingBag size={18} aria-hidden />{count}</span>
        <span>{t('View cart')}</span>
        <span>{money(subtotal)}</span>
      </Link>
    </div>
  );
}

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  return (
    <CustomerProvider>
      <div className="cf-page">
        <Header />
        {children}
        <CartBar />
      </div>
    </CustomerProvider>
  );
}
