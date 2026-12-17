import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, newToken, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const res = await db.execute(
    'SELECT t.id, t.table_number, t.table_name, t.qr_code_token, t.status, t.created_at, (SELECT COUNT(*) FROM cafe_orders o WHERE o.table_id = t.id) AS order_count FROM cafe_tables t ORDER BY t.table_number'
  );
  return NextResponse.json({ tables: toRows(res) });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const body = await request.json().catch(() => ({}));
  const number = String(body.table_number ?? '').trim();
  const name = String(body.table_name ?? '').trim().slice(0, 60);
  const status = body.status === 'inactive' ? 'inactive' : 'active';
  if (!number || number.length > 30) return fail('Enter a table number (up to 30 characters).');
  const db = await cafeDb();
  try {
    const res = await db.execute({
      sql: 'INSERT INTO cafe_tables (table_number, table_name, qr_code_token, status) VALUES (?, ?, ?, ?) RETURNING id',
      args: [number, name || null, newToken(), status],
    });
    return NextResponse.json({ id: toRows<{ id: number }>(res)[0].id }, { status: 201 });
  } catch (e) {
    if (String(e).includes('UNIQUE')) return fail('A table with that number already exists.', 409);
    throw e;
  }
}
