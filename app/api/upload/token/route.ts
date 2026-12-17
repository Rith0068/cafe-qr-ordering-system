import { NextRequest, NextResponse } from 'next/server';
import { getDb } from '@/lib/db';
import { getUserFromRequest, userId } from '@/lib/auth-server';
import { userFolder } from '@/lib/storage';
import { UPLOAD_TYPES, UPLOADS_PER_DAY, uploadRefusal } from '@/lib/upload-rules';

export const runtime = 'nodejs';

// Config
// In KOOMPI Cloud deployment, these are injected automatically
const STORAGE_KEY = process.env.KCONSOLE_STORAGE_KEY;
const STORAGE_URL = process.env.KCONSOLE_STORAGE_URL || 'https://api-kconsole.koompi.cloud';

// POST /api/upload/token
// Requests a presigned URL from KOOMPI Cloud Storage, for a signed-in person only:
// the storage is this app's, and paid for. Each person's files go in a folder of
// their own (users/<their id>/), so whose a file is stays known. The server, not
// the browser, decides what may be uploaded (lib/upload-rules.ts): pictures only,
// a size limit, and a number of uploads a day for each person.
export async function POST(request: NextRequest) {
    const user = await getUserFromRequest(request);
    if (!user) {
        return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    if (!STORAGE_KEY) {
        return NextResponse.json({ error: 'Storage not configured (Missing KCONSOLE_STORAGE_KEY)' }, { status: 503 });
    }

    try {
        const { contentType, size } = await request.json();

        const refusal = uploadRefusal(contentType, size);
        if (refusal) {
            return NextResponse.json({ error: refusal }, { status: 400 });
        }

        const db = await getDb();
        if (!db) {
            return NextResponse.json({ error: 'Database not initialized' }, { status: 503 });
        }

        // One trip: forget this person's uploads older than a day, then count this
        // one, unless they already started UPLOADS_PER_DAY in the last 24 hours.
        const uid = userId(user);
        const [, counted] = await db.batch(
            [
                { sql: `DELETE FROM uploads WHERE user_id = ? AND created_at <= datetime('now', '-1 day')`, args: [uid] },
                {
                    sql: `INSERT INTO uploads (id, user_id)
                          SELECT ?, ? WHERE (SELECT COUNT(*) FROM uploads WHERE user_id = ?) < ?
                          RETURNING id`,
                    args: [crypto.randomUUID(), uid, uid, UPLOADS_PER_DAY],
                },
            ],
            'write'
        );
        if (counted.rows.length === 0) {
            return NextResponse.json({ error: 'That is a lot of uploads for one day. Try again tomorrow.' }, { status: 429 });
        }

        // Call KOOMPI Cloud Storage API. The file name is the server's own: the
        // browser's name could end in .html, and only the checked type is passed on.
        const response = await fetch(`${STORAGE_URL}/api/storage/upload-token`, {
            method: 'POST',
            headers: {
                'x-api-key': STORAGE_KEY,
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({
                filename: `upload.${UPLOAD_TYPES[contentType]}`,
                contentType,
                size,
                visibility: 'public', // We want public images for todos
                path: userFolder(uid),
            })
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to get upload token');
        }

        const data = await response.json();
        return NextResponse.json(data.data);

    } catch (error: any) {
        console.error('Upload setup failed:', error);
        return NextResponse.json({ error: error.message || 'Internal Server Error' }, { status: 500 });
    }
}
