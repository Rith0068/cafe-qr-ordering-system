import { createClient, type Client } from '@libsql/client';
import { fetch as undiciFetch } from 'undici';

/**
 * The database client: KOOMPI Cloud's managed SQLite (libSQL).
 *
 * Configure with env vars (injected automatically on KOOMPI Cloud):
 *   DATABASE_URL          its URL as given, https://… or libsql://…   (or file:./data/dev.db for local)
 *   DATABASE_AUTH_TOKEN   its token (not needed for local file: URLs)
 *
 * A database connected later (connect_database) comes as KOOMPI_DATABASE_URL /
 * KOOMPI_DATABASE_TOKEN and is used first. TURSO_DATABASE_URL / TURSO_AUTH_TOKEN
 * (its names before 29 November 2026) are also accepted.
 *
 * Keep it fast. The database is a network trip away (up to about 80 ms a read
 * and 140 ms a write when it is far from the app), so a request is as fast as
 * the number of trips it makes, not the SQL in them:
 *   - Use getDb(): one shared client. Never call createClient() again (a new
 *     client takes about 0.7 s to connect).
 *   - Reads that don't depend on each other: one db.batch([...], 'read'), one
 *     trip (not Promise.all, where each query is a request of its own).
 *   - Writes that belong together: one db.batch([...], 'write'), one trip, all
 *     or nothing. Not db.transaction(): each of its steps is a trip.
 *   - INSERT / UPDATE / DELETE ... RETURNING * gives back the row it changed:
 *     no SELECT after it.
 *   - Every new WHERE or ORDER BY gets an index in SCHEMA below, e.g.
 *     (user_id, created_at) for "a person's things, newest first".
 *   - Never a query in a loop: one query with IN (...) or a JOIN, or one batch.
 */
const DB_URL =
  process.env.KOOMPI_DATABASE_URL ||
  process.env.DATABASE_URL ||
  process.env.TURSO_DATABASE_URL ||
  'file:./data/dev.db';

// The token that goes with that URL.
const DB_AUTH_TOKEN =
  DB_URL === process.env.KOOMPI_DATABASE_URL ? process.env.KOOMPI_DATABASE_TOKEN
  : DB_URL === process.env.DATABASE_URL ? process.env.DATABASE_AUTH_TOKEN
  : process.env.TURSO_AUTH_TOKEN;

