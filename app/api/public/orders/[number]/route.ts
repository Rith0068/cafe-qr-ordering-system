import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, ensureCafe, fail, iso, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/public/orders/CF-...: order status for the customer's tracking page (the order number is the key).
export async function GET(_req: NextRequest, { params }: { params: Promise<{ number: string }> }) {
  const { number } = await params;
  if (!/^CF-[0-9]{6}-[0-9A-F]{6}$/.test(number)) return fail('Order not found.', 404);
  try {
    await ensureCafe();
    const db = await cafeDb();
    const [o, items] = await db.batch(
      [
        {
          sql: `SELECT o.order_number, o.total_amount, o.order_status, o.special_instructions, o.created_at, o.updated_at, t.table_number, t.table_name
                FROM cafe_orders o LEFT JOIN cafe_tables t ON t.id = o.table_id WHERE o.order_number = ?`,
          args: [number],
        },
        {
          sql: `SELECT i.item_name, i.quantity, i.unit_price, i.subtotal FROM order_items i
                JOIN cafe_orders o ON o.id = i.order_id WHERE o.order_number = ? ORDER BY i.id`,
          args: [number],
        },
      ],
      'read'
    );
    const order = toRows<Record<string, unknown>>(o)[0];
    if (!order) return fail('Order not found.', 404);
    return NextResponse.json(
      { order: { ...order, created_at: iso(order.created_at), updated_at: iso(order.updated_at), items: toRows(items) } },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    console.error('track order', e);
    return fail('Could not load your order.', 500);
  }
}
