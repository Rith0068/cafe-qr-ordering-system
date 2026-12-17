import { NextRequest, NextResponse } from 'next/server';
import { ORDER_STATUSES, cafeDb, fail, iso, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/admin/orders?active=1&status=&q=&from=&to=&limit=: orders with their lines, newest first.
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const sp = request.nextUrl.searchParams;
  const where: string[] = [];
  const args: (string | number)[] = [];
  if (sp.get('active') === '1') where.push("o.order_status IN ('pending', 'accepted', 'preparing', 'ready')");
  const status = sp.get('status');
  if (status && (ORDER_STATUSES as readonly string[]).includes(status)) {
    where.push('o.order_status = ?');
    args.push(status);
  }
  const q = sp.get('q')?.trim().slice(0, 40);
  if (q) {
    where.push('(o.order_number LIKE ? OR t.table_number LIKE ? OR t.table_name LIKE ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`);
  }
  const from = sp.get('from');
  const to = sp.get('to');
  if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
    where.push("date(o.created_at, '+7 hours') >= ?");
    args.push(from);
  }
  if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
    where.push("date(o.created_at, '+7 hours') <= ?");
    args.push(to);
  }
  const limit = Math.min(Math.max(Number(sp.get('limit')) || 100, 1), 300);
  try {
    const db = await cafeDb();
    const res = await db.execute({
      sql: `SELECT o.id, o.order_number, o.table_id, o.total_amount, o.order_status, o.special_instructions, o.created_at, o.updated_at, t.table_number, t.table_name
            FROM cafe_orders o LEFT JOIN cafe_tables t ON t.id = o.table_id
            ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY o.id DESC LIMIT ?`,
      args: [...args, limit],
    });
    const orders = toRows<Record<string, unknown>>(res);
    const ids = orders.map((o) => Number(o.id));
    const lines = ids.length
      ? toRows<Record<string, unknown>>(
          await db.execute({
            sql: `SELECT id, order_id, menu_item_id, item_name, quantity, unit_price, subtotal FROM order_items WHERE order_id IN (${ids.map(() => '?').join(',')}) ORDER BY id`,
            args: ids,
          })
        )
      : [];
    const byOrder = new Map<number, Record<string, unknown>[]>();
    for (const l of lines) {
      const k = Number(l.order_id);
      byOrder.set(k, [...(byOrder.get(k) ?? []), l]);
    }
    return NextResponse.json({
      orders: orders.map((o) => ({ ...o, created_at: iso(o.created_at), updated_at: iso(o.updated_at), items: byOrder.get(Number(o.id)) ?? [] })),
    });
  } catch (e) {
    console.error('orders', e);
    return fail('Could not load orders.', 500);
  }
}
