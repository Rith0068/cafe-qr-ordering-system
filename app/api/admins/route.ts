import { NextRequest, NextResponse } from 'next/server';
import type { Row } from '@libsql/client';
import { getDb } from '@/lib/db';
import { userId } from '@/lib/auth-server';
import { ownerKoompiId, requireAdmin } from '@/lib/admin';

export const runtime = 'nodejs';

const answer = (body: Record<string, unknown>, status = 200) =>
  NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });
const text = (v: unknown) => (v === null || v === undefined || v === '' ? null : String(v));

/**
 * The app's admins (lib/admin.ts), for an admin only, checked here:
 *   GET                  the admins, with their names; the KOOMPI_OWNER_ID person first
 *   POST { userId }      make someone an admin: their id here (users.user_key) or their KOOMPI ID;
 *                        they must have signed in to the app once
 *   DELETE ?userId=…     stop someone being one: never the owner, never the last admin
 */
export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await getDb();
  if (!db) return answer({ error: 'Database not initialized' }, 503);

  const owner = ownerKoompiId();
  const me = userId(admin.user);
  const [rows, ownerRows] = await db.batch([
    `SELECT a.user_id, a.added_by, a.created_at, u.fullname, u.email, u.avatar, u.koompi_id
       FROM admins a LEFT JOIN users u ON u.user_key = a.user_id
      ORDER BY a.created_at, a.user_id`,
    {
      sql: `SELECT user_key, fullname, email, avatar FROM users
             WHERE ? <> '' AND (koompi_id = ? OR user_key = ?) ORDER BY user_key = ? DESC LIMIT 1`,
      args: [owner, owner, owner, owner],
    },
  ], 'read');

  const person = (row: Row | undefined, id: string, isOwner: boolean) => ({
    userId: id,
    name: text(row?.fullname),
    email: text(row?.email),
    avatar: text(row?.avatar),
    owner: isOwner,
    you: id === me,
    addedBy: text(row?.added_by),
    createdAt: text(row?.created_at),
  });
  const ownerRow = ownerRows.rows[0];
  const ownerKey = owner ? text(ownerRow?.user_key) ?? owner : null;
  const admins = [
    ...(ownerKey ? [person(ownerRow, ownerKey, true)] : []),
    ...rows.rows
      .filter((row) => String(row.user_id) !== ownerKey)
      .map((row) => person(row, String(row.user_id), !!owner && text(row.koompi_id) === owner)),
  ];
  return answer({ admins });
}

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const body = await request.json().catch(() => null);
  const id = typeof body?.userId === 'string' ? body.userId.trim() : '';
  if (!id || id.length > 200) return answer({ error: 'Say who: their id in this app or their KOOMPI ID' }, 400);
  const db = await getDb();
  if (!db) return answer({ error: 'Database not initialized' }, 503);

  // Found and added in one trip; already an admin is fine (OR IGNORE).
  const find = `FROM users WHERE user_key = ? OR koompi_id = ? ORDER BY user_key = ? DESC LIMIT 1`;
  const [added, found] = await db.batch([
    { sql: `INSERT OR IGNORE INTO admins (user_id, added_by) SELECT user_key, ? ${find} RETURNING user_id`, args: [userId(admin.user), id, id, id] },
    { sql: `SELECT user_key, fullname, email, avatar ${find}`, args: [id, id, id] },
  ], 'write');
  const row = found.rows[0];
  if (!row) return answer({ error: 'No one with that id has signed in to this app yet. Ask them to sign in once, then add them.' }, 404);
  return answer({
    admin: { userId: String(row.user_key), name: text(row.fullname), email: text(row.email), avatar: text(row.avatar) },
    added: added.rows.length > 0,
  }, added.rows.length ? 201 : 200);
}

export async function DELETE(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const id = request.nextUrl.searchParams.get('userId')?.trim() ?? '';
  if (!id) return answer({ error: 'Say who: ?userId=' }, 400);
  const owner = ownerKoompiId();
  if (owner && id === owner) return answer({ error: 'The owner (KOOMPI_OWNER_ID) is always an admin' }, 400);
  const db = await getDb();
  if (!db) return answer({ error: 'Database not initialized' }, 503);

  // The checks and the delete in one trip, all at once: two admins removing each other can't leave none.
  const isOwnerRow = `EXISTS (SELECT 1 FROM users WHERE user_key = ? AND koompi_id = ? AND ? <> '')`;
  const [info, removed] = await db.batch([
    {
      sql: `SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = ?) AS found, ${isOwnerRow} AS owner`,
      args: [id, id, owner, owner],
    },
    {
      sql: `DELETE FROM admins WHERE user_id = ? AND NOT ${isOwnerRow}
              AND (? <> '' OR (SELECT COUNT(*) FROM admins) > 1)
            RETURNING user_id`,
      args: [id, id, owner, owner, owner],
    },
  ], 'write');
  if (removed.rows.length) return answer({ removed: true });
  const state = info.rows[0];
  if (Number(state?.found) !== 1) return answer({ error: 'That person is not an admin' }, 404);
  if (Number(state?.owner) === 1) return answer({ error: 'The owner (KOOMPI_OWNER_ID) is always an admin' }, 400);
  return answer({ error: 'Keep at least one admin: add another before removing this one' }, 400);
}
