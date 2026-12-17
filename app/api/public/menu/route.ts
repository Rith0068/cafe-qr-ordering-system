import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, ensureCafe, fail, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

// GET /api/public/menu?table=<qr token>: the menu, and the table the QR code belongs to (no login).
export async function GET(request: NextRequest) {
  try {
    await ensureCafe();
    const db = await cafeDb();
    const token = (request.nextUrl.searchParams.get('table') || '').slice(0, 64);
    const [cats, items, tbl] = await db.batch(
      [
        { sql: 'SELECT id, name, description, type FROM categories ORDER BY sort_order, id', args: [] },
        { sql: 'SELECT id, category_id, name, description, price, image, is_available FROM menu_items ORDER BY category_id, id', args: [] },
        { sql: 'SELECT id, table_number, table_name, status FROM cafe_tables WHERE qr_code_token = ?', args: [token] },
      ],
      'read'
    );
    return NextResponse.json(
      { categories: toRows(cats), items: toRows(items), table: toRows(tbl)[0] ?? null },
      { headers: { 'Cache-Control': 'no-store' } }
    );
  } catch (e) {
    console.error('menu', e);
    return fail('Could not load the menu. Please try again.', 500);
  }
}
