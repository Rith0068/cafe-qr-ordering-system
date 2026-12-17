import { createPublicKey, verify, type KeyObject } from 'node:crypto';

/**
 * Who opened the app in Telegram, checked on this server: Telegram signs the
 * Mini App's initData with its own Ed25519 key for the bot
 * (core.telegram.org/bots/webapps, "Validating data for Third-Party Use"), so
 * it is checked with the bot's id alone (TELEGRAM_BOT_ID, set by KOOMPI
 * Cloud's add_telegram) and the app never needs the bot's token.
 */

/** Telegram's key for production bots (the test environment's is 40055058…72ec). */
const TELEGRAM_PUBLIC_KEY_HEX = 'e7bf03a2fa4602af4580703d88dda5bb59f32ed8b02a56c187fe7d34caed242d';
const ED25519_SPKI_PREFIX = Buffer.from('302a300506032b6570032100', 'hex');

export const ed25519Key = (raw: Buffer): KeyObject =>
  createPublicKey({ key: Buffer.concat([ED25519_SPKI_PREFIX, raw]), format: 'der', type: 'spki' });

/** The key initData is checked with; a test puts its own here. */
export const telegramKey = { publicKey: ed25519Key(Buffer.from(TELEGRAM_PUBLIC_KEY_HEX, 'hex')) };

/** How old initData may be: a Mini App left open longer signs in again when reopened. */
export const INIT_DATA_MAX_AGE_S = 3600;
const CLOCK_SKEW_S = 60;
const MAX_INIT_DATA_LENGTH = 8192;

export interface TelegramUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
  photo_url?: string;
}

export type InitDataCheck =
  | { ok: true; user: TelegramUser; authDate: number }
  | { ok: false; reason: 'malformed' | 'unsigned' | 'forged' | 'stale' | 'no_user' };

/** The bot that opens this app (TELEGRAM_BOT_ID), or null when no bot is linked yet. */
export function telegramBotId(): number | null {
  const id = Number(process.env.TELEGRAM_BOT_ID);
  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

const optionalString = (v: unknown, max = 256) => (typeof v === 'string' && v.length <= max ? v : undefined);

/**
 * initData as the Mini App got it (Telegram.WebApp.initData), checked for bot
 * `botId`: signed by Telegram for that bot, at most an hour old, with a user.
 * `opts` is for tests (another key, another clock).
 */
export function checkInitData(initData: unknown, botId: number, opts: { now?: number; publicKey?: KeyObject } = {}): InitDataCheck {
  if (typeof initData !== 'string' || !initData || initData.length > MAX_INIT_DATA_LENGTH) return { ok: false, reason: 'malformed' };
  if (!Number.isSafeInteger(botId) || botId <= 0) return { ok: false, reason: 'malformed' };
  const fields = new Map<string, string>();
  try {
    for (const [key, value] of new URLSearchParams(initData)) {
      if (fields.has(key)) return { ok: false, reason: 'malformed' };
      fields.set(key, value);
    }
  } catch {
    return { ok: false, reason: 'malformed' };
  }
  const signature = fields.get('signature');
  if (!signature) return { ok: false, reason: 'unsigned' };
  const sig = /^[A-Za-z0-9_-]+={0,2}$/.test(signature) ? Buffer.from(signature, 'base64url') : null;
  if (!sig || sig.length !== 64) return { ok: false, reason: 'forged' };

  const checked = [...fields].filter(([key]) => key !== 'hash' && key !== 'signature')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, value]) => `${key}=${value}`)
    .join('\n');
  let good = false;
  try {
    good = verify(null, Buffer.from(`${botId}:WebAppData\n${checked}`), opts.publicKey ?? telegramKey.publicKey, sig);
  } catch {
    good = false;
  }
  if (!good) return { ok: false, reason: 'forged' };

  const authDate = Number(fields.get('auth_date'));
  const now = Math.floor((opts.now ?? Date.now()) / 1000);
  if (!Number.isSafeInteger(authDate) || now - authDate > INIT_DATA_MAX_AGE_S || authDate - now > CLOCK_SKEW_S) return { ok: false, reason: 'stale' };

  let raw: any = null;
  try { raw = JSON.parse(fields.get('user') ?? 'null'); } catch { raw = null; }
  const id = raw?.id;
  const firstName = optionalString(raw?.first_name)?.trim();
  if (!Number.isSafeInteger(id) || id <= 0 || !firstName) return { ok: false, reason: 'no_user' };
  const user: TelegramUser = { id, first_name: firstName };
  for (const key of ['last_name', 'username', 'language_code'] as const) {
    const v = optionalString(raw[key])?.trim();
    if (v) user[key] = v;
  }
  const photo = optionalString(raw.photo_url, 1024);
  if (photo?.startsWith('https://')) user.photo_url = photo;
  return { ok: true, user, authDate };
}
