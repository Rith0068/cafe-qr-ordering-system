import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, ppDays, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/reports?days=30: sales information for a period. Sales count completed orders only.
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const asked = Number(request.nextUrl.searchParams.get('days'));
  const days = [7, 14, 30, 90].includes(asked) ? asked : 30;
  const since = `-${days} days`;
  try {
    const db = await cafeDb();
    const [daily, totals, byCategory, top, byStatus] = await db.batch(
      [
        {
          sql: `SELECT date(created_at, '+7 hours') d, COUNT(*) c,
                  COALESCE(SUM(CASE WHEN order_status = 'completed' THEN total_amount END), 0) s
                FROM cafe_orders WHERE created_at >= datetime('now', ?) AND order_status != 'rejected' GROUP BY d`,
          args: [since],
        },
        {
          sql: `SELECT COUNT(*) orders,
                  COALESCE(SUM(CASE WHEN order_status = 'completed' THEN 1 END), 0) completed,
                  COALESCE(SUM(CASE WHEN order_status = 'completed' THEN total_amount END), 0) sales,
                  COALESCE(SUM(CASE WHEN order_status = 'rejected' THEN 1 END), 0) rejected
                FROM cafe_orders WHERE created_at >= datetime('now', ?)`,
          args: [since],
        },
        {
          sql: `SELECT COALESCE(c.name, 'Other') n, SUM(i.quantity) q, SUM(i.subtotal) s
                FROM order_items i JOIN cafe_orders o ON o.id = i.order_id
                LEFT JOIN menu_items m ON m.id = i.menu_item_id LEFT JOIN categories c ON c.id = m.category_id
                WHERE o.order_status = 'completed' AND o.created_at >= datetime('now', ?) GROUP BY n ORDER BY s DESC`,
          args: [since],
        },
        {
          sql: `SELECT i.item_name n, SUM(i.quantity) q, SUM(i.subtotal) s FROM order_items i
                JOIN cafe_orders o ON o.id = i.order_id
                WHERE o.order_status = 'completed' AND o.created_at >= datetime('now', ?) GROUP BY i.item_name ORDER BY s DESC LIMIT 10`,
          args: [since],
        },
        {
          sql: `SELECT order_status s, COUNT(*) c FROM cafe_orders WHERE created_at >= datetime('now', ?) GROUP BY order_status`,
          args: [since],
        },
      ],
      'read'
    );
    const dayMap = new Map(toRows<{ d: string; c: number; s: number }>(daily).map((r) => [r.d, r]));
    const t = toRows<{ orders: number; completed: number; sales: number; rejected: number }>(totals)[0];
    const sales = Number(t?.sales ?? 0);
    const completed = Number(t?.completed ?? 0);
    return NextResponse.json({
      days,
      series: ppDays(days).map((d) => ({ date: d, orders: Number(dayMap.get(d)?.c ?? 0), sales: Number(dayMap.get(d)?.s ?? 0) })),
      totals: { orders: Number(t?.orders ?? 0), completed, rejected: Number(t?.rejected ?? 0), sales, average: completed ? sales / completed : 0 },
      byCategory: toRows(byCategory),
      top: toRows(top),
      byStatus: toRows(byStatus),
    });
  } catch (e) {
    console.error('reports', e);
    return fail('Could not load the report.', 500);
  }
}
