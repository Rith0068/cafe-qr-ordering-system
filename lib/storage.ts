/**
 * This app's file storage (KOOMPI Cloud). Its key (KCONSOLE_STORAGE_KEY) can
 * delete ANY file in the app's storage, so the server decides whose a file is
 * before it keeps or deletes one: each person's files sit in a folder of their
 * own, users/<their id>/, and a file key the browser sends is taken only when
 * isFileOf() says it is that person's.
 */

/** The folder a person's uploads go in. */
export function userFolder(uid: string): string {
    return `users/${uid.replace(/[^A-Za-z0-9_-]/g, '_')}`;
}

/**
 * Whether `key` is a file in the folder of one of these people:
 * org_<id>/<storage name>/users/<person>/<file>. Check every key that came
 * from a browser with this before saving it or deleting it.
 */
export function isFileOf(key: unknown, uids: string[]): key is string {
    if (typeof key !== 'string' || key.length > 512) return false;
    const parts = key.split('/');
    if (parts.length !== 5) return false;
    const [org, bucket, users, person, file] = parts;
    return /^org_[0-9a-f]{24}$/.test(org)
        && /^[A-Za-z0-9._-]+$/.test(bucket)
        && users === 'users'
        && uids.some((uid) => uid !== '' && userFolder(uid) === `users/${person}`)
        && /^[A-Za-z0-9_-][A-Za-z0-9._-]*$/.test(file);
}

/** Delete one file of this app's storage by its key. Call it only with a key isFileOf() accepted. */
export const deleteFile = async (key: string): Promise<boolean> => {
    const storageUrl = process.env.KCONSOLE_STORAGE_URL || 'https://api-kconsole.koompi.cloud';
    const apiKey = process.env.KCONSOLE_STORAGE_KEY;

    if (!apiKey) {
        console.warn('Storage configuration missing (KEY)');
        return false;
    }

    try {
        const response = await fetch(`${storageUrl}/api/storage/objects?key=${encodeURIComponent(key)}`, {
            method: 'DELETE',
            headers: {
                'x-api-key': apiKey,
            },
        });

        if (!response.ok) {
            console.error(`Failed to delete file from storage: ${response.status} ${response.statusText}`, await response.text());
            return false;
        }

        return true;
    } catch (error) {
        console.error('Error deleting file from storage:', error);
        return false;
    }
};

/** Delete a file only when it is in the folder of one of these people; anything else is left alone. */
export async function deleteFileOf(key: unknown, uids: string[]): Promise<boolean> {
    if (!isFileOf(key, uids)) {
        if (key) console.warn('Storage: not deleting a file outside the person\'s own folder');
        return false;
    }
    return deleteFile(key);
}
