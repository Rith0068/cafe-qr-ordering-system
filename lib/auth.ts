/**
 * Sign in with KOOMPI ID, through KOOMPI Cloud (set up for the app when it is
 * deployed or previewed there).
 */

import { isTelegram, telegramApp } from '@/lib/telegram';

export const config = {
  clientId: process.env.NEXT_PUBLIC_KOOMPI_PROVIDER_CLIENT_ID || '',
  redirectUri: process.env.NEXT_PUBLIC_KOOMPI_PROVIDER_REDIRECT_URI || '',
  apiBaseUrl: process.env.NEXT_PUBLIC_KOOMPI_API_BASE_URL || 'https://api-kconsole.koompi.cloud',
};

/** The sign-in this browser started (its state and when): the callback keeps only that one. */
export const PENDING_SIGN_IN = 'koompi_sign_in';
/** How the callback (app/api/auth/callback) hands the sign-in back to the window that asked for it. */
export const SIGN_IN_MESSAGE = 'koompi-sign-in';
/** The last sign-in this browser finished, { state, at }: an action waiting on sign-in (lib/require-sign-in.ts) goes on only after its own. */
export const SIGNED_IN = 'koompi_signed_in';
/** How long a sign-in may take before it is no longer taken. */
export const SIGN_IN_TTL_MS = 10 * 60 * 1000;

/**
 * KOOMPI Cloud's sign-in page for this app, carrying the state the callback
 * checks. It comes back with a one-time code that only this app's server can
 * swap for the tokens (app/api/auth/callback), so no token is ever in an
 * address: browser history, logs or a Referer.
 */
export const loginUrl = (state: string) =>
  `${config.apiBaseUrl}/api/provider/auth/${config.clientId}?state=${encodeURIComponent(state)}&response_type=code${config.redirectUri ? `&redirect_uri=${encodeURIComponent(config.redirectUri)}` : ''}`;

export interface SignIn { accessToken?: string; refreshToken?: string; user?: string; state?: string }

/**
 * Keep a sign-in handed back by the callback, if this browser started it (its
 * state, within 10 minutes). True when kept.
 */
export function acceptSignIn(data: SignIn): boolean {
  if (typeof window === 'undefined' || !data?.accessToken) return false;
  let pending: { state?: string; at?: number } | null = null;
  try { pending = JSON.parse(window.localStorage.getItem(PENDING_SIGN_IN) ?? 'null'); } catch { pending = null; }
  if (!pending?.state || !pending.at || Date.now() - pending.at > SIGN_IN_TTL_MS) return false;
  // KOOMPI Cloud hands the state back (older versions did not): when it does, it must be this one.
  if (data.state && data.state !== pending.state) return false;
  window.localStorage.setItem('access_token', data.accessToken);
  window.localStorage.setItem('refresh_token', data.refreshToken ?? '');
  window.localStorage.setItem('user', data.user ?? 'null');
  window.localStorage.setItem(SIGNED_IN, JSON.stringify({ state: pending.state, at: Date.now() }));
  window.localStorage.removeItem(PENDING_SIGN_IN);
  return true;
}

/**
 * Sign in with KOOMPI ID, in a popup: KOOMPI ID's page can't open inside a
 * frame (KOOMPI Cloud's live preview shows the app in one), and the app keeps
 * its place. The callback hands the sign-in back to this window, which
 * reloads signed in. Where popups are blocked, the whole page goes to KOOMPI
 * ID and comes back to the same page instead (inside a frame it can't: it
 * says to allow them). In Telegram it signs in with Telegram on this app's
 * own server, without KOOMPI ID's page. For a button whose action needs an account, use
 * requireSignIn (lib/require-sign-in.ts): it signs in, then the action goes on.
 */
export const login = () => {
  startSignIn();
};

/**
 * What login does: the sign-in's state, or null when it could not start.
 * beforeLeaving: what must be saved before this page goes to KOOMPI ID or
 * reloads signed in (requireSignIn's photos).
 */
