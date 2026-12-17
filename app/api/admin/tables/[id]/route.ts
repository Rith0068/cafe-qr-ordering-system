import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, newToken, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';

type Ctx = { params: Promise<{ id: string }> };

// PUT { table_number, table_name, status, regenerate? }: regenerate makes a new QR token, so the old printed code stops working.
export async function PUT(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  const body = await request.json().catch(() => ({}));
  const number = String(body.table_number ?? '').trim();
  const name = String(body.table_name ?? '').trim().slice(0, 60);
  const status = body.status === 'inactive' ? 'inactive' : 'active';
  if (!Number.isInteger(id)) return fail('Table not found.', 404);
  if (!number || number.length > 30) return fail('Enter a table number (up to 30 characters).');
  const db = await cafeDb();
  try {
    const res = await db.execute({
      sql: `UPDATE cafe_tables SET table_number = ?, table_name = ?, status = ?${body.regenerate ? ', qr_code_token = ?' : ''} WHERE id = ? RETURNING id`,
      args: body.regenerate ? [number, name || null, status, newToken(), id] : [number, name || null, status, id],
    });
    return toRows(res).length ? NextResponse.json({ ok: true }) : fail('Table not found.', 404);
  } catch (e) {
    if (String(e).includes('UNIQUE')) return fail('A table with that number already exists.', 409);
    throw e;
  }
}

export async function DELETE(request: NextRequest, { params }: Ctx) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = Number((await params).id);
  if (!Number.isInteger(id)) return fail('Table not found.', 404);
  const db = await cafeDb();
  const used = toRows<{ c: number }>(await db.execute({ sql: 'SELECT COUNT(*) c FROM cafe_orders WHERE table_id = ?', args: [id] }))[0];
  if (Number(used?.c) > 0) return fail('This table has order history. Set it to inactive instead of deleting it.', 409);
  await db.execute({ sql: 'DELETE FROM cafe_tables WHERE id = ?', args: [id] });
  return NextResponse.json({ ok: true });
}
