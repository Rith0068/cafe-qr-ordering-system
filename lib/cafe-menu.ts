import { isFileOf } from '@/lib/storage';
import { money2 } from '@/lib/cafe';

export type ItemInput = { name: string; description: string | null; price: number; category_id: number; image: string | null; is_available: number };

/** Checks the fields of a menu item form. Returns the clean values, or the message to show. */
export function parseItem(b: Record<string, unknown>): ItemInput | string {
  const name = String(b.name ?? '').trim();
  const description = String(b.description ?? '').trim().slice(0, 300);
  const price = Number(b.price);
  const category_id = Number(b.category_id);
  const image = b.image ? String(b.image).trim() : null;
  if (!name || name.length > 80) return 'Enter an item name (up to 80 characters).';
  if (!Number.isFinite(price) || price < 0 || price > 1000) return 'Enter a price between 0 and 1000.';
  if (!Number.isInteger(category_id)) return 'Choose a category.';
  if (image && !(/^https:\/\/[^\s]{4,480}$/.test(image) || isFileOf(image, ['admin']))) return 'That image is not valid. Upload it again.';
  return {
    name,
    description: description || null,
    price: money2(price),
    category_id,
    image,
    is_available: b.is_available === 0 || b.is_available === false ? 0 : 1,
  };
}
