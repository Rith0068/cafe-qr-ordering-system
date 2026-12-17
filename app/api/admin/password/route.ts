import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, hashPassword, requireAdmin, toRows, verifyPassword } from '@/lib/cafe';

export const runtime = 'nodejs';

// POST /api/admin/password { current, next }
export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail('Invalid request.');
  }
  const current = String(body.current ?? '');
  const next = String(body.next ?? '');
  if (next.length < 10 || next.length > 200) return fail('The new password needs at least 10 characters.');
  const db = await cafeDb();
  const row = toRows<{ password: string }>(await db.execute({ sql: 'SELECT password FROM cafe_admins WHERE id = ?', args: [admin.id] }))[0];
  if (!row || !verifyPassword(current, row.password)) return fail('Your current password is not right.', 403);
  await db.execute({ sql: 'UPDATE cafe_admins SET password = ? WHERE id = ?', args: [hashPassword(next), admin.id] });
  return NextResponse.json({ ok: true });
}
