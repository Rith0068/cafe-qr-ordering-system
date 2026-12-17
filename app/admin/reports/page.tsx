'use client';

import { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { BarChart, HBars } from '@/components/cafe/charts';
import { Empty } from '@/components/cafe/ui';
import { api, fmtDay, money, STATUS, type OrderStatus } from '@/lib/cafe-client';

interface Report {
  days: number;
  series: { date: string; orders: number; sales: number }[];
  totals: { orders: number; completed: number; rejected: number; sales: number; average: number };
  byCategory: { n: string; q: number; s: number }[];
  top: { n: string; q: number; s: number }[];
  byStatus: { s: OrderStatus; c: number }[];
}

export default function ReportsPage() {
  const [days, setDays] = useState(30);
  const [r, setR] = useState<Report | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setR(null);
    api<Report>(`/api/admin/reports?days=${days}`).then((d) => (setR(d), setError(null))).catch((e) => setError(e.message));
  }, [days]);

  return (
    <>
      <div className="ad-head">
        <div><h1>Sales reports</h1><p>Sales count completed orders. Rejected orders are left out.</p></div>
        <select className="cf-input" style={{ width: 'auto' }} value={days} onChange={(e) => setDays(Number(e.target.value))} aria-label="Period">
          {[7, 14, 30, 90].map((d) => <option key={d} value={d}>Last {d} days</option>)}
        </select>
      </div>
      {error && <Empty icon={<BarChart3 />} title="Could not load the report" hint={error} />}
      {!r && !error && <div className="cf-skel" style={{ height: 320 }} aria-busy="true" />}
      {r && (
        <>
          <div className="ad-stats">
            <div className="ad-stat is-hot"><span>Sales</span><strong>{money(r.totals.sales)}</strong></div>
            <div className="ad-stat"><span>Orders</span><strong>{r.totals.orders}</strong></div>
            <div className="ad-stat"><span>Completed</span><strong>{r.totals.completed}</strong></div>
            <div className="ad-stat"><span>Average order</span><strong>{money(r.totals.average)}</strong></div>
            <div className="ad-stat"><span>Rejected</span><strong>{r.totals.rejected}</strong></div>
          </div>
          <section className="ad-panel" style={{ marginBottom: 18 }}>
            <h2>Sales per day</h2>
            <BarChart label={`Sales per day, last ${r.days} days`} data={r.series.map((d) => ({ label: fmtDay(d.date), value: d.sales }))} format={money} />
          </section>
          <section className="ad-panel" style={{ marginBottom: 18 }}>
            <h2>Orders per day</h2>
            <BarChart label={`Orders per day, last ${r.days} days`} data={r.series.map((d) => ({ label: fmtDay(d.date), value: d.orders }))} height={160} />
          </section>
          <div className="ad-cols" style={{ gridTemplateColumns: undefined }}>
            <section className="ad-panel">
              <h2>Top items by sales</h2>
              {r.top.length === 0 ? <p className="cf-muted">No completed orders in this period.</p> : <HBars rows={r.top.map((t) => ({ label: t.n, value: Number(t.s), text: `${money(t.s)} · ${t.q} sold` }))} />}
            </section>
            <section className="ad-panel">
              <h2>Sales by category</h2>
              {r.byCategory.length === 0 ? <p className="cf-muted">No completed orders in this period.</p> : <HBars rows={r.byCategory.map((t) => ({ label: t.n, value: Number(t.s), text: money(t.s) }))} />}
            </section>
          </div>
          <section className="ad-panel">
            <h2>Orders by status</h2>
            <div className="ad-actions">
              {r.byStatus.length === 0 ? <p className="cf-muted">No orders in this period.</p> : r.byStatus.map((s) => <span key={s.s} className={`cf-badge ${STATUS[s.s].cls}`}>{STATUS[s.s].label}: {s.c}</span>)}
            </div>
          </section>
        </>
      )}
    </>
  );
}
