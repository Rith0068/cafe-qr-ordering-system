import { randomBytes } from 'node:crypto';
import type { Client, InStatement, Row } from '@libsql/client';
import type { AuthUser } from '@/lib/types';

/**
 * Who a sign-in is, in this app's users table (lib/db.ts). Each person has one
 * row and one key (user_key), which is what their things hold in user_id. A
 * person is matched only by a sign-in that proves it: the Telegram account
 * Telegram signed for (app/api/auth/telegram), or the KOOMPI ID account
 * KOOMPI ID signed in, with the Telegram account KOOMPI ID says is linked to
 * it. Never by name or email: anyone can type those.
 */

export interface UserRow {
  id: number;
  user_key: string;
  koompi_id: string | null;
  telegram_id: string | null;
  email: string | null;
  fullname: string | null;
  avatar: string | null;
  wallet_address: string | null;
}

/** The start of a key made for someone who came from Telegram first. */
export const TELEGRAM_KEY_PREFIX = 'tg_';
/** Random, so it says nothing about the person (keys end up in file addresses: app/api/upload/token). */
const newTelegramKey = () => `${TELEGRAM_KEY_PREFIX}${randomBytes(12).toString('hex')}`;

/** A column that holds a person's key on their things: user_id, or a name ending in _user_id (owner_user_id). */
const PERSON_COLUMN = /^(?:.+_)?user_id$/i;

const quoted = (name: string) => `"${name.replace(/"/g, '""')}"`;
const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

function toUser(row: Row | undefined): UserRow {
  if (!row) throw new Error('users: no row came back');
  return {
    id: Number(row.id),
    user_key: String(row.user_key),
    koompi_id: text(row.koompi_id),
    telegram_id: text(row.telegram_id),
    email: text(row.email),
    fullname: text(row.fullname),
    avatar: text(row.avatar),
    wallet_address: text(row.wallet_address),
  };
}

/** A Telegram user id from KOOMPI ID's claims (a number) or anywhere else, as text; null when it isn't one. */
export function telegramIdOf(value: unknown): string | null {
  if (typeof value === 'number' && Number.isSafeInteger(value) && value > 0) return String(value);
  if (typeof value === 'string' && /^[1-9][0-9]{0,19}$/.test(value)) return value;
  return null;
}

/** What the app's session (lib/session.ts) and the browser keep about the person: their key is their id. */
export function sessionUser(row: UserRow): AuthUser {
  const user: AuthUser = { _id: row.user_key, sub: row.user_key, id: row.user_key };
  if (row.koompi_id) user.koompi_id = row.koompi_id;
  if (row.telegram_id) user.telegram_id = row.telegram_id;
  if (row.email) user.email = row.email;
  if (row.fullname) user.fullname = user.name = row.fullname;
  if (row.avatar) user.avatar = user.picture = row.avatar;
  if (row.wallet_address) user.wallet_address = row.wallet_address;
  return user;
}

const isConflict = (err: unknown) => /UNIQUE constraint failed/i.test(String((err as Error)?.message ?? err));

/** Two sign-ins at once for the same new person: the second hits the first one's row, and goes again once. */
async function onceMoreOnConflict<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (err) {
    if (!isConflict(err)) throw err;
    return work();
  }
}

/**
 * Signed in by Telegram (initData checked: lib/telegram-sign-in.ts): the
 * person whose row has this Telegram id, or a new person. One trip.
 */
export function signInWithTelegram(db: Client, tg: { id: number; first_name: string; last_name?: string; photo_url?: string }): Promise<UserRow> {
  const name = [tg.first_name, tg.last_name].filter(Boolean).join(' ');
  const telegramId = String(tg.id);
  const avatar = tg.photo_url ?? null;
  // Found and updated, or else added: one trip. Not an upsert: SQLite checks NOT NULL before the conflict,
  // so on an older users table (koompi_id NOT NULL) an upsert would refuse people who are already there.
  return onceMoreOnConflict(async () => {
    const [found, added] = await db.batch([
      {
        sql: `UPDATE users SET
                fullname = CASE WHEN koompi_id IS NULL THEN ? ELSE fullname END,
                avatar = CASE WHEN koompi_id IS NULL THEN COALESCE(?, avatar) ELSE avatar END,
                updated_at = CURRENT_TIMESTAMP
              WHERE telegram_id = ? RETURNING *`,
        args: [name, avatar, telegramId],
      },
      {
        sql: `INSERT INTO users (user_key, telegram_id, fullname, avatar)
              SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM users WHERE telegram_id = ?) RETURNING *`,
        args: [newTelegramKey(), telegramId, name, avatar, telegramId],
      },
    ], 'write');
    return toUser(found.rows[0] ?? added.rows[0]);
  });
}

export interface KoompiIdSignIn {
  koompiId: string;
  /** The Telegram account KOOMPI ID says is linked (its telegram_id claim), or null. */
  telegramId: string | null;
  email: string | null;
  fullname: string | null;
  avatar: string | null;
  walletAddress: string;
}

/**
 * Signed in by KOOMPI ID: their row by KOOMPI ID. When KOOMPI ID also says
 * which Telegram account is theirs, the row that Telegram account made
 * becomes theirs too: added to it when they have no row yet (they keep its
 * key), or joined into theirs (its things move to their key). A Telegram
 * account another KOOMPI ID account had is moved to this one, as KOOMPI ID
 * now says, without joining the two.
 */