// The tables and their indexes, made with CREATE ... IF NOT EXISTS: add a table
// for each kind of thing here, with an index for each WHERE / ORDER BY on it.
// A person's things keep userId(user) in a user_id column (or one ending in
// _user_id): it is users.user_key, and lib/users.ts moves those columns when
// two sign-ins turn out to be one person.
const SCHEMA = [
  // One row per person (lib/users.ts). user_key: their KOOMPI ID's id, or tg_…
  // when they first came from Telegram; it never changes. koompi_id and
  // telegram_id: the sign-ins that are theirs (someone from Telegram may have
  // no KOOMPI ID and no email yet).
  `CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_key TEXT UNIQUE NOT NULL,
    koompi_id TEXT UNIQUE,
    telegram_id TEXT UNIQUE,
    email TEXT,
    fullname TEXT,
    avatar TEXT,
    wallet_address TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // The key of someone joined into another account: a session still holding it moves on (app/api/auth/session).
  `CREATE TABLE IF NOT EXISTS user_aliases (
    old_key TEXT PRIMARY KEY,
    user_key TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // One row per upload a person started in the last day: how app/api/upload/token
  // holds each person to UPLOADS_PER_DAY. Uploads need it whatever the app keeps,
  // so it stays when the to-do table goes.
  `CREATE TABLE IF NOT EXISTS uploads (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_uploads_user_created ON uploads(user_id, created_at)`,
  // Who may run the app's owner pages (lib/admin.ts), besides KOOMPI_OWNER_ID. user_id is
  // users.user_key, so it follows a person whose two sign-ins become one (lib/users.ts).
  `CREATE TABLE IF NOT EXISTS admins (
    user_id TEXT PRIMARY KEY,
    added_by TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // The app's own settings (lib/seed.ts getSetting / setSetting: opening hours, a delivery fee),
  // and which samples were added once (seeded:<key>).
  `CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value TEXT,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // ---- Cafe QR ordering system ----
  `CREATE TABLE IF NOT EXISTS cafe_admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    type TEXT NOT NULL DEFAULT 'other',
    sort_order INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS menu_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    name TEXT NOT NULL,
    description TEXT,
    price REAL NOT NULL,
    image TEXT,
    is_available INTEGER NOT NULL DEFAULT 1,
    is_sample INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_menu_items_category ON menu_items(category_id)`,
  `CREATE TABLE IF NOT EXISTS cafe_tables (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    table_number TEXT UNIQUE NOT NULL,
    table_name TEXT,
    qr_code_token TEXT UNIQUE NOT NULL,
    status TEXT NOT NULL DEFAULT 'active',
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE TABLE IF NOT EXISTS cafe_orders (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_number TEXT UNIQUE NOT NULL,
    table_id INTEGER NOT NULL REFERENCES cafe_tables(id),
    total_amount REAL NOT NULL,
    order_status TEXT NOT NULL DEFAULT 'pending',
    special_instructions TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  `CREATE INDEX IF NOT EXISTS idx_cafe_orders_status ON cafe_orders(order_status, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_cafe_orders_created ON cafe_orders(created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_cafe_orders_table ON cafe_orders(table_id)`,
  // Item name and price are copied here, so old orders stay correct when the menu changes.
  `CREATE TABLE IF NOT EXISTS order_items (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    order_id INTEGER NOT NULL REFERENCES cafe_orders(id) ON DELETE CASCADE,
    menu_item_id INTEGER,
    item_name TEXT NOT NULL,
    quantity INTEGER NOT NULL,
    unit_price REAL NOT NULL,
    subtotal REAL NOT NULL
  )`,
  `CREATE INDEX IF NOT EXISTS idx_order_items_order ON order_items(order_id)`,
  `CREATE TABLE IF NOT EXISTS todos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    completed INTEGER DEFAULT 0,
    image_url TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`,
  // A person's todos, newest first (app/api/todos): found and ordered by the index.
  `CREATE INDEX IF NOT EXISTS idx_todos_user_created ON todos(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed)`,
  // Orders paid through KOOMPI Cloud (lib/payments.ts): unpaid until the
  // payment event or a payment lookup says it is paid.
  `CREATE TABLE IF NOT EXISTS orders (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    product_id TEXT NOT NULL,
    amount TEXT NOT NULL,
    currency TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    payment_id TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    paid_at DATETIME
  )`,
  // A person's orders, newest first; an order by its payment (app/api/payments).
  `CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at)`,
  `CREATE INDEX IF NOT EXISTS idx_orders_payment_id ON orders(payment_id)`,
];

// One client and one schema for the whole process, kept on globalThis: the
// server's files can each have their own copy of this one (instrumentation.ts
// does), and a dev server's hot reload keeps the connection.
const shared = globalThis as typeof globalThis & {
  __koompiDb?: Client;
  __koompiDbSchema?: { statements: string; ready: Promise<void> };
  __koompiDbWarm?: { lastUse: number; timer?: ReturnType<typeof setTimeout> };
};
const statements = SCHEMA.join(';\n');

const USERS_TABLE_SQL = `SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'users'`;
const squeeze = (sql: string) => sql.replace(/\s+/g, ' ').replace(/\s*([(),])\s*/g, '$1').trim().toLowerCase();
/** The users table apps made before Telegram sign-in, as SQLite keeps it. */
const OLD_USERS_TABLE = squeeze(`CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, koompi_id TEXT UNIQUE NOT NULL,
  email TEXT NOT NULL, fullname TEXT, avatar TEXT, wallet_address TEXT,
  created_at DATETIME DEFAULT CURRENT_TIMESTAMP, updated_at DATETIME DEFAULT CURRENT_TIMESTAMP)`);

/**
 * An older users table (koompi_id NOT NULL, no user_key) brought up to date,
 * keeping every row: user_key = koompi_id, what their things already hold.
 * The template's own old table is rebuilt; one an app changed gets the new
 * columns only, so Telegram sign-in can't add people who have no KOOMPI ID
 * there until it is rebuilt like this. Each way starts with ADD COLUMN
 * user_key, which fails when another server already did it: then it is done.
 */
async function upgradeUsers(client: Client, tableSql: string): Promise<void> {
  const addKey = `ALTER TABLE users ADD COLUMN user_key TEXT`;
  const indexes = await client.execute(`SELECT sql FROM sqlite_master WHERE type = 'index' AND tbl_name = 'users' AND sql IS NOT NULL`);
  const rebuild = [
    addKey,
    SCHEMA[0].replace('CREATE TABLE IF NOT EXISTS users', 'CREATE TABLE users_new'),
    `INSERT INTO users_new (id, user_key, koompi_id, email, fullname, avatar, wallet_address, created_at, updated_at)
       SELECT id, koompi_id, koompi_id, email, fullname, avatar, wallet_address, created_at, updated_at FROM users`,
    `DROP TABLE users`,
    `ALTER TABLE users_new RENAME TO users`,
    ...indexes.rows.map((row) => String(row.sql)),
  ];
  const addColumns = [
    addKey,
    `ALTER TABLE users ADD COLUMN telegram_id TEXT`,
    `UPDATE users SET user_key = koompi_id WHERE user_key IS NULL`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_user_key ON users(user_key)`,
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_telegram_id ON users(telegram_id)`,
  ];
  const ways = squeeze(tableSql) === OLD_USERS_TABLE ? [rebuild, addColumns] : [addColumns];
  for (const way of ways) {
    try {
      await client.batch(way, 'write');
      if (way === addColumns) {
        console.warn('Database: the users table was changed by this app, so it got user_key and telegram_id only. Telegram sign-in adds someone with no KOOMPI ID only once koompi_id and email may be NULL (rebuild it as lib/db.ts upgradeUsers does).');
      }
      return;
    } catch (err) {
      const now = await client.execute(USERS_TABLE_SQL);
      if (/\buser_key\b/i.test(String(now.rows[0]?.sql ?? ''))) return; // another server upgraded it
      if (way === ways[ways.length - 1]) throw err;
      console.warn('Database: rebuilding the users table failed, adding its new columns instead:', err);
    }
  }
}

/** Make the tables in one trip, once per process (again when SCHEMA changes: a hot reload). */
function ensureSchema(client: Client): Promise<void> {
  if (shared.__koompiDbSchema?.statements !== statements) {
    const ready: Promise<void> = client.batch([...SCHEMA, USERS_TABLE_SQL], 'write')
      .then(async (results) => {
        const tableSql = String(results[results.length - 1]?.rows[0]?.sql ?? '');
        if (!/\buser_key\b/i.test(tableSql)) await upgradeUsers(client, tableSql);
        const categoryColumns = await client.execute('PRAGMA table_info(categories)');
        if (!categoryColumns.rows.some((row) => String(row.name) === 'type')) {
          await client.execute("ALTER TABLE categories ADD COLUMN type TEXT DEFAULT 'other'");
        }
      })
      .catch((err) => {
        // Forget it so a later request can retry schema creation.
        if (shared.__koompiDbSchema?.ready === ready) shared.__koompiDbSchema = undefined;
        throw err;
      });
    shared.__koompiDbSchema = { statements, ready };
  }
  return shared.__koompiDbSchema.ready;
}

// Keep the connections open between requests. Node's fetch closes one that has
// had no request for 4 s (some database servers after 5 s), and a new one takes
// three more trips: after a pause of 5 s or more, a query took 0.3 s instead of
// 0.075 s from Singapore. So for a minute after the app last used
// the database, two requests to the database's /health every 3 s (no SQL:
// nothing to pay for) keep two connections open: one for the next request,
// one for a request alongside it or a second trip right after it. After a
// minute without a query it stops: an idle app makes no requests, no timer.
const WARM_FOR_MS = 60_000;
const WARM_EVERY_MS = 3_000;
const WARM_URL = healthUrl(DB_URL);

/** The managed database's /health (libsql:// or https://), or null: a file or a local server needs no keeping open. */
function healthUrl(url: string): string | null {
  try {
    const { protocol, host, searchParams } = new URL(url);
    if ((protocol === 'libsql:' || protocol === 'https:') && searchParams.get('tls') !== '0') {
      return `https://${host}/health`;
    }
  } catch {
    // Not a URL: a file path.
  }
  return null;
}

