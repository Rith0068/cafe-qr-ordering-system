'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, SearchX } from 'lucide-react';
import { toast } from 'sonner';
import { FoodImg, QtyStepper, useCustomer } from '@/components/cafe/customer';
import { Empty, Skeleton } from '@/components/cafe/ui';
import { money } from '@/lib/cafe-client';
import { pick, useLang } from '@/lib/i18n';

export default function ItemPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const c = useCustomer();
  const { t, lang } = useLang();
  const [qty, setQty] = useState(1);
  const item = c.items.find((i) => i.id === Number(id));
  const cat = c.categories.find((k) => k.id === item?.category_id);

  if (c.loading) return <main className="cf-wrap cf-main"><Skeleton h={320} n={1} /></main>;
  if (!item) {
    return (
      <main className="cf-wrap cf-main">
        <Empty icon={<SearchX />} title={t('We could not find that item')} action={<Link href="/menu" className="cf-btn">{t('Back to the menu')}</Link>} />
      </main>
    );
  }
  const sold = !item.is_available;
  const name = pick(item, 'name', lang);

  return (
    <main className="cf-wrap cf-main cf-detail">
      <Link href="/menu" className="cf-back"><ArrowLeft size={18} aria-hidden />{t('Menu')}</Link>
      <div className="cf-detail-media">
        <FoodImg src={item.image} alt={name} />
        {sold && <span className="cf-soldout">{t('Sold out')}</span>}
      </div>
      <div className="cf-card cf-detail-body">
        {cat && <p className="cf-eyebrow">{pick(cat, 'name', lang)}</p>}
        <div className="cf-detail-title">
          <h1>{name}</h1>
          <span className="cf-price cf-price-lg">{money(item.price)}</span>
        </div>
        <p className="cf-detail-desc">{pick(item, 'description', lang) || t('Made fresh for you.')}</p>

        {sold ? (
          <p className="cf-notice cf-notice-bad">{t('This item is sold out right now.')}</p>
        ) : c.canOrder ? (
          <div className="cf-detail-actions">
            <QtyStepper qty={qty} onChange={setQty} min={1} label={name} />
            <button
              type="button"
              className="cf-btn cf-btn-grow"
              onClick={() => {
                c.add(item.id, qty);
                toast.success(t('{qty} × {name} added', { qty, name }));
                router.push('/menu');
              }}
            >
              {t('Add to cart')} · {money(item.price * qty)}
            </button>
          </div>
        ) : (
          <p className="cf-notice"><span>{t('Scan the QR code on your table to order this.')}</span></p>
        )}
      </div>
    </main>
  );
}