export function startSignIn(beforeLeaving?: Promise<unknown>): string | null {
  if (typeof window === 'undefined') return null;
  if (!config.clientId || !config.apiBaseUrl) {
    alert('Sign-in is not set up yet: it is, once the app is deployed or previewed on KOOMPI Cloud.');
    return null;
  }
  const state = crypto.randomUUID();
  const framed = window.self !== window.top;
  // back: the page to come back to from a full-page sign-in (app/api/auth/callback).
  const back = window.location.pathname + window.location.search;
  if (isTelegram()) {
    const fullPage = () => {
      window.localStorage.setItem(PENDING_SIGN_IN, JSON.stringify({ state, at: Date.now(), back }));
      void Promise.resolve(beforeLeaving).finally(() => { window.location.href = loginUrl(state); });
      return state;
    };
    if (telegramTried() !== 'failed') {
      window.localStorage.setItem(PENDING_SIGN_IN, JSON.stringify({ state, at: Date.now(), back }));
      void telegramSignIn().then((signIn) => {
        if (signIn) {
          if (acceptSignIn({ ...signIn, state })) void Promise.resolve(beforeLeaving).finally(() => window.location.reload());
        } else if (framed) popupSignIn(state, back, beforeLeaving, framed);
        else fullPage();
      });
      return state;
    }
    // Telegram's own app: a popup would leave it, so KOOMPI ID's page opens in the app's place.
    if (!framed) return fullPage();
  }
  return popupSignIn(state, back, beforeLeaving, framed);
}

/** Set once the app has tried to sign in with Telegram in this visit; 'failed' when it couldn't. */
const TELEGRAM_TRIED = 'koompi_telegram_sign_in';
function telegramTried(): string | null {
  try {
    return window.sessionStorage.getItem(TELEGRAM_TRIED);
  } catch {
    return 'failed';
  }
}
function markTelegram(value: 'tried' | 'failed') {
  try {
    window.sessionStorage.setItem(TELEGRAM_TRIED, value);
  } catch {}
}

/**
 * In Telegram (lib/telegram.ts), who is signing in is already known: Telegram
 * signs what it hands the app for its bot, and this app's server checks it
 * (app/api/auth/telegram) and signs them in on their own account here
 * (lib/users.ts): the one their KOOMPI ID has too, once KOOMPI ID says that
 * Telegram account is theirs. No page and nobody else asked. The sign-in to
 * keep (acceptSignIn), or null when it can't be done (no bot linked, opened
 * without Telegram's data, offline): then KOOMPI ID's page.
 */
async function telegramSignIn(): Promise<SignIn | null> {
  markTelegram('tried');
  const app = await telegramApp();
  if (app?.initData) {
    try {
      const res = await fetch('/api/auth/telegram', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ initData: app.initData }),
      });
      if (res.ok) {
        const data = (await res.json()) as { token?: unknown; user?: unknown };
        if (typeof data.token === 'string' && data.token) return { accessToken: data.token, refreshToken: '', user: JSON.stringify(data.user ?? null) };
      }
    } catch {}
  }
  markTelegram('failed');
  return null;
}

/** Forget the sign-in on this device (logout without leaving the page). */
function dropSignIn() {
  window.localStorage.removeItem('access_token');
  window.localStorage.removeItem('refresh_token');
  window.localStorage.removeItem('user');
}

/**
 * Opened in Telegram: signs in by itself when signed out, once per visit (a
 * KOOMPI ID sign-in that fails comes back to /?error=…, which must not start
 * another). Signed in as another Telegram account than the one opening the
 * app (two accounts on one phone), it signs that one in instead. In
 * components/telegram.tsx; elsewhere it does nothing.
 */
export function signInFromTelegram(): void {
  if (typeof window === 'undefined' || !isTelegram()) return;
  void telegramApp().then((app) => {
    const opening = app?.initDataUnsafe?.user?.id;
    const signedIn = (getUser() as { telegram_id?: unknown } | null)?.telegram_id;
    if (isAuthenticated() && opening && signedIn && String(opening) !== String(signedIn)) dropSignIn();
    if (isAuthenticated() || telegramTried()) return;
    const state = crypto.randomUUID();
    window.localStorage.setItem(PENDING_SIGN_IN, JSON.stringify({ state, at: Date.now(), back: window.location.pathname + window.location.search }));
    void telegramSignIn().then((signIn) => {
      let pending: { state?: string } | null = null;
      try { pending = JSON.parse(window.localStorage.getItem(PENDING_SIGN_IN) ?? 'null'); } catch {}
      // A tap on Sign in meanwhile started its own: that one goes on.
      if (pending?.state !== state) return;
      if (signIn && !isAuthenticated() && acceptSignIn({ ...signIn, state })) window.location.reload();
      else window.localStorage.removeItem(PENDING_SIGN_IN);
    });
  });
}

