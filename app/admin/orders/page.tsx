'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ClipboardList, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, StatusBadge } from '@/components/cafe/ui';
import { api, fmtTime, money, NEXT_STATUS, STATUS, timeAgo, type Order, type OrderStatus } from '@/lib/cafe-client';

const COLUMNS: { status: OrderStatus; title: string }[] = [
  { status: 'pending', title: 'New' },
  { status: 'accepted', title: 'Accepted' },
  { status: 'preparing', title: 'Preparing' },
  { status: 'ready', title: 'Ready to serve' },
];

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [, tick] = useState(0);
  const first = useRef(true);
  const fresh = useRef<Set<number>>(new Set());

  const load = useCallback(async () => {
    try {
      const d = await api<{ orders: Order[] }>('/api/admin/orders?active=1&limit=200');
      setOrders((prev) => {
        if (!first.current && prev) {
          const known = new Set(prev.map((o) => o.id));
          d.orders.forEach((o) => !known.has(o.id) && fresh.current.add(o.id));
        }
        first.current = false;
        return d.orders;
      });
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders.');
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    const clock = setInterval(() => tick((n) => n + 1), 30000);
    return () => { clearInterval(t); clearInterval(clock); };
  }, [load]);

  const move = async (o: Order, status: OrderStatus) => {
    if (status === 'rejected' && !confirm(`Reject order ${o.order_number}?`)) return;
    setBusy(o.id);
    try {
      await api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { status } });
      fresh.current.delete(o.id);
      toast.success(`${o.order_number}: ${STATUS[status].label.toLowerCase()}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the order.');
      await load();
    } finally {
      setBusy(null);
    }
  };

  return (
    <>
      <div className="ad-head">
        <div><h1>Live orders</h1><p>New orders appear here by themselves. Updates every 5 seconds.</p></div>
        <button type="button" className="cf-btn cf-btn-soft" onClick={load}><RefreshCw size={16} aria-hidden />Refresh</button>
      </div>

      {error && !orders && <Empty icon={<ClipboardList />} title="Could not load orders" hint={error} />}
      {!orders && !error && <div className="cf-skel" style={{ height: 260 }} aria-busy="true" />}
      {orders && orders.length === 0 && <Empty icon={<ClipboardList />} title="No open orders" hint="When a customer scans a table QR code and orders, it shows up here." />}
      {orders && orders.length > 0 && (
        <div className="ad-board">
          {COLUMNS.map((col) => {
            const list = orders.filter((o) => o.order_status === col.status).reverse();
            return (
              <section key={col.status} className="ad-col" aria-label={col.title}>
                <div className="ad-col-head"><span>{col.title}</span><span className="cf-badge cf-badge-muted">{list.length}</span></div>
                {list.length === 0 && <p className="cf-muted" style={{ padding: '6px' }}>Nothing here.</p>}
                {list.map((o) => (
                  <article key={o.id} className={`ad-order ${fresh.current.has(o.id) ? 'is-new' : ''}`}>
                    <div className="ad-order-top">
                      <div><strong>{o.table_number ?? 'Table'}</strong><div className="cf-muted">{o.order_number}</div></div>
                      <div style={{ textAlign: 'right' }}><StatusBadge status={o.order_status} /><div className="cf-muted" title={fmtTime(o.created_at)}>{timeAgo(o.created_at)}</div></div>
                    </div>
                    <ul>{o.items.map((l, i) => <li key={i}><span>{l.quantity} × {l.item_name}</span></li>)}</ul>
                    {o.special_instructions && <div className="ad-order-note"><strong>Note:</strong> {o.special_instructions}</div>}
                    <div className="ad-order-foot"><span>Total</span><span>{money(o.total_amount)}</span></div>
                    <div className="ad-order-btns">
                      {NEXT_STATUS[o.order_status].filter((s) => s !== 'rejected').map((s) => (
                        <button key={s} type="button" className="cf-btn cf-btn-sm" disabled={busy === o.id} onClick={() => move(o, s)}>{STATUS[s].action}</button>
                      ))}
                      {NEXT_STATUS[o.order_status].includes('rejected') && (
                        <button type="button" className="cf-btn cf-btn-sm cf-btn-danger" disabled={busy === o.id} onClick={() => move(o, 'rejected')}>Reject</button>
                      )}
                    </div>
                  </article>
                ))}
              </section>
            );
          })}
        </div>
      )}
    </>
  );
}