function keepWarm(url: string) {
  const warm = (shared.__koompiDbWarm ??= { lastUse: 0 });
  warm.timer = setTimeout(() => {
    if (Date.now() - warm.lastUse > WARM_FOR_MS) {
      warm.timer = undefined;
      return;
    }
    // undici's fetch, not Next.js's: never cached or merged into one. It uses
    // the same connections as the client's fetch.
    for (let i = 0; i < 2; i++) {
      undiciFetch(url, { signal: AbortSignal.timeout(WARM_EVERY_MS) }).then((r) => r.arrayBuffer()).catch(() => undefined);
    }
    keepWarm(url);
  }, WARM_EVERY_MS);
  // It never keeps the process running (a script, a build).
  warm.timer.unref();
}

// The client has no time limit of its own: without one, a database that never
// answers holds the visitor's request forever. A failover takes about 9 s.
const DB_TIMEOUT_MS = 20_000;

/** The client's own fetch, which also counts each database request as a use, starts keepWarm if it isn't running, and gives up after DB_TIMEOUT_MS. */
function countingUses(baseFetch: typeof fetch) {
  return (request: Request): Promise<Response> => {
    const warm = (shared.__koompiDbWarm ??= { lastUse: 0 });
    warm.lastUse = Date.now();
    if (WARM_URL && !warm.timer) keepWarm(WARM_URL);
    return baseFetch(request, { signal: AbortSignal.any([request.signal, AbortSignal.timeout(DB_TIMEOUT_MS)]) });
  };
}

/**
 * Get the shared libSQL client, ensuring the schema exists on first use.
 * Returns null during the production build phase (no DB access at build time).
 * instrumentation.ts calls it as the server starts, so the first visitor
 * doesn't wait for the connection and the tables.
 */
export async function getDb(): Promise<Client | null> {
  // Skip DB access during the build / export phase.
  if (
    process.env.NEXT_PHASE === 'phase-production-build' ||
    process.env.NEXT_PHASE === 'phase-export'
  ) {
    return null;
  }

  const client = (shared.__koompiDb ??= createClient({
    url: DB_URL,
    authToken: DB_AUTH_TOKEN,
    fetch: countingUses(globalThis.fetch),
  }));

  await ensureSchema(client);

  return client;
}

export default getDb;
