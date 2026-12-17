import { NextRequest, NextResponse } from 'next/server';
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from 'crypto';
import type { ResultSet } from '@libsql/client';
import { getDb } from '@/lib/db';
import { seedOnce } from '@/lib/seed';

/** Server-side helpers for the cafe ordering system: admin auth (scrypt + HS256 JWT), seed data, shared SQL helpers. */

export const ORDER_STATUSES = ['pending', 'accepted', 'preparing', 'ready', 'completed', 'rejected'] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

/** Which status an order may move to from each status. */
export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['preparing', 'rejected'],
  preparing: ['ready', 'rejected'],
  ready: ['completed'],
  completed: [],
  rejected: [],
};

export const fail = (message: string, status = 400) => NextResponse.json({ error: message }, { status });

export async function cafeDb() {
  const db = await getDb();
  if (!db) throw new Error('Database not initialized');
  return db;
}

/** Rows of a result as plain objects keyed by column name. */
export function toRows<T = Record<string, unknown>>(res: ResultSet): T[] {
  return res.rows.map((row) => {
    const o: Record<string, unknown> = {};
    res.columns.forEach((c, i) => {
      o[c] = row[i];
    });
    return o as T;
  });
}

/** SQLite stores UTC as 'YYYY-MM-DD HH:MM:SS'; the browser wants ISO. */
export const iso = (v: unknown) => String(v).replace(' ', 'T') + 'Z';

/** The last n calendar days in Phnom Penh time (UTC+7), oldest first, as YYYY-MM-DD. */
export function ppDays(n: number): string[] {
  const base = Date.now() + 7 * 3600e3;
  const out: string[] = [];
  for (let i = n - 1; i >= 0; i--) out.push(new Date(base - i * 86400e3).toISOString().slice(0, 10));
  return out;
}

export const money2 = (n: number) => Math.round(n * 100) / 100;

// ---------- passwords and tokens ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 64);
  return `scrypt$${salt.toString('hex')}$${hash.toString('hex')}`;
}

const DUMMY_HASH = hashPassword('not-a-real-password');

export function verifyPassword(password: string, stored: string): boolean {
  const [kind, saltHex, hashHex] = stored.split('$');
  if (kind !== 'scrypt' || !saltHex || !hashHex) return false;
  const expected = Buffer.from(hashHex, 'hex');
  const actual = scryptSync(password, Buffer.from(saltHex, 'hex'), expected.length);
  return timingSafeEqual(actual, expected);
}

export const burnPasswordCheck = (password: string) => verifyPassword(password, DUMMY_HASH);

// __Host- cookies can only be set by this app itself (secure, path /, no domain), not by other apps on *.public.koompi.cloud.
export const ADMIN_COOKIE = '__Host-cafe_admin';

/** Refuses a browser request that comes from another site: its Origin must be this app's own host. */
export function crossSite(request: NextRequest): boolean {
  if (request.method === 'GET' || request.method === 'HEAD') return false;
  const origin = request.headers.get('origin');
  if (!origin) return false;
  const host = request.headers.get('x-forwarded-host') || request.headers.get('host');
  try {
    return new URL(origin).host !== host;
  } catch {
    return true;
  }
}
export const SESSION_SECONDS = 12 * 3600;

function secret(): string {
  const s = process.env.ADMIN_JWT_SECRET;
  if (!s || s.length < 16) throw new Error('ADMIN_JWT_SECRET is not set');
  return s;
}

const b64 = (v: string) => Buffer.from(v).toString('base64url');

export function signToken(payload: { sub: number; email: string }): string {
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = b64(JSON.stringify({ ...payload, exp: Math.floor(Date.now() / 1000) + SESSION_SECONDS }));
  const sig = createHmac('sha256', secret()).update(`${header}.${body}`).digest('base64url');
  return `${header}.${body}.${sig}`;
}

function verifyToken(token?: string | null): { sub: number; email: string } | null {
  try {
    if (!token) return null;
    const [header, body, sig] = token.split('.');
    if (!header || !body || !sig) return null;
    const expected = createHmac('sha256', secret()).update(`${header}.${body}`).digest();
    const given = Buffer.from(sig, 'base64url');
    if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (typeof payload.exp !== 'number' || payload.exp < Date.now() / 1000) return null;
    return { sub: Number(payload.sub), email: String(payload.email) };
  } catch {
    return null;
  }
}

export type AdminSession = { id: number; email: string };

export function adminFromRequest(request: NextRequest): AdminSession | null {
  const p = verifyToken(request.cookies.get(ADMIN_COOKIE)?.value);
  return p ? { id: p.sub, email: p.email } : null;
}

/** Every admin route starts with this: `const admin = await requireAdmin(request); if (admin instanceof NextResponse) return admin;` */
export async function requireAdmin(request: NextRequest): Promise<AdminSession | NextResponse> {
  if (crossSite(request)) return fail('Request refused.', 403);
  const admin = adminFromRequest(request);
  if (!admin) return fail('Please log in as an admin.', 401);
  try {
    await ensureCafe();
  } catch (e) {
    console.error(e);
    return fail('The database is not ready. Try again.', 503);
  }
  return admin;
}

// ---------- first-run data ----------

const photo = (id: string) => (id.startsWith('http') ? id : `https://images.unsplash.com/photo-${id}?auto=format&fit=crop&w=800&h=800&q=75`);

