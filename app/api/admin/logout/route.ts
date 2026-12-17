import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_COOKIE, crossSite, fail } from '@/lib/cafe';

export const runtime = 'nodejs';

export async function POST(request: NextRequest) {
  if (crossSite(request)) return fail('Request refused.', 403);
  const res = NextResponse.json({ ok: true });
  res.cookies.set(ADMIN_COOKIE, '', { httpOnly: true, secure: true, sameSite: 'lax', path: '/', maxAge: 0 });
  return res;
}
