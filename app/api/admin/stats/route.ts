import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, iso, ppDays, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const TODAY = "date(o.created_at, '+7 hours') = date('now', '+7 hours')";

// GET /api/admin/stats: the dashboard's numbers.
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  try {
    const db = await cafeDb();
    const [byStatus, menuCount, tableCount, recent, daily, top] = await db.batch(
      [
        { sql: `SELECT o.order_status s, COUNT(*) c, COALESCE(SUM(o.total_amount), 0) t FROM cafe_orders o WHERE ${TODAY} GROUP BY o.order_status`, args: [] },
        { sql: 'SELECT COUNT(*) c FROM menu_items', args: [] },
        { sql: 'SELECT COUNT(*) c FROM cafe_tables', args: [] },
        {
          sql: `SELECT o.id, o.order_number, o.total_amount, o.order_status, o.created_at, t.table_number
                FROM cafe_orders o LEFT JOIN cafe_tables t ON t.id = o.table_id ORDER BY o.id DESC LIMIT 8`,
          args: [],
        },
        {
          sql: `SELECT date(o.created_at, '+7 hours') d, COUNT(*) c,
                  COALESCE(SUM(CASE WHEN o.order_status = 'completed' THEN o.total_amount END), 0) s
                FROM cafe_orders o WHERE o.created_at >= datetime('now', '-15 days') AND o.order_status != 'rejected' GROUP BY d`,
          args: [],
        },
        {
          sql: `SELECT i.item_name n, SUM(i.quantity) q, SUM(i.subtotal) s FROM order_items i
                JOIN cafe_orders o ON o.id = i.order_id
                WHERE o.order_status != 'rejected' AND o.created_at >= datetime('now', '-30 days')
                GROUP BY i.item_name ORDER BY q DESC LIMIT 6`,
          args: [],
        },
      ],
      'read'
    );
    const st = new Map(toRows<{ s: string; c: number; t: number }>(byStatus).map((r) => [r.s, r]));
    const count = (s: string) => Number(st.get(s)?.c ?? 0);
    const totalToday = [...st.values()].reduce((n, r) => n + Number(r.c), 0) - count('rejected');
    const dayMap = new Map(toRows<{ d: string; c: number; s: number }>(daily).map((r) => [r.d, r]));
    return NextResponse.json({
      today: {
        orders: totalToday,
        pending: count('pending'),
        preparing: count('preparing'),
        completed: count('completed'),
        sales: Number(st.get('completed')?.t ?? 0),
      },
      menuItems: Number(toRows<{ c: number }>(menuCount)[0]?.c ?? 0),
      tables: Number(toRows<{ c: number }>(tableCount)[0]?.c ?? 0),
      recent: toRows<Record<string, unknown>>(recent).map((r) => ({ ...r, created_at: iso(r.created_at) })),
      series: ppDays(14).map((d) => ({ date: d, orders: Number(dayMap.get(d)?.c ?? 0), sales: Number(dayMap.get(d)?.s ?? 0) })),
      top: toRows(top),
    });
  } catch (e) {
    console.error('stats', e);
    return fail('Could not load the dashboard.', 500);
  }
}
