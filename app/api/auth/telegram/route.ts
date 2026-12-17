import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { canSignSessions, createSession } from '@/lib/session';
import { checkInitData, telegramBotId } from '@/lib/telegram-sign-in';
import { sessionUser, signInWithTelegram } from '@/lib/users';

export const runtime = 'nodejs';

const answer = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

/** Tries per minute, by address and by Telegram account: enough for anyone, not for a flood. */
const WINDOW_MS = 60_000;
const tries = new Map<string, { count: number; until: number }>();
function tooOften(key: string, max: number, now = Date.now()): boolean {
  if (tries.size > 10_000) for (const [k, v] of tries) if (v.until <= now) tries.delete(k);
  const seen = tries.get(key);
  if (!seen || seen.until <= now) {
    tries.set(key, { count: 1, until: now + WINDOW_MS });
    return false;
  }
  seen.count += 1;
  return seen.count > max;
}

/**
 * Sign in inside Telegram (lib/auth.ts): the Mini App sends what Telegram
 * signed for it (initData), this server checks Telegram's signature for the
 * app's bot (TELEGRAM_BOT_ID, set by KOOMPI Cloud's add_telegram) and signs
 * the person in on their row (lib/users.ts), with the app's own session. No
 * KOOMPI ID page and no call to anyone. 404 when no bot is linked to the app,
 * 401 when Telegram did not sign it (or over an hour ago); then the app shows
 * KOOMPI ID's page instead.
 */
export async function POST(request: NextRequest) {
  const botId = telegramBotId();
  if (!botId) return answer({ error: 'telegram_not_set_up', message: 'No Telegram bot opens this app yet: KOOMPI Cloud\'s add_telegram links one.' }, 404);
  const address = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim() || 'unknown';
  if (tooOften(`address:${address}`, 30)) return answer({ error: 'too_many_tries', message: 'Try again in a minute.' }, 429);

  const body = (await request.json().catch(() => null)) as { initData?: unknown } | null;
  const check = checkInitData(body?.initData, botId);
  if (!check.ok) return answer({ error: `telegram_${check.reason}`, message: 'Telegram did not sign this sign-in for this app\'s bot, or it is over an hour old: open the app from the bot again.' }, 401);
  if (tooOften(`telegram:${check.user.id}`, 10)) return answer({ error: 'too_many_tries', message: 'Try again in a minute.' }, 429);

  if (!canSignSessions()) {
    console.error('Telegram sign-in: no key to sign the app\'s session (KOOMPI_PROVIDER_CLIENT_SECRET or KOOMPI_SESSION_SECRET, 16 characters or more)');
    return answer({ error: 'not_set_up', message: 'This app can\'t sign people in with Telegram yet.' }, 503);
  }
  const db = await getDb();
  if (!db) return answer({ error: 'database_error', message: 'Try again in a moment.' }, 503);

  try {
    const user = sessionUser(await signInWithTelegram(db, check.user));
    return answer({ token: createSession(user), user });
  } catch (error) {
    console.error('Telegram sign-in: could not keep the person in the users table:', error);
    return answer({ error: 'database_error', message: 'Try again in a moment.' }, 503);
  }
}
