import { NextRequest, NextResponse } from 'next/server';
import { fail, requireAdmin } from '@/lib/cafe';
import { userFolder } from '@/lib/storage';
import { UPLOAD_TYPES, uploadRefusal } from '@/lib/upload-rules';

export const runtime = 'nodejs';

const STORAGE_KEY = process.env.KCONSOLE_STORAGE_KEY;
const STORAGE_URL = process.env.KCONSOLE_STORAGE_URL || 'https://api-kconsole.koompi.cloud';

// POST /api/admin/upload/token { contentType, size }: a presigned URL for a menu photo. Admin only; files live in users/admin/.
export async function POST(request: NextRequest) {
  const admin = await requireAdmin(request);
  if (admin instanceof NextResponse) return admin;
  if (!STORAGE_KEY) return fail('Image storage is not configured.', 503);
  try {
    const { contentType, size } = await request.json();
    const refusal = uploadRefusal(contentType, size);
    if (refusal) return fail(refusal);
    const response = await fetch(`${STORAGE_URL}/api/storage/upload-token`, {
      method: 'POST',
      headers: { 'x-api-key': STORAGE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        filename: `menu.${UPLOAD_TYPES[contentType]}`,
        contentType,
        size,
        visibility: 'public',
        path: userFolder('admin'),
      }),
    });
    if (!response.ok) {
      const error = await response.json().catch(() => null);
      throw new Error(error?.error || 'Failed to get upload token');
    }
    const data = await response.json();
    return NextResponse.json(data.data);
  } catch (e) {
    console.error('upload token', e);
    return fail('Could not start the upload.', 500);
  }
}
