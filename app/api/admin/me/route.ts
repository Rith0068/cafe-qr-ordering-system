import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const row = toRows<{ role: string }>(await db.execute({ sql: 'SELECT role FROM cafe_admins WHERE id = ?', args: [admin.id] }))[0];
  return NextResponse.json({ admin: { ...admin, role: row?.role ?? 'admin' } });
}
