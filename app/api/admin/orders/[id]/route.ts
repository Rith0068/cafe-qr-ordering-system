import { NextRequest, NextResponse } from 'next/server';
import { ORDER_STATUSES, cafeDb, fail, requireAdmin, toRows, type OrderStatus } from '@/lib/cafe';

export const runtime = 'nodejs';

// PATCH { status }: move an order by hand to any status (drag it to a column, click a column, or finish it).
// Finished orders (completed or rejected) stay finished.

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  const body = await request.json().catch(() => ({}));
  const status = String(body.status ?? '') as OrderStatus;
  if (!Number.isInteger(id) || !(ORDER_STATUSES as readonly string[]).includes(status)) return fail('Invalid request.');
  const db = await cafeDb();
  const cur = toRows<{ order_status: OrderStatus }>(await db.execute({ sql: 'SELECT order_status FROM cafe_orders WHERE id = ?', args: [id] }))[0];
  if (!cur) return fail('Order not found.', 404);
  if (cur.order_status === 'completed' || cur.order_status === 'rejected') return fail('This order is already finished and cannot be moved.', 409);
  if (cur.order_status === status) return NextResponse.json({ ok: true });
  // The WHERE on the old status stops two staff members from clashing.
  const res = await db.execute({
    sql: 'UPDATE cafe_orders SET order_status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND order_status = ? RETURNING id',
    args: [status, id, cur.order_status],
  });
  return res.rows.length ? NextResponse.json({ ok: true }) : fail('Someone else just updated this order. Refresh and try again.', 409);
}