function popupSignIn(state: string, back: string, beforeLeaving: Promise<unknown> | undefined, framed: boolean): string | null {
  window.localStorage.setItem(PENDING_SIGN_IN, JSON.stringify({ state, at: Date.now(), popup: true, back }));
  const url = loginUrl(state);

  const width = 480;
  const height = 680;
  const left = Math.max(0, Math.round(window.screenX + (window.outerWidth - width) / 2));
  const top = Math.max(0, Math.round(window.screenY + (window.outerHeight - height) / 2));
  const popup = window.open(url, SIGN_IN_MESSAGE, `popup=yes,width=${width},height=${height},left=${left},top=${top}`);
  if (!popup) {
    if (framed) {
      window.localStorage.removeItem(PENDING_SIGN_IN);
      alert('Allow pop-ups for this page to sign in with KOOMPI ID, or open the app in its own tab.');
      return null;
    }
    window.localStorage.setItem(PENDING_SIGN_IN, JSON.stringify({ state, at: Date.now(), back }));
    void Promise.resolve(beforeLeaving).finally(() => { window.location.href = url; });
    return state;
  }

  // The callback says so by a message to this window, a broadcast to the app's windows, or by
  // keeping the sign-in itself (then this window sees access_token change). Any of them will do:
  // a page on the way to KOOMPI ID can cut the popup's link to this window.
  let finished = false;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(SIGN_IN_MESSAGE) : null;
  const done = () => {
    if (finished) return;
    finished = true;
    window.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
    channel?.close();
    clearTimeout(giveUp);
    void Promise.resolve(beforeLeaving).finally(() => window.location.reload());
  };
  const take = (data: SignIn) => {
    if (acceptSignIn(data) || isAuthenticated()) done();
  };
  const onMessage = (event: MessageEvent) => {
    if (event.origin === window.location.origin && event.data?.type === SIGN_IN_MESSAGE) take(event.data);
  };
  const onStorage = (event: StorageEvent) => {
    if (event.key === 'access_token' && event.newValue) done();
  };
  window.addEventListener('message', onMessage);
  window.addEventListener('storage', onStorage);
  if (channel) channel.onmessage = (event) => take(event.data);
  const giveUp = setTimeout(() => {
    window.removeEventListener('message', onMessage);
    window.removeEventListener('storage', onStorage);
    channel?.close();
  }, SIGN_IN_TTL_MS);
  return state;
}

/**
 * Get current access token from localStorage
 */
export const getToken = () => {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem('access_token');
};

let sessionChecked = false;

/**
 * Keep the app's own session (lib/session.ts) going: once per page load, the
 * server swaps a session older than a day for a fresh 30-day one, so someone
 * who keeps using the app never signs in again. A session it no longer takes
 * (expired, or the app's key changed) is dropped, and the page shows them
 * signed out instead of failing. useAuth calls it.
 */
export async function keepSession(): Promise<void> {
  if (typeof window === 'undefined' || sessionChecked) return;
  sessionChecked = true;
  const token = getToken();
  if (!token?.startsWith('ks1.')) return;
  try {
    const res = await fetch('/api/auth/session', { method: 'POST', headers: { Authorization: `Bearer ${token}` } });
    if (res.status === 401) {
      if (getToken() !== token) return; // signed in again meanwhile
      window.localStorage.removeItem('access_token');
      window.localStorage.removeItem('refresh_token');
      window.localStorage.removeItem('user');
      window.location.reload();
      return;
    }
    if (!res.ok) return;
    const data = (await res.json()) as { token?: string | null; user?: unknown; moved?: boolean };
    if (!data.token || getToken() !== token) return;
    window.localStorage.setItem('access_token', data.token);
    // Their Telegram account was joined into their KOOMPI ID one: that account's things show after a reload.
    if (data.moved) {
      window.localStorage.setItem('user', JSON.stringify(data.user ?? null));
      window.location.reload();
    }
  } catch {
    // Offline or the server is restarting: the session is still good, try on the next page load.
  }
}

/**
 * Get current user from localStorage
 */
export const getUser = () => {
  if (typeof window === 'undefined') return null;
  const userStr = window.localStorage.getItem('user');
  return userStr ? JSON.parse(userStr) : null;
};

/**
 * Check if user is authenticated
 */
export const isAuthenticated = () => {
  if (typeof window === 'undefined') return false;
  return !!window.localStorage.getItem('access_token');
};

/**
 * Fetch with authentication
 */
export const fetchWithAuth = async (url: string, options?: RequestInit) => {
  const token = getToken();
  if (!token) {
    throw new Error('Not authenticated');
  }

  return fetch(url, {
    ...options,
    headers: {
      ...options?.headers,
      'Authorization': `Bearer ${token}`,
    },
  });
};

/**
 * Logout user
 */
export const logout = () => {
  if (typeof window !== 'undefined') {
    dropSignIn();
    window.location.href = '/';
  }
};
