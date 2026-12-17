import { NextRequest, NextResponse } from 'next/server';
import { getUserFromRequest } from '@/lib/auth-server';
import { isAdmin } from '@/lib/admin';

export const runtime = 'nodejs';

const answer = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * GET /api/me: who is signed in and whether they are an admin (lib/admin.ts),
 * for useAdmin. With no KOOMPI_OWNER_ID and no admin yet, the person asking
 * becomes the first admin here. 401 when signed out.
 */
export async function GET(request: NextRequest) {
  const user = await getUserFromRequest(request);
  if (!user) return answer({ error: 'Sign in first' }, 401);
  try {
    return answer({ user, isAdmin: await isAdmin(user, { claimFirst: true }) });
  } catch (error) {
    console.error('Me: could not check whether this person is an admin:', error);
    return answer({ error: 'Could not check your access. Try again.' }, 503);
  }
}
