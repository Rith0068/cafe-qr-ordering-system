import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, hashPassword, requireAdmin, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

async function requireSuperAdmin(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const row = toRows<{ role: string }>(await db.execute({
    sql: 'SELECT role FROM cafe_admins WHERE id = ?',
    args: [admin.id],
  }))[0];
  if (row?.role !== 'super_admin') return fail('Only the primary administrator can manage admin accounts.', 403);
  return { admin, db };
}

export async function GET(request: NextRequest) {
  const access = await requireSuperAdmin(request);
  if (access instanceof NextResponse) return access;
  const admins = toRows<{ id: number; username: string; email: string; role: string; created_at: string }>(
    await access.db.execute('SELECT id, username, email, role, created_at FROM cafe_admins ORDER BY id')
  );
  return NextResponse.json({ admins });
}

export async function POST(request: NextRequest) {
  const access = await requireSuperAdmin(request);
  if (access instanceof NextResponse) return access;
  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? '').trim().slice(0, 80);
  const email = String(body?.email ?? '').trim().toLowerCase().slice(0, 200);
  const password = String(body?.password ?? '');
  if (!name) return fail('Enter the administrator name.');
  if (!/^[A-Z0-9._%+-]+@gmail[.]com$/i.test(email)) return fail('Enter a valid Gmail address.');
  if (password.length < 10 || password.length > 200) return fail('Password must be at least 10 characters.');
  try {
    const result = await access.db.execute({
      sql: "INSERT INTO cafe_admins (username, email, password, role) VALUES (?, ?, ?, 'admin') RETURNING id, username, email, role, created_at",
      args: [name, email, hashPassword(password)],
    });
    return NextResponse.json({ admin: toRows(result)[0] }, { status: 201 });
  } catch (error) {
    if (String(error).toLowerCase().includes('unique')) return fail('This Gmail address already has an admin account.', 409);
    console.error('create admin account', error);
    return fail('Could not create the admin account.', 500);
  }
}

export async function DELETE(request: NextRequest) {
  const access = await requireSuperAdmin(request);
  if (access instanceof NextResponse) return access;
  const id = Number(request.nextUrl.searchParams.get('id'));
  if (!Number.isSafeInteger(id) || id <= 0) return fail('Choose a valid administrator.');
  if (id === access.admin.id) return fail('You cannot delete the account you are currently using.');
  const target = toRows<{ role: string }>(await access.db.execute({
    sql: 'SELECT role FROM cafe_admins WHERE id = ?',
    args: [id],
  }))[0];
  if (!target) return fail('Administrator not found.', 404);
  if (target.role === 'super_admin') return fail('The primary administrator account is protected.', 403);
  await access.db.execute({ sql: 'DELETE FROM cafe_admins WHERE id = ?', args: [id] });
  return NextResponse.json({ ok: true });
}
