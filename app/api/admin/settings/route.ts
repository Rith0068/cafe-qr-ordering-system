import { NextRequest, NextResponse } from 'next/server';
import { cafeDb, fail, requireAdmin, toRows } from '@/lib/cafe';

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
const KEYS = Object.keys(DEFAULTS);
const HEX = /^#[0-9a-fA-F]{6}$/;

export async function GET(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const rows = toRows<{ key: string; value: string }>(await db.execute(
    "SELECT key, value FROM app_settings WHERE key LIKE 'branding.%'"
  ));
  const values = Object.fromEntries(rows.map((row) => [row.key.replace('branding.', ''), row.value]));
  return NextResponse.json({ branding: { ...DEFAULTS, ...values } }, { headers: { 'Cache-Control': 'no-store' } });
}

export async function PUT(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  const db = await cafeDb();
  const body = await request.json().catch(() => null);
  if (!body || typeof body !== 'object') return fail('Invalid settings.');
  const values: Record<string, string> = {};
  for (const key of KEYS) {
    if (body[key] === undefined) continue;
    const value = String(body[key] ?? '').trim();
    if (['primary', 'secondary', 'background', 'text', 'button'].includes(key) && !HEX.test(value)) {
      return fail(`Choose a valid color for ${key}.`);
    }
    if (key === 'name' && (!value || value.length > 60)) return fail('Website name must be 1–60 characters.');
    if (['logo', 'favicon'].includes(key) && value.length > 750000) return fail('Logo or favicon is too large. Use an image under 500 KB.');
    if (['logo', 'favicon'].includes(key) && value && !/^data:image\/(png|jpeg|jpg|webp|svg\+xml);base64,/.test(value) && !/^https:\/\//.test(value)) {
      return fail('Use a PNG, JPG, WebP, SVG image or a secure HTTPS image URL.');
    }
    values[key] = value;
  }
  const statements = Object.entries(values).map(([key, value]) => ({
    sql: "INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, CURRENT_TIMESTAMP) ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = CURRENT_TIMESTAMP",
    args: [`branding.${key}`, value],
  }));
  if (statements.length) await db.batch(statements, 'write');
  return NextResponse.json({ ok: true, branding: { ...DEFAULTS, ...values } });
}
