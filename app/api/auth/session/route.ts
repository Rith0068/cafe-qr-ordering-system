import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { RENEW_AFTER_MS, createSession, readSession } from '@/lib/session';
import { TELEGRAM_KEY_PREFIX, movedTo, sessionUser } from '@/lib/users';

export const runtime = 'nodejs';

const answer = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/**
 * A fresh 30-day session for a signed-in person, so someone who keeps using
 * the app never has to sign in again (lib/auth.ts asks for it once a page
 * load). A session of someone from Telegram whose account was since joined
 * into their KOOMPI ID one (lib/users.ts) gets that account's session, with
 * moved: true (the page reloads on it). 401 when the session is missing,
 * expired or not this app's.
 */
export async function POST(request: NextRequest) {
  const header = request.headers.get('authorization') ?? '';
  const claims = header.startsWith('Bearer ') ? readSession(header.slice('Bearer '.length)) : null;
  if (!claims) return answer({ error: 'Sign in again' }, 401);

  const key = claims.user._id;
  if (typeof key === 'string' && key.startsWith(TELEGRAM_KEY_PREFIX)) {
    try {
      const db = await getDb();
      const row = db ? await movedTo(db, key) : null;
      if (row) {
        const user = sessionUser(row);
        return answer({ token: createSession(user), user, moved: true });
      }
    } catch (error) {
      console.error('Session: could not check whether this account was joined into another:', error);
    }
  }
  const token = Date.now() - claims.iat > RENEW_AFTER_MS ? createSession(claims.user) : null;
  return answer({ token });
}
