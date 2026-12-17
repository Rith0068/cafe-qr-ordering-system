import { NextResponse } from 'next/server';
import { cafeDb, ensureCafe, toRows } from '@/lib/cafe';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const DEFAULTS = {
  name: 'Brew & Bean',
  logo: '',
  favicon: '',
  primary: '#6F4E37',
  secondary: '#E8DDCC',
  background: '#F8F5EF',
  text: '#292522',
  button: '#6F4E37',
};

export async function GET() {
  try {
    await ensureCafe();
    const db = await cafeDb();
    const rows = toRows<{ key: string; value: string }>(await db.execute(
      "SELECT key, value FROM app_settings WHERE key LIKE 'branding.%'"
    ));
    const values = Object.fromEntries(rows.map((row) => [row.key.replace('branding.', ''), row.value]));
    return NextResponse.json({
      branding: { ...DEFAULTS, ...values },
    }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (error) {
    console.error('public settings', error);
    return NextResponse.json({ branding: DEFAULTS }, { headers: { 'Cache-Control': 'no-store' } });
  }
}
