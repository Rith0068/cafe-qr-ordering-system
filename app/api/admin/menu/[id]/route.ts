import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, requireAdmin, toRows } from '@/lib/cafe';
import { parseItem } from '@/lib/cafe-menu';
import { deleteFileOf } from '@/lib/storage';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

export async function PUT(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail('Item not found.', 404);
  const input = parseItem(await request.json().catch(() => ({})));
  if (typeof input === 'string') return fail(input);
  const db = await cafeDb();
  const [before, cat] = await db.batch(
    [
      { sql: 'SELECT image FROM menu_items WHERE id = ?', args: [id] },
      { sql: 'SELECT id FROM categories WHERE id = ?', args: [input.category_id] },
    ],
    'read'
  );
  if (before.rows.length === 0) return fail('Item not found.', 404);
  if (cat.rows.length === 0) return fail('Choose a category.');
  await db.execute({
    sql: `UPDATE menu_items SET category_id = ?, name = ?, description = ?, price = ?, image = ?, is_available = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
    args: [input.category_id, input.name, input.description, input.price, input.image, input.is_available, id],
  });
  const old = toRows<{ image: string | null }>(before)[0].image;
  if (old && old !== input.image) await deleteFileOf(old, ['admin']);
  return NextResponse.json({ ok: true });
}

// PATCH { is_available }: the quick on/off switch in the list.
export async function PATCH(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  const body = await request.json().catch(() => ({}));
  if (!Number.isInteger(id) || typeof body.is_available !== 'boolean') return fail('Invalid request.');
  const db = await cafeDb();
  const res = await db.execute({
    sql: 'UPDATE menu_items SET is_available = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ? RETURNING id',
    args: [body.is_available ? 1 : 0, id],
  });
  return res.rows.length ? NextResponse.json({ ok: true }) : fail('Item not found.', 404);
}

// Old orders keep their own copy of the item name and price, so deleting an item never changes them.
export async function DELETE(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail('Item not found.', 404);
  const db = await cafeDb();
  const res = await db.execute({ sql: 'DELETE FROM menu_items WHERE id = ? RETURNING image', args: [id] });
  const row = toRows<{ image: string | null }>(res)[0];
  if (!row) return fail('Item not found.', 404);
  if (row.image) await deleteFileOf(row.image, ['admin']);
  return NextResponse.json({ ok: true });
}
