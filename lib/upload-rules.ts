/**
 * What this app lets a person upload. The server (app/api/upload/token)
 * enforces it; the browser (lib/api.ts) reads the same rules to say no sooner.
 * The storage is this app's and paid for, and its files are public, so change
 * these on purpose: never pass a type, size or file name from the browser on
 * unchecked, and never allow text/html, image/svg+xml or scripts (they would
 * run as a page for anyone given the link).
 */
export const UPLOAD_TYPES: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
  'image/avif': 'avif',
};

/** The largest file, in bytes. */
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** How many uploads one person may start in 24 hours. */
export const UPLOADS_PER_DAY = 50;

/** Why this file can't be uploaded, or null when it can. */
export function uploadRefusal(contentType: unknown, size: unknown): string | null {
  if (typeof contentType !== 'string' || !UPLOAD_TYPES[contentType]) {
    return 'Only pictures can be uploaded (JPEG, PNG, WebP, GIF or AVIF).';
  }
  if (typeof size !== 'number' || !Number.isInteger(size) || size <= 0) {
    return 'The file is empty.';
  }
  if (size > UPLOAD_MAX_BYTES) {
    return `The picture is too big: ${Math.floor(UPLOAD_MAX_BYTES / (1024 * 1024))} MB at most.`;
  }
  return null;
}