const CATEGORIES: [number, string, string][] = [
  [1, 'Coffee', 'Espresso drinks, hot and iced'],
  [2, 'Tea and matcha', 'Matcha, milk tea and tea'],
  [3, 'Smoothies', 'Blended fruit drinks'],
  [4, 'Breakfast', 'Served until 11 am'],
  [5, 'Pastries', 'Baked fresh every morning'],
  [6, 'Desserts', 'Cakes and sweet things'],
];

const ITEMS: [number, number, string, string, number, string][] = [
  [1, 1, 'Iced Americano', 'Double espresso over ice. Clean, bright and refreshing.', 2.0, '1632099820044-916a57ceef05'],
  [2, 1, 'Cappuccino', 'Rich double shot topped with velvety micro-foam.', 3.0, '1559001724-fbad036dbc9e'],
  [3, 1, 'Flat White', 'Smooth and strong, with a thin layer of silky milk.', 3.25, '1611134434995-456b75d76d68'],
  [4, 1, 'Iced Latte', 'Espresso, cold milk and ice. Lightly sweet.', 3.5, '1634863619588-85ff90ef2904'],
  [5, 2, 'Matcha Latte', 'Ceremonial-grade matcha whisked with steamed milk.', 3.5, '1686794154608-e45c831ef567'],
  [6, 2, 'Classic Milk Tea', 'Black tea, creamy milk and chewy tapioca pearls.', 2.75, 'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/de/Ice_bubble_milk_tea_with_tapioca_balls_of_Mister_Donut_in_Japan.jpg/960px-Ice_bubble_milk_tea_with_tapioca_balls_of_Mister_Donut_in_Japan.jpg'],
  [7, 3, 'Strawberry Smoothie', 'Fresh strawberries blended with milk and a touch of honey.', 3.75, '1638176311291-36b0eacc6b08'],
  [8, 3, 'Berry Blush Smoothie', 'Mixed berries, yogurt and ice. Light and fruity.', 3.75, '1633108787619-9455a0ca4522'],
  [9, 4, 'Sunny Egg Toast', 'Toasted sourdough with a fried egg and olive oil.', 4.5, '1525351484163-7529414344d8'],
  [10, 5, 'Butter Croissant', 'Flaky, golden and baked every morning.', 2.5, '1691480162735-9b91238080f6'],
  [11, 6, 'Berry Cheesecake', 'Creamy baked cheesecake with fresh berries.', 3.5, '1724952727574-49fe24cd5dcc'],
  [12, 6, 'Chocolate Cake', 'Dark chocolate sponge with a silky ganache.', 3.25, '1642587012299-6efe2bc26c81'],
  [13, 6, 'Strawberry Shortcake', 'Soft sponge, whipped cream and ripe strawberries.', 3.75, '1600326145552-327f74b9c189'],
];

const newToken = () => randomBytes(9).toString('base64url');

let ready: Promise<void> | null = null;

/** Once per process: the first admin (from ADMIN_EMAIL / ADMIN_PASSWORD) and the sample menu and tables. */
export function ensureCafe(): Promise<void> {
  ready ??= init().catch((e) => {
    ready = null;
    throw e;
  });
  return ready;
}

async function init() {
  const db = await cafeDb();
  // Existing first admin becomes the protected primary administrator.
  const adminColumns = await db.execute('PRAGMA table_info(cafe_admins)');
  if (!adminColumns.rows.some((row) => String(row.name) === 'role')) {
    await db.execute("ALTER TABLE cafe_admins ADD COLUMN role TEXT NOT NULL DEFAULT 'super_admin'");
  }
  await db.execute("UPDATE categories SET type = CASE WHEN id IN (1, 2, 3) THEN 'drinks' WHEN id = 4 THEN 'food' WHEN id = 5 THEN 'snacks' WHEN id = 6 THEN 'desserts' ELSE type END WHERE id BETWEEN 1 AND 6 AND type = 'other'");
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const pw = process.env.ADMIN_PASSWORD;
  if (email && pw) {
    await db.execute({
      sql: 'INSERT INTO cafe_admins (username, email, password) SELECT ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM cafe_admins)',
      args: ['Admin', email, hashPassword(pw)],
    });
  }
  await seedOnce('cafe-categories', CATEGORIES.map(([id, name, d], i) => ({
    sql: 'INSERT OR IGNORE INTO categories (id, name, description, sort_order) VALUES (?, ?, ?, ?)',
    args: [id, name, d, i + 1],
  })));
  await seedOnce('cafe-menu', ITEMS.map(([id, cat, name, d, price, img]) => ({
    sql: 'INSERT OR IGNORE INTO menu_items (id, category_id, name, description, price, image, is_available, is_sample) VALUES (?, ?, ?, ?, ?, ?, 1, 1)',
    args: [id, cat, name, d, price, photo(img)],
  })));
  const tables: [number, string, string, string][] = [
    [1, 'Table 01', 'Window seat', 'active'],
    [2, 'Table 02', 'Window seat', 'active'],
    [3, 'Table 03', 'Garden side', 'active'],
    [4, 'Table 04', 'Garden side', 'inactive'],
  ];
  await seedOnce('cafe-tables', tables.map(([id, num, name, status]) => ({
    sql: 'INSERT OR IGNORE INTO cafe_tables (id, table_number, table_name, qr_code_token, status) VALUES (?, ?, ?, ?, ?)',
    args: [id, num, name, newToken(), status],
  })));
}

export { newToken };
