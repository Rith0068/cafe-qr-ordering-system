import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, requireAdmin, toRows } from '@/lib/cafe';
import { parseItem } from '@/lib/cafe-menu';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const res = await db.execute(
    `SELECT m.id, m.category_id, c.name AS category_name, c.type AS category_type, m.name, m.description, m.price, m.image, m.is_available, m.is_sample, m.created_at, m.updated_at
     FROM menu_items m LEFT JOIN categories c ON c.id = m.category_id ORDER BY c.sort_order, m.category_id, m.id`
  );
  return NextResponse.json({ items: toRows(res) });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const input = parseItem(await request.json().catch(() => ({})));
  if (typeof input === 'string') return fail(input);
  const db = await cafeDb();
  const cat = await db.execute({ sql: 'SELECT id FROM categories WHERE id = ?', args: [input.category_id] });
  if (cat.rows.length === 0) return fail('Choose a category.');
  const res = await db.execute({
    sql: 'INSERT INTO menu_items (category_id, name, description, price, image, is_available) VALUES (?, ?, ?, ?, ?, ?) RETURNING id',
    args: [input.category_id, input.name, input.description, input.price, input.image, input.is_available],
  });
  return NextResponse.json({ id: toRows<{ id: number }>(res)[0].id }, { status: 201 });
}
