'use client';

import Link from 'next/link';
import { ArrowLeft, ShoppingBag, Trash2 } from 'lucide-react';
import { FoodImg, QtyStepper, useCustomer } from '@/components/cafe/customer';
import { Empty } from '@/components/cafe/ui';
import { money } from '@/lib/cafe-client';
import { pick, useLang } from '@/lib/i18n';

export default function CartPage() {
  const c = useCustomer();
  const { t, lang } = useLang();

  return (
    <main className="cf-wrap cf-narrow cf-main">
      <Link href="/menu" className="cf-back"><ArrowLeft size={18} aria-hidden />{t('Menu')}</Link>
      <h1 className="cf-page-title">{t('Your cart')}</h1>

      {c.lines.length === 0 ? (
        <Empty icon={<ShoppingBag />} title={t('Your cart is empty')} hint={t('Add something tasty from the menu.')} action={<Link href="/menu" className="cf-btn">{t('Browse the menu')}</Link>} />
      ) : (
        <>
          {c.table && <p className="cf-muted">{t('Ordering for {table}', { table: c.table.table_number })}</p>}
          <ul className="cf-lines">
            {c.lines.map(({ item, qty }) => {
              const name = pick(item, 'name', lang);
              return (
                <li key={item.id} className="cf-card cf-line">
                  <FoodImg src={item.image} alt={name} className="cf-line-img" />
                  <div className="cf-line-main">
                    <h3>{name}</h3>
                    <span className="cf-muted">{t('{price} each', { price: money(item.price) })}</span>
                    <div className="cf-line-row">
                      <QtyStepper qty={qty} onChange={(n) => c.setQty(item.id, n)} label={name} />
                      <strong>{money(item.price * qty)}</strong>
                    </div>
                  </div>
                  <button type="button" className="cf-icon-btn" onClick={() => c.setQty(item.id, 0)} aria-label={t('Remove {name}', { name })}>
                    <Trash2 size={18} />
                  </button>
                </li>
              );
            })}
          </ul>

          <div className="cf-card cf-pad">
            <label htmlFor="note" className="cf-label">{t('Special instructions')} <span className="cf-muted">{t('(optional)')}</span></label>
            <textarea id="note" className="cf-input" rows={3} maxLength={300} value={c.note} onChange={(e) => c.setNote(e.target.value)} placeholder={t('Less ice, oat milk, no sugar...')} />
          </div>

          <div className="cf-card cf-pad cf-summary">
            <div><span>{t('Subtotal')}</span><span>{money(c.subtotal)}</span></div>
            <div className="cf-total"><span>{t('Total')}</span><span>{money(c.subtotal)}</span></div>
          </div>

          <Link href="/checkout" className="cf-btn cf-btn-block">{t('Continue to checkout')}</Link>
        </>
      )}
    </main>
  );
}