export function signInWithKoompiId(db: Client, kid: KoompiIdSignIn): Promise<UserRow> {
  if (!kid.koompiId) throw new Error('users: a KOOMPI ID sign-in without its id');
  return onceMoreOnConflict(async () => {
    const found = await db.execute({
      sql: `SELECT * FROM users WHERE koompi_id = ? OR telegram_id = ?`,
      args: [kid.koompiId, kid.telegramId],
    });
    const rows = found.rows.map(toUser);
    const mine = rows.find((row) => row.koompi_id === kid.koompiId);
    const fromTelegram = kid.telegramId ? rows.find((row) => row.telegram_id === kid.telegramId && row !== mine) : undefined;
    const details = [kid.email, kid.fullname, kid.avatar, kid.walletAddress] as const;
    const update = (id: number, setKoompiId: boolean): InStatement => ({
      sql: `UPDATE users SET ${setKoompiId ? 'koompi_id = ?, ' : ''}telegram_id = COALESCE(?, telegram_id),
              email = ?, fullname = ?, avatar = ?, wallet_address = ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ? RETURNING *`,
      args: [...(setKoompiId ? [kid.koompiId] : []), kid.telegramId, ...details, id],
    });
    // Another KOOMPI ID account had this Telegram account: it keeps its row and things, without Telegram.
    const unlinkOther = fromTelegram?.koompi_id ? [{ sql: `UPDATE users SET telegram_id = NULL, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, args: [fromTelegram.id] }] : [];

    if (mine && fromTelegram && !fromTelegram.koompi_id) return joinUsers(db, fromTelegram, mine, update(mine.id, false));
    if (mine) {
      const results = await db.batch([...unlinkOther, update(mine.id, false)], 'write');
      return toUser(results[results.length - 1].rows[0]);
    }
    if (fromTelegram && !fromTelegram.koompi_id) {
      const result = await db.execute(update(fromTelegram.id, true));
      return toUser(result.rows[0]);
    }
    const results = await db.batch([
      ...unlinkOther,
      {
        sql: `INSERT INTO users (user_key, koompi_id, telegram_id, email, fullname, avatar, wallet_address) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING *`,
        args: [kid.koompiId, kid.koompiId, kid.telegramId, ...details],
      },
    ], 'write');
    return toUser(results[results.length - 1].rows[0]);
  });
}

/** Statements moving a person's things from one key to another: every user_id / *_user_id column of every table but users. */
async function moveStatements(db: Client, from: string, to: string): Promise<InStatement[]> {
  const tables = await db.execute(
    `SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT IN ('users', 'user_aliases')`
  );
  const names = tables.rows.map((row) => String(row.name));
  if (!names.length) return [];
  const columns = await db.batch(names.map((name) => `PRAGMA table_info(${quoted(name)})`), 'read');
  const moves: InStatement[] = [];
  names.forEach((table, i) => {
    for (const column of columns[i].rows.map((row) => String(row.name))) {
      // OR IGNORE: a thing that may be someone's only once (a like, a setting) and is already theirs stays where it was.
      if (PERSON_COLUMN.test(column)) moves.push({ sql: `UPDATE OR IGNORE ${quoted(table)} SET ${quoted(column)} = ? WHERE ${quoted(column)} = ?`, args: [to, from] });
    }
  });
  return moves;
}

/**
 * Join the row a Telegram account made (`from`, no KOOMPI ID) into the
 * person's own row (`into`), all at once: its things move to their key, its
 * row goes, and its key stays an alias of theirs (a session still holding it
 * moves on: movedTo).
 */
async function joinUsers(db: Client, from: UserRow, into: UserRow, updateInto: InStatement): Promise<UserRow> {
  const moves = await moveStatements(db, from.user_key, into.user_key);
  const results = await db.batch([
    ...moves,
    { sql: `DELETE FROM users WHERE id = ?`, args: [from.id] },
    updateInto,
    { sql: `INSERT INTO user_aliases (old_key, user_key) VALUES (?, ?) ON CONFLICT(old_key) DO UPDATE SET user_key = excluded.user_key`, args: [from.user_key, into.user_key] },
    { sql: `UPDATE user_aliases SET user_key = ? WHERE user_key = ?`, args: [into.user_key, from.user_key] },
  ], 'write');
  console.log(`Sign-in: the Telegram account's ${from.user_key} is joined into ${into.user_key} (KOOMPI ID says it is theirs)`);
  return toUser(results[moves.length + 1].rows[0]);
}

/**
 * Where a key now lives when its person was joined into another account:
 * their row, after moving anything still saved under the old key (written by
 * a session that had not moved yet). null when the key is not an alias.
 */
export async function movedTo(db: Client, key: string): Promise<UserRow | null> {
  const alias = await db.execute({ sql: `SELECT user_key FROM user_aliases WHERE old_key = ?`, args: [key] });
  const to = text(alias.rows[0]?.user_key);
  if (!to) return null;
  const moves = await moveStatements(db, key, to);
  const results = await db.batch([...moves, { sql: `SELECT * FROM users WHERE user_key = ?`, args: [to] }], 'write');
  const row = results[results.length - 1].rows[0];
  return row ? toUser(row) : null;
}
