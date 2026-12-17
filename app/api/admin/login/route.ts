import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, SESSION_SECONDS, burnPasswordCheck, cafeDb, crossSite, ensureCafe, fail, signToken, toRows, verifyPassword } from '@/lib/cafe';

export const runtime = 'nodejs';

// Failed attempts per address: 8 in 10 minutes, then a pause.
const attempts = new Map<string, { n: number; t: number }>();
const WINDOW = 10 * 60e3;

export async function POST(request: NextRequest) {
  if (crossSite(request)) return fail('Request refused.', 403);
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown';
  const now = Date.now();
  const rec = attempts.get(ip);
  if (rec && now - rec.t < WINDOW && rec.n >= 8) return fail('Too many attempts. Try again in a few minutes.', 429);

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return fail('Invalid request.');
  }
  const email = String(body.email ?? '').trim().toLowerCase().slice(0, 200);
  const password = String(body.password ?? '').slice(0, 200);
  if (!email || !password) return fail('Enter your email and password.');

  try {
    await ensureCafe();
    const db = await cafeDb();
    const res = await db.execute({ sql: 'SELECT id, email, password, role FROM cafe_admins WHERE email = ?', args: [email] });
    const admin = toRows<{ id: number; email: string; password: string; role: string }>(res)[0];
    const ok = admin ? verifyPassword(password, admin.password) : (burnPasswordCheck(password), false);
    if (!ok || !admin) {
      attempts.set(ip, { n: rec && now - rec.t < WINDOW ? rec.n + 1 : 1, t: rec && now - rec.t < WINDOW ? rec.t : now });
      return fail('Wrong email or password.', 401);
    }
    attempts.delete(ip);
    const res2 = NextResponse.json({ ok: true, email: admin.email, role: admin.role });
    res2.cookies.set(ADMIN_COOKIE, signToken({ sub: Number(admin.id), email: admin.email }), {
      httpOnly: true,
      secure: true,
      sameSite: 'lax',
      path: '/',
      maxAge: SESSION_SECONDS,
    });
    return res2;
  } catch (e) {
    console.error('login', e);
    return fail('Login is not available right now.', 503);
  }
}
