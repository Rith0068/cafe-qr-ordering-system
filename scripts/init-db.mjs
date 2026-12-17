#!/usr/bin/env node
/**
 * Initialize / migrate the database (libSQL) schema.
 *
 * Usage:
 *   npm run db:init
 *
 * Reads DATABASE_URL and DATABASE_AUTH_TOKEN from the environment
 * (loads .env.local / .env automatically via Node's --env-file when available).
 */
import { createClient } from '@libsql/client';
import { readFileSync, existsSync } from 'node:fs';

// Minimal .env loader so this works without extra deps.
for (const file of ['.env.local', '.env']) {
  if (!existsSync(file)) continue;
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    const m = line.match(/^\s*([\w.-]+)\s*=\s*(.*)\s*$/);
    if (!m || line.trim().startsWith('#')) continue;
    const key = m[1];
    let val = m[2].replace(/^["']|["']$/g, '');
    if (!(key in process.env)) process.env[key] = val;
  }
}

// The same choice as lib/db.ts: a connected database (KOOMPI_DATABASE_*) first, the token that goes with the URL.
const url =
  process.env.KOOMPI_DATABASE_URL || process.env.DATABASE_URL || process.env.TURSO_DATABASE_URL || 'file:./data/dev.db';
const authToken =
  url === process.env.KOOMPI_DATABASE_URL ? process.env.KOOMPI_DATABASE_TOKEN
  : url === process.env.DATABASE_URL ? process.env.DATABASE_AUTH_TOKEN
  : process.env.TURSO_AUTH_TOKEN;

const client = createClient({ url, authToken });

// The same statements as SCHEMA in lib/db.ts: change both together. An older
// users table (koompi_id NOT NULL, no user_key) is brought up to date when the
// app starts (lib/db.ts upgradeUsers).
await client.batch(
  [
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
    `CREATE TABLE IF NOT EXISTS user_aliases (
      old_key TEXT PRIMARY KEY,
      user_key TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE TABLE IF NOT EXISTS uploads (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_uploads_user_created ON uploads(user_id, created_at)`,
    `CREATE TABLE IF NOT EXISTS todos (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      completed INTEGER DEFAULT 0,
      image_url TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )`,
    `CREATE INDEX IF NOT EXISTS idx_todos_user_created ON todos(user_id, created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_todos_completed ON todos(completed)`,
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
    `CREATE INDEX IF NOT EXISTS idx_orders_user_created ON orders(user_id, created_at)`,
    `CREATE INDEX IF NOT EXISTS idx_orders_payment_id ON orders(payment_id)`,
  ],
  'write'
);

console.log(`✓ Schema ready on ${url}`);
await client.close();
