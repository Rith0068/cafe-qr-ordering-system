import { NextRequest, NextResponse } from 'next/server';
import { fail, requireAdmin } from '@/lib/cafe';

export const runtime = 'nodejs';

const STORAGE_KEY = process.env.KCONSOLE_STORAGE_KEY;
const STORAGE_URL = process.env.KCONSOLE_STORAGE_URL || 'https://api-kconsole.koompi.cloud';

export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  if (!STORAGE_KEY) return fail('Image storage is not configured.', 503);
  try {
    const { objectId } = await request.json();
    if (!objectId) return fail('objectId is required.');
    const response = await fetch(`${STORAGE_URL}/api/storage/complete`, {
      method: 'POST',
      headers: { 'x-api-key': STORAGE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ objectId }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || 'Failed to complete upload');
    }
    const data = await response.json();
    return NextResponse.json(data.data);
  } catch (e) {
    console.error('upload complete', e);
    return fail('Could not finish the upload.', 500);
  }
}
