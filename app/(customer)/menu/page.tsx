'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Check, Plus, QrCode, Search, SearchX } from 'lucide-react';
import { FoodImg, QtyStepper, useCustomer } from '@/components/cafe/customer';
import { Empty, Skeleton } from '@/components/cafe/ui';
import { money } from '@/lib/cafe-client';
import { CAFE_TAGLINE } from '@/lib/cafe-config';
import { pick, useLang } from '@/lib/i18n';

export default function MenuPage() {
  const c = useCustomer();
  const { t, lang } = useLang();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState<number | 'all'>('all');
  const [last, setLast] = useState<string | null>(null);

  useEffect(() => {
    try {
      const o = JSON.parse(localStorage.getItem('cafe_last_order') || 'null');
      if (o?.number && Date.now() - o.at < 6 * 3600e3) setLast(o.number);
    } catch {
      // ignore
    }
  }, []);

  const groups = useMemo(() => {
    const term = q.trim().toLowerCase();
    return c.categories
      .filter((k) => cat === 'all' || k.id === cat)
      .map((k) => ({
        cat: k,
        items: c.items.filter((i) => {
          if (i.category_id !== k.id) return false;
          if (!term) return true;
          return [pick(i, 'name', lang), pick(i, 'description', lang), i.name].some((s) => s.toLowerCase().includes(term));
        }),
      }))
      .filter((g) => g.items.length > 0);
  }, [c.categories, c.items, q, cat, lang]);

  return (
    <main className="cf-wrap cf-main">
      <section className="cf-intro">
        <p className="cf-eyebrow">{c.table ? t('Welcome to {table}', { table: c.table.table_number }) : t(CAFE_TAGLINE)}</p>
        <h1>{t('What would you like today?')}</h1>
      </section>

      {!c.loading && !c.token && (
        <div className="cf-notice">
          <QrCode size={20} aria-hidden />
          <p>{t('Scan the QR code on your table to start ordering. You can still look through the menu.')}</p>
        </div>
      )}
      {c.invalidTable && (
        <div className="cf-notice cf-notice-bad">
          <QrCode size={20} aria-hidden />
          <p>{t('We do not recognise this QR code. Please ask our staff for help.')}</p>
        </div>
      )}
      {c.table && c.table.status !== 'active' && (
        <div className="cf-notice cf-notice-bad">
          <p>{t('This table is not taking orders right now. Please ask our staff.')}</p>
        </div>
      )}
      {last && (
        <Link href={`/order/${last}`} className="cf-notice cf-notice-link">
          <Check size={20} aria-hidden />
          <p>{t('You have an order in progress. Track it')}</p>
        </Link>
      )}

      <div className="cf-search">
        <Search size={18} aria-hidden />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Search coffee, cake, smoothies')} aria-label={t('Search the menu')} />
      </div>

      <div className="cf-chips" role="tablist" aria-label={t('Categories')}>
        <button type="button" className="cf-chip" aria-pressed={cat === 'all'} onClick={() => setCat('all')}>{t('All')}</button>
        {c.categories.map((k) => (
          <button key={k.id} type="button" className="cf-chip" aria-pressed={cat === k.id} onClick={() => setCat(k.id)}>
            {pick(k, 'name', lang)}
          </button>
        ))}
      </div>

      {c.loading ? (
        <Skeleton h={220} n={2} />
      ) : c.error ? (
        <Empty icon={<SearchX />} title={t('We could not load the menu')} hint={t(c.error)} action={<button className="cf-btn" onClick={() => c.reload()}>{t('Try again')}</button>} />
      ) : groups.length === 0 ? (
        <Empty icon={<SearchX />} title={t('Nothing found')} hint={t('Try another word or choose a different category.')} action={<button className="cf-btn cf-btn-soft" onClick={() => { setQ(''); setCat('all'); }}>{t('Clear search')}</button>} />
      ) : (
        groups.map((g) => (
          <section key={g.cat.id} className="cf-section" aria-labelledby={`cat-${g.cat.id}`}>
            <h2 id={`cat-${g.cat.id}`}>{pick(g.cat, 'name', lang)}</h2>
            <div className="cf-grid">
              {g.items.map((i) => {
                const qty = c.qtyOf(i.id);
                const sold = !i.is_available;
                const name = pick(i, 'name', lang);
                return (
                  <article key={i.id} className={`cf-card cf-item ${sold ? 'is-sold' : ''}`}>
                    <Link href={`/menu/${i.id}`} prefetch={false} className="cf-item-media" aria-label={t('{name}, details', { name })}>
                      <FoodImg src={i.image} alt={name} />
                      {sold && <span className="cf-soldout">{t('Sold out')}</span>}
                    </Link>
                    <div className="cf-item-body">
                      <h3>{name}</h3>
                      <p className="cf-muted cf-clamp">{pick(i, 'description', lang)}</p>
                      <div className="cf-item-foot">
                        <span className="cf-price">{money(i.price)}</span>
                        {c.canOrder && !sold && (qty > 0 ? (
                          <QtyStepper qty={qty} onChange={(n) => c.setQty(i.id, n)} label={name} />
                        ) : (
                          <button type="button" className="cf-add" onClick={() => c.add(i.id)} aria-label={t('Add {name} to cart', { name })}>
                            <Plus size={20} />
                          </button>
                        ))}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          </section>
        ))
      )}
      <p className="cf-credit">
        Photos on Unsplash by <a href="https://unsplash.com/@kplanz?utm_source=koompi_cloud&utm_medium=referral">Karsten Planz</a>, <a href="https://unsplash.com/@storybyphil?utm_source=koompi_cloud&utm_medium=referral">Phil Desforges</a> and others, and Wikimedia Commons.
      </p>
    </main>
  );
}
