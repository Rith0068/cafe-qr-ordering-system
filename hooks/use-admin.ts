'use client';

import { useCallback, useEffect, useState } from 'react';
import { getToken } from '@/lib/auth';
import { getMe } from '@/lib/api';
import { useAuth } from '@/hooks/use-auth';
import type { AuthUser } from '@/lib/types';

type Me = Awaited<ReturnType<typeof getMe>>;

/** One question to GET /api/me per session and page load, however many parts of the page ask; a failed one is asked again. */
let asked: { token: string; answer: Promise<Me> } | null = null;
function askMe(again: boolean): Promise<Me> {
  const token = getToken() ?? '';
  if (!again && asked?.token === token) return asked.answer;
  const answer = getMe();
  asked = { token, answer };
  answer.catch(() => {
    if (asked?.answer === answer) asked = null;
  });
  return answer;
}

/**
 * Whether the person signed in is one of the app's admins, as the server
 * says (GET /api/me, lib/admin.ts). `ready` is false until it knows; `user`
 * is null when signed out (or the session ended); `error` when the server
 * could not be asked (retry asks again). This only decides what to show:
 * every admin API route checks again with requireAdmin.
 */
export function useAdmin(): { isAdmin: boolean; ready: boolean; user: AuthUser | null; error: boolean; retry: () => void } {
  const { user, ready: signInKnown } = useAuth();
  const signedIn = !!user;
  const [attempt, setAttempt] = useState(0);
  const [answer, setAnswer] = useState<{ attempt: number; me: Me; error: boolean } | null>(null);

  useEffect(() => {
    if (!signedIn) return;
    let live = true;
    askMe(attempt > 0).then(
      (me) => {
        if (live) setAnswer({ attempt, me, error: false });
      },
      () => {
        if (live) setAnswer({ attempt, me: null, error: true });
      },
    );
    return () => {
      live = false;
    };
  }, [signedIn, attempt]);

  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  if (!signInKnown) return { isAdmin: false, ready: false, user: null, error: false, retry };
  if (!user) return { isAdmin: false, ready: true, user: null, error: false, retry };
  if (!answer || answer.attempt !== attempt) return { isAdmin: false, ready: false, user, error: false, retry };
  if (answer.error) return { isAdmin: false, ready: true, user, error: true, retry };
  if (!answer.me) return { isAdmin: false, ready: true, user: null, error: false, retry };
  return { isAdmin: answer.me.isAdmin, ready: true, user: answer.me.user, error: false, retry };
}
