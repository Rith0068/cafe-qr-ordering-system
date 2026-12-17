import { NextRequest, NextResponse } from 'next/server';
import { randomBytes } from 'crypto';
import { cafeDb, crossSite, ensureCafe, fail, money2, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';

type Line = { menuItemId?: unknown; quantity?: unknown };

// POST /api/public/orders: a customer places an order for the table their QR code names.
// Everything is checked here: the table, availability, quantities, and prices come from the database, never the browser.
export async function POST(request: NextRequest) {
  if (crossSite(request)) return fail('Request refused.', 403);
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail('Invalid request.');
  }
  const token = typeof body.table === 'string' ? body.table.slice(0, 64) : '';
  const note = typeof body.note === 'string' ? body.note.trim().slice(0, 300) : '';
  const raw = Array.isArray(body.items) ? (body.items as Line[]) : [];
  if (!token) return fail('Scan the QR code on your table to order.');
  if (raw.length === 0 || raw.length > 40) return fail('Your cart is empty.');

  const wanted = new Map<number, number>();
  for (const l of raw) {
    const id = Number(l?.menuItemId);
    const qty = Number(l?.quantity);
    if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return fail('One of the items in your cart is not valid.');
    }
    const total = (wanted.get(id) ?? 0) + qty;
    if (total > 20) return fail('You can order up to 20 of one item.');
    wanted.set(id, total);
  }

  try {
    await ensureCafe();
    const db = await cafeDb();
    const ids = [...wanted.keys()];
    const [tRes, iRes] = await db.batch(
      [
        { sql: 'SELECT id, table_number, table_name, status FROM cafe_tables WHERE qr_code_token = ?', args: [token] },
        { sql: `SELECT id, name, price, is_available FROM menu_items WHERE id IN (${ids.map(() => '?').join(',')})`, args: ids },
      ],
      'read'
    );
    const table = toRows<{ id: number; status: string }>(tRes)[0];
    if (!table) return fail('This QR code is not valid. Please ask the staff for help.', 404);
    if (table.status !== 'active') return fail('This table is not taking orders right now. Please ask the staff.', 403);

    const found = new Map(toRows<{ id: number; name: string; price: number; is_available: number }>(iRes).map((r) => [Number(r.id), r]));
    const lines: { id: number; name: string; qty: number; price: number; sub: number }[] = [];
    for (const [id, qty] of wanted) {
      const it = found.get(id);
      if (!it) return fail('An item in your cart is no longer on the menu.', 409);
      if (!it.is_available) return fail(`${it.name} is sold out. Please remove it from your cart.`, 409);
      const price = Number(it.price);
      lines.push({ id, name: String(it.name), qty, price, sub: money2(price * qty) });
    }
    const total = money2(lines.reduce((s, l) => s + l.sub, 0));

    const day = new Date(Date.now() + 7 * 3600e3).toISOString().slice(2, 10).replace(/-/g, '');
    const rand = randomBytes(3).toString('hex').toUpperCase();
    const orderNumber = `CF-${day}-${rand}`;

    // One batch: the order and all its lines are saved together or not at all.
    await db.batch(
      [
        {
          sql: 'INSERT INTO cafe_orders (order_number, table_id, total_amount, special_instructions) VALUES (?, ?, ?, ?)',
          args: [orderNumber, table.id, total, note || null],
        },
        ...lines.map((l) => ({
          sql: 'INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, unit_price, subtotal) VALUES ((SELECT id FROM cafe_orders WHERE order_number = ?), ?, ?, ?, ?, ?)',
          args: [orderNumber, l.id, l.name, l.qty, l.price, l.sub],
        })),
      ],
      'write'
    );
    return NextResponse.json({ orderNumber }, { status: 201 });
  } catch (e) {
    console.error('place order', e);
    return fail('We could not place your order. Please try again.', 500);
  }
}
