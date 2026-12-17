'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { Check, SearchX, XCircle } from 'lucide-react';
import { useCustomer } from '@/components/cafe/customer';
import { Empty, Skeleton } from '@/components/cafe/ui';
import { api, fmtTime, money, STATUS, type OrderStatus } from '@/lib/cafe-client';
import { pick, useLang } from '@/lib/i18n';

interface TrackedLine { menu_item_id: number | null; item_name: string; quantity: number; unit_price: number; subtotal: number }
interface Tracked {
  order_number: string; total_amount: number; order_status: OrderStatus; special_instructions: string | null;
  created_at: string; table_number: string | null; table_name: string | null; items: TrackedLine[];
}

const STEPS: OrderStatus[] = ['pending', 'accepted', 'preparing', 'ready', 'completed'];

const HEADLINE: Record<OrderStatus, [string, string]> = {
  pending: ['Order received', 'We are waiting for the cafe to accept it.'],
  accepted: ['Order accepted', 'The team has your order and will start soon.'],
  preparing: ['Being prepared', 'Your order is being made right now.'],
  ready: ['Ready!', 'Your order is on its way to your table.'],
  completed: ['Enjoy!', 'Your order has been served. Thank you for visiting.'],
  rejected: ['Order not accepted', 'Sorry, the cafe could not take this order. Please ask a member of staff.'],
};

export default function OrderPage() {
  const { number } = useParams<{ number: string }>();
  const c = useCustomer();
  const { t, lang } = useLang();
  const [order, setOrder] = useState<Tracked | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'missing' | 'error'>('loading');

  useEffect(() => {
    let stop = false;
    const load = async () => {
      try {
        const d = await api<{ order: Tracked }>(`/api/public/orders/${encodeURIComponent(number)}`);
        if (!stop) { setOrder(d.order); setState('ok'); }
      } catch (e) {
        if (!stop) setState((prev) => ((e as { status?: number }).status === 404 ? 'missing' : prev === 'ok' ? 'ok' : 'error'));
      }
    };
    load();
    const timer = setInterval(() => { if (document.visibilityState === 'visible') load(); }, 5000);
    return () => { stop = true; clearInterval(timer); };
  }, [number]);

  if (state === 'loading') return <main className="cf-wrap cf-narrow cf-main"><Skeleton h={160} n={2} /></main>;
  if (state === 'missing' || state === 'error' || !order) {
    return (
      <main className="cf-wrap cf-narrow cf-main">
        <Empty icon={<SearchX />} title={t(state === 'missing' ? 'We could not find that order' : 'We could not load your order')} hint={t('Check the order number, or ask our staff.')} action={<Link href="/menu" className="cf-btn">{t('Back to the menu')}</Link>} />
      </main>
    );
  }
  const s = order.order_status;
  const at = STEPS.indexOf(s);
  const [head, sub] = HEADLINE[s];
  const lineName = (l: TrackedLine) => {
    const item = l.menu_item_id ? c.items.find((i) => i.id === l.menu_item_id) : null;
    return item ? pick(item, 'name', lang) : l.item_name;
  };

  return (
    <main className="cf-wrap cf-narrow cf-main">
      <div className={`cf-card cf-pad cf-status ${s === 'rejected' ? 'is-bad' : ''}`}>
        <span className={`cf-badge ${STATUS[s].cls}`}>{t(STATUS[s].label)}</span>
        <h1>{t(head)}</h1>
        <p>{t(sub)}</p>
        {s === 'rejected' ? (
          <XCircle size={40} aria-hidden className="cf-status-icon" />
        ) : (
          <ol className="cf-steps" aria-label={t('Order progress')}>
            {STEPS.map((st, i) => (
              <li key={st} className={i < at ? 'is-done' : i === at ? 'is-now' : ''} aria-current={i === at ? 'step' : undefined}>
                <span className="cf-step-dot">{i < at ? <Check size={14} aria-hidden /> : i + 1}</span>
                <span>{t(STATUS[st].label)}</span>
              </li>
            ))}
          </ol>
        )}
      </div>

      <div className="cf-card cf-pad">
        <div className="cf-meta">
          <div><span className="cf-eyebrow">{t('Order number')}</span><p className="cf-big">{order.order_number}</p></div>
          <div><span className="cf-eyebrow">{t('Table')}</span><p className="cf-big">{order.table_number ?? '-'}</p></div>
          <div><span className="cf-eyebrow">{t('Placed')}</span><p className="cf-big">{fmtTime(order.created_at)}</p></div>
        </div>
        <ul className="cf-review">
          {order.items.map((l, i) => (
            <li key={i}><span>{l.quantity} × {lineName(l)}</span><strong>{money(l.subtotal)}</strong></li>
          ))}
        </ul>
        {order.special_instructions && (
          <div className="cf-note"><span className="cf-eyebrow">{t('Special instructions')}</span><p>{order.special_instructions}</p></div>
        )}
        <div className="cf-summary"><div className="cf-total"><span>{t('Total')}</span><span>{money(order.total_amount)}</span></div></div>
      </div>

      <Link href="/menu" className="cf-btn cf-btn-soft cf-btn-block">{t('Order something else')}</Link>
    </main>
  );
}
