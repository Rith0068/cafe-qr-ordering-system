import { NextResponse, type NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { getUserFromRequest, userId } from '@/lib/auth-server';
import type { AuthUser } from '@/lib/types';

/**
 * Who runs the app: its admins (server only). An admin is
 *   - the person whose KOOMPI ID is KOOMPI_OWNER_ID: always, and can't be removed;
 *   - with no KOOMPI_OWNER_ID, the first person who signs in (GET /api/me
 *     claims it, once, while there is no admin at all);
 *   - anyone an admin adds (app/api/admins), kept in the admins table;
 *   - in a KOOMPI Cloud preview only, its test person (koompi-preview), so the
 *     AI can try the owner's pages. A deployed app has no KOOMPI_PREVIEW_TOKEN.
 * Check it on the server for every owner action: requireAdmin(request). What
 * the browser shows (useAdmin, AdminOnly) is only for showing.
 */

const PREVIEW_ID = 'koompi-preview';

const ownerId = () => (process.env.KOOMPI_OWNER_ID ?? '').trim();
const previewOn = () => (process.env.KOOMPI_PREVIEW_TOKEN ?? '').length >= 32;

/** Whether this KOOMPI ID or app id is the owner's (KOOMPI_OWNER_ID), without asking the database. */
function isOwnerId(id: string | null | undefined): boolean {
  const owner = ownerId();
  return !!owner && !!id && id === owner;
}

/**
 * Whether the person is an admin: one trip to the database at most.
 * claimFirst (GET /api/me only): with no KOOMPI_OWNER_ID and no admin yet,
 * this person becomes the first, in the same trip.
 */
export async function isAdmin(user: AuthUser, { claimFirst = false }: { claimFirst?: boolean } = {}): Promise<boolean> {
  const id = userId(user);
  if (!id) return false;
  if (id === PREVIEW_ID) return previewOn(); // never saved: a preview's tester can't take a real app's place
  const owner = ownerId();
  if (isOwnerId(id) || isOwnerId(user.koompi_id)) return true;

  const db = await getDb();
  if (!db) return false;
  const check = {
    // Their row in admins, or their users row holding the owner's KOOMPI ID (someone from Telegram has a tg_ key: lib/users.ts).
    sql: `SELECT EXISTS (SELECT 1 FROM admins WHERE user_id = ?) AS admin,
                 EXISTS (SELECT 1 FROM users WHERE user_key = ? AND koompi_id = ? AND ? <> '') AS owner`,
    args: [id, id, owner, owner],
  };
  if (claimFirst && !owner) {
    // Only while there is no admin: two first sign-ins at once can't both win (one statement, one trip).
    const [claimed, found] = await db.batch([
      {
        sql: `INSERT INTO admins (user_id, added_by) SELECT ?, 'first sign-in' WHERE NOT EXISTS (SELECT 1 FROM admins) RETURNING user_id`,
        args: [id],
      },
      check,
    ], 'write');
    if (claimed.rows.length) console.log(`Admins: ${id} is the first admin (the first to sign in; set KOOMPI_OWNER_ID to choose)`);
    return Number(found.rows[0]?.admin) === 1 || Number(found.rows[0]?.owner) === 1;
  }
  const found = await db.execute(check);
  return Number(found.rows[0]?.admin) === 1 || Number(found.rows[0]?.owner) === 1;
}

/**
 * For an owner-only API route: { user } when the request is an admin's,
 * otherwise the answer to send back (401 signed out, 403 not an admin).
 *
 *   const admin = await requireAdmin(request);
 *   if (admin instanceof NextResponse) return admin;
 */
export async function requireAdmin(request: NextRequest): Promise<{ user: AuthUser } | NextResponse> {
  const user = await getUserFromRequest(request);
  if (!user) return NextResponse.json({ error: 'Sign in first' }, { status: 401 });
  try {
    if (await isAdmin(user)) return { user };
  } catch (error) {
    console.error('Admins: could not check an admin:', error);
    return NextResponse.json({ error: 'Could not check your access. Try again.' }, { status: 503 });
  }
  return NextResponse.json({ error: 'Only the owner can do this' }, { status: 403 });
}

/** KOOMPI_OWNER_ID: the owner's KOOMPI ID, or '' when the first person to sign in is the admin. */
export function ownerKoompiId(): string {
  return ownerId();
}
