import type { InStatement } from '@libsql/client';
import { getDb } from '@/lib/db';

/**
 * Samples and the app's own settings, in the app_settings table (lib/db.ts).
 *
 * Samples are real rows, marked: their table has is_sample INTEGER DEFAULT 0,
 * the screen shows a small <Badge>Sample</Badge> on them, and they are added
 * once, ever: the owner deletes them and they stay deleted. The GET route of
 * the things calls seedOnce before reading them:
 *
 *   await seedOnce('products', [
 *     { sql: `INSERT INTO products (id, name, price, is_sample) VALUES (?, ?, ?, 1)`, args: [crypto.randomUUID(), 'Iced latte', 2.5] },
 *     …
 *   ]);
 *   const { rows } = await db.execute(`SELECT * FROM products ORDER BY created_at DESC`);
 */

const shared = globalThis as typeof globalThis & { __koompiSeeded?: Set<string> };
/** Keys this server already knows are done: it asks the database once per key, not on every request. */
const seeded = (shared.__koompiSeeded ??= new Set<string>());

/**
 * Add the samples for `key` once, ever. It claims seeded:<key> in
 * app_settings (INSERT OR IGNORE … RETURNING): only the request that claimed
 * it adds them, all in one batch; every other one, now or after the samples
 * are deleted, adds nothing. If adding them fails, the claim is let go, so a
 * later request tries again. statements can be a function: it runs only for
 * the claimer. True when this call added them.
 */
export async function seedOnce(
  key: string,
  statements: InStatement[] | (() => InStatement[] | Promise<InStatement[]>),
): Promise<boolean> {
  if (seeded.has(key)) return false;
  const db = await getDb();
  if (!db) return false;
  const name = `seeded:${key}`;
  const claim = await db.execute({
    sql: `INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?) RETURNING key`,
    args: [name, new Date().toISOString()],
  });
  if (!claim.rows.length) {
    seeded.add(key);
    return false;
  }
  try {
    const list = typeof statements === 'function' ? await statements() : statements;
    if (list.length) await db.batch(list, 'write');
  } catch (error) {
    await db.execute({ sql: `DELETE FROM app_settings WHERE key = ?`, args: [name] }).catch(() => undefined);
    throw error;
  }
  seeded.add(key);
  return true;
}

/** One of the app's settings (the shop's hours, a delivery fee), or null when it was never set. */
export async function getSetting(key: string): Promise<string | null> {
  const db = await getDb();
  if (!db) return null;
  const result = await db.execute({ sql: `SELECT value FROM app_settings WHERE key = ?`, args: [key] });
  const value = result.rows[0]?.value;
  return value === undefined || value === null ? null : String(value);
}

/** Several settings in one trip: { key: value or null }. */
export async function getSettings<K extends string>(keys: K[]): Promise<Record<K, string | null>> {
  const out = Object.fromEntries(keys.map((key) => [key, null])) as Record<K, string | null>;
  const db = await getDb();
  if (!db || !keys.length) return out;
  const result = await db.execute({
    sql: `SELECT key, value FROM app_settings WHERE key IN (${keys.map(() => '?').join(', ')})`,
    args: keys,
  });
  for (const row of result.rows) {
    const key = String(row.key) as K;
    if (key in out) out[key] = row.value === null ? null : String(row.value);
  }
  return out;
}

/** Save a setting (an admin's route: requireAdmin first). Keys starting with seeded: are seedOnce's. */
export async function setSetting(key: string, value: string): Promise<void> {
  if (key.startsWith('seeded:')) throw new Error('setSetting: seeded: keys belong to seedOnce');
  const db = await getDb();
  if (!db) throw new Error('Database not initialized');
  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP)
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP`,
    args: [key, value],
  });
}
