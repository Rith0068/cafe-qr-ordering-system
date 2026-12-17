'use client';

import { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { Empty, Modal, StatusBadge } from '@/components/cafe/ui';
import { api, fmtDateTime, money, STATUS, type Order, type OrderStatus } from '@/lib/cafe-client';

export default function HistoryPage() {
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<Order | null>(null);

  useEffect(() => {
    const p = new URLSearchParams({ limit: '200' });
    if (q.trim()) p.set('q', q.trim());
    if (status) p.set('status', status);
    if (from) p.set('from', from);
    if (to) p.set('to', to);
    const t = setTimeout(() => {
      api<{ orders: Order[] }>(`/api/admin/orders?${p}`).then((d) => (setOrders(d.orders), setError(null))).catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [q, status, from, to]);

  return (
    <>
      <div className="ad-head"><div><h1>Order history</h1><p>Every order, with the prices it was sold at.</p></div></div>
      <section className="ad-panel">
        <div className="ad-toolbar">
          <input className="cf-input" placeholder="Search order or table" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search orders" />
          <select className="cf-input" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            {(Object.keys(STATUS) as OrderStatus[]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </select>
          <input className="cf-input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="From date" />
          <input className="cf-input" type="date" value={to} onChange={(e) => setTo(e.target.value)} aria-label="To date" />
        </div>
        {error && <p className="cf-error">{error}</p>}
        {!orders && !error && <div className="cf-skel" style={{ height: 200 }} aria-busy="true" />}
        {orders && orders.length === 0 && <Empty icon={<History />} title="No orders found" hint="Try a different search or date range." />}
        {orders && orders.length > 0 && (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Order</th><th>Table</th><th>Placed</th><th>Items</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} onClick={() => setOpen(o)} style={{ cursor: 'pointer' }}>
                    <td><strong>{o.order_number}</strong></td>
                    <td>{o.table_number ?? '-'}</td>
                    <td>{fmtDateTime(o.created_at)}</td>
                    <td className="cf-muted">{o.items.reduce((n, l) => n + l.quantity, 0)} items</td>
                    <td className="num">{money(o.total_amount)}</td>
                    <td><StatusBadge status={o.order_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {open && (
        <Modal title={open.order_number} onClose={() => setOpen(null)}>
          <p className="cf-muted">{open.table_number} · {fmtDateTime(open.created_at)}</p>
          <p style={{ margin: '8px 0' }}><StatusBadge status={open.order_status} /></p>
          <ul className="ad-detail-list">
            {open.items.map((l, i) => <li key={i}><span>{l.quantity} × {l.item_name} <span className="cf-muted">@ {money(l.unit_price)}</span></span><strong>{money(l.subtotal)}</strong></li>)}
          </ul>
          {open.special_instructions && <div className="ad-order-note"><strong>Note:</strong> {open.special_instructions}</div>}
          <div className="ad-order-foot" style={{ marginTop: 14 }}><span>Total</span><span>{money(open.total_amount)}</span></div>
        </Modal>
      )}
    </>
  );
}
