'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { BarChart3 } from 'lucide-react';
import { BarChart, HBars } from '@/components/cafe/charts';
import { Empty, StatusBadge } from '@/components/cafe/ui';
import { api, fmtDay, fmtDateTime, money, type OrderStatus } from '@/lib/cafe-client';

interface Stats {
  today: { orders: number; pending: number; preparing: number; completed: number; sales: number };
  menuItems: number;
  tables: number;
  recent: { id: number; order_number: string; table_number: string | null; total_amount: number; order_status: OrderStatus; created_at: string }[];
  series: { date: string; orders: number; sales: number }[];
  top: { n: string; q: number; s: number }[];
}

export default function Dashboard() {
  const [s, setS] = useState<Stats | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let stop = false;
    const load = () => api<Stats>('/api/admin/stats').then((d) => !stop && (setS(d), setError(null))).catch((e) => !stop && setError(e.message));
    load();
    const t = setInterval(load, 15000);
    return () => { stop = true; clearInterval(t); };
  }, []);

  if (error && !s) return <Empty icon={<BarChart3 />} title="Could not load the dashboard" hint={error} />;
  if (!s) return <div className="cf-skel" style={{ height: 320 }} aria-busy="true" />;

  const cards: [string, string | number, boolean?][] = [
    ['Orders today', s.today.orders],
    ['Pending orders', s.today.pending, s.today.pending > 0],
    ['Preparing', s.today.preparing],
    ['Completed', s.today.completed],
    ['Sales today', money(s.today.sales)],
    ['Menu items', s.menuItems],
    ['Tables', s.tables],
  ];

  return (
    <>
      <div className="ad-head">
        <div><h1>Dashboard</h1><p>How the cafe is doing today.</p></div>
        <Link href="/admin/orders" className="cf-btn">Open live orders</Link>
      </div>

      <div className="ad-stats">
        {cards.map(([label, value, hot]) => (
          <div key={label} className={`ad-stat ${hot ? 'is-hot' : ''}`}><span>{label}</span><strong>{value}</strong></div>
        ))}
      </div>

      <div className="ad-cols">
        <section className="ad-panel">
          <h2>Sales, last 14 days</h2>
          <BarChart label="Sales per day for the last 14 days" data={s.series.map((d) => ({ label: fmtDay(d.date), value: d.sales }))} format={money} />
        </section>
        <section className="ad-panel">
          <h2>Best sellers, last 30 days</h2>
          {s.top.length === 0 ? <p className="cf-muted">No orders yet.</p> : <HBars rows={s.top.map((t) => ({ label: t.n, value: Number(t.q), text: `${t.q} sold` }))} />}
        </section>
      </div>

      <section className="ad-panel">
        <h2>Recent orders</h2>
        {s.recent.length === 0 ? (
          <p className="cf-muted">Orders will appear here as soon as customers place them.</p>
        ) : (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Order</th><th>Table</th><th>Time</th><th className="num">Total</th><th>Status</th></tr></thead>
              <tbody>
                {s.recent.map((o) => (
                  <tr key={o.id}>
                    <td><strong>{o.order_number}</strong></td>
                    <td>{o.table_number ?? '-'}</td>
                    <td>{fmtDateTime(o.created_at)}</td>
                    <td className="num">{money(o.total_amount)}</td>
                    <td><StatusBadge status={o.order_status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
