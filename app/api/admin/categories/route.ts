import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const res = await db.execute(
    'SELECT c.id, c.name, c.description, c.type, c.sort_order, (SELECT COUNT(*) FROM menu_items m WHERE m.category_id = c.id) AS item_count FROM categories c ORDER BY c.sort_order, c.id'
  );
  return NextResponse.json({ categories: toRows(res) });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? '').trim();
  const description = String(body.description ?? '').trim().slice(0, 200);
  const type = ['drinks', 'food', 'desserts', 'snacks', 'other'].includes(body.type) ? body.type : 'other';
  if (!name || name.length > 60) return fail('Enter a category name (up to 60 characters).');
  const db = await cafeDb();
  const res = await db.execute({
    sql: 'INSERT INTO categories (name, description, type, sort_order) VALUES (?, ?, ?, (SELECT COALESCE(MAX(sort_order), 0) + 1 FROM categories)) RETURNING id, name, description, type, sort_order',
    args: [name, description || null, type],
  });
  return NextResponse.json({ category: toRows(res)[0] }, { status: 201 });
}
