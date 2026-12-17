'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, QrCode, ShoppingBag } from 'lucide-react';
import { useCustomer } from '@/components/cafe/customer';
import { Empty } from '@/components/cafe/ui';
import { api, ApiError, money } from '@/lib/cafe-client';
import { pick, useLang } from '@/lib/i18n';

export default function CheckoutPage() {
  const c = useCustomer();
  const router = useRouter();
  const { t, lang } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!c.loading && !c.canOrder) {
    return (
      <main className="cf-wrap cf-narrow cf-main">
        <Empty icon={<QrCode />} title={t("Scan your table's QR code to order")} hint={t('Orders can only be placed from the table you are sitting at.')} action={<Link href="/menu" className="cf-btn">{t('Back to the menu')}</Link>} />
      </main>
    );
  }
  if (!c.loading && c.lines.length === 0) {
    return (
      <main className="cf-wrap cf-narrow cf-main">
        <Empty icon={<ShoppingBag />} title={t('Your cart is empty')} action={<Link href="/menu" className="cf-btn">{t('Browse the menu')}</Link>} />
      </main>
    );
  }

  const place = async () => {
    if (busy || !c.token) return;
    setBusy(true);
    setError(null);
    try {
      const res = await api<{ orderNumber: string }>('/api/public/orders', {
        method: 'POST',
        body: { table: c.token, note: c.note, items: c.lines.map((l) => ({ menuItemId: l.item.id, quantity: l.qty })) },
      });
      try {
        localStorage.setItem('cafe_last_order', JSON.stringify({ number: res.orderNumber, at: Date.now() }));
      } catch {
        // ignore
      }
      c.clear();
      router.replace(`/order/${res.orderNumber}`);
    } catch (e) {
      setError(e instanceof Error ? t(e.message) : t('We could not place your order. Please try again.'));
      if (e instanceof ApiError && e.status === 409) c.reload();
      setBusy(false);
    }
  };

  return (
    <main className="cf-wrap cf-narrow cf-main">
      <Link href="/cart" className="cf-back"><ArrowLeft size={18} aria-hidden />{t('Cart')}</Link>
      <h1 className="cf-page-title">{t('Review your order')}</h1>

      <div className="cf-card cf-pad">
        <p className="cf-eyebrow">{t('Table')}</p>
        <p className="cf-big">{c.table?.table_number}</p>
        {c.table?.table_name && <p className="cf-muted">{c.table.table_name}</p>}
      </div>

      <div className="cf-card cf-pad">
        <p className="cf-eyebrow">{t('Items')}</p>
        <ul className="cf-review">
          {c.lines.map(({ item, qty }) => (
            <li key={item.id}>
              <span>{qty} × {pick(item, 'name', lang)}<small className="cf-muted">{t('{price} each', { price: money(item.price) })}</small></span>
              <strong>{money(item.price * qty)}</strong>
            </li>
          ))}
        </ul>
        {c.note && (
          <div className="cf-note">
            <span className="cf-eyebrow">{t('Special instructions')}</span>
            <p>{c.note}</p>
          </div>
        )}
        <div className="cf-summary"><div className="cf-total"><span>{t('Total')}</span><span>{money(c.subtotal)}</span></div></div>
      </div>

      <p className="cf-muted cf-center">{t('You will pay at the counter when your order is served.')}</p>
      {error && <p className="cf-error" role="alert">{error}</p>}
      <button type="button" className="cf-btn cf-btn-block" onClick={place} disabled={busy || c.loading}>
        {busy ? t('Placing your order...') : `${t('Place order')} · ${money(c.subtotal)}`}
      </button>
    </main>
  );
}
