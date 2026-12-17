import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  const body = await request.json().catch(() => ({}));
  const name = String(body.name ?? '').trim();
  const description = String(body.description ?? '').trim().slice(0, 200);
  const type = ['drinks', 'food', 'desserts', 'snacks', 'other'].includes(body.type) ? body.type : 'other';
  if (!Number.isInteger(id)) return fail('Category not found.', 404);
  if (!name || name.length > 60) return fail('Enter a category name (up to 60 characters).');
  const db = await cafeDb();
  const res = await db.execute({
    sql: 'UPDATE categories SET name = ?, description = ?, type = ? WHERE id = ? RETURNING id, name, description, type, sort_order',
    args: [name, description || null, type, id],
  });
  const row = toRows(res)[0];
  return row ? NextResponse.json({ category: row }) : fail('Category not found.', 404);
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail('Category not found.', 404);
  const db = await cafeDb();
  const used = toRows<{ c: number }>(await db.execute({ sql: 'SELECT COUNT(*) c FROM menu_items WHERE category_id = ?', args: [id] }))[0];
  if (Number(used?.c) > 0) return fail('This category still has menu items. Move or delete them first.', 409);
  await db.execute({ sql: 'DELETE FROM categories WHERE id = ?', args: [id] });
  return NextResponse.json({ ok: true });
}
