import { getToken } from '@/lib/auth';
import type { AuthUser, Todo } from '@/lib/types';
import { uploadRefusal } from '@/lib/upload-rules';

/**
 * Client-side API helpers.
 *
 * All calls run in the browser against the app's own API routes, attaching the
 * KOOMPI access token. Keeping data access on the client keeps the server
 * stateless and the UI fast.
 */

function authHeaders(json = false): HeadersInit {
  const token = getToken();
  return {
    ...(json ? { 'Content-Type': 'application/json' } : {}),
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
  };
}

async function parse<T>(res: Response, errorMessage: string): Promise<T> {
  if (!res.ok) {
    throw new Error(errorMessage);
  }
  return res.json() as Promise<T>;
}

export async function listTodos(): Promise<Todo[]> {
  const res = await fetch('/api/todos', { headers: authHeaders() });
  const data = await parse<{ todos: Todo[] }>(res, 'Failed to load todos');
  return data.todos ?? [];
}

export async function createTodo(input: {
  title: string;
  imageUrl?: string | null;
}): Promise<Todo> {
  const res = await fetch('/api/todos', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify(input),
  });
  const data = await parse<{ todo: Todo }>(res, 'Failed to add todo');
  return data.todo;
}

export async function updateTodo(
  id: string,
  updates: Partial<{ title: string; completed: number; imageUrl: string | null }>
): Promise<Todo> {
  const res = await fetch(`/api/todos/${id}`, {
    method: 'PUT',
    headers: authHeaders(true),
    body: JSON.stringify(updates),
  });
  const data = await parse<{ todo: Todo }>(res, 'Failed to update todo');
  return data.todo;
}

export async function deleteTodo(id: string): Promise<void> {
  const res = await fetch(`/api/todos/${id}`, {
    method: 'DELETE',
    headers: authHeaders(),
  });
  await parse(res, 'Failed to delete todo');
}

/**
 * Upload an image via KOOMPI Cloud storage's presigned-URL flow:
 * request token -> PUT to storage -> confirm completion, as the signed-in
 * person (the routes refuse anyone else). Returns the object key.
 */
export async function uploadImage(file: File): Promise<string> {
  // The server checks the same rules (lib/upload-rules.ts); this says no sooner.
  const refusal = uploadRefusal(file.type, file.size);
  if (refusal) throw new Error(refusal);

  const tokenRes = await fetch('/api/upload/token', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({
      contentType: file.type,
      size: file.size,
    }),
  });
  if (!tokenRes.ok) {
    // The server's own words when it has some: too big, not a picture, too many today.
    const refused = await tokenRes.json().catch(() => null);
    throw new Error((tokenRes.status === 400 || tokenRes.status === 429) && refused?.error ? refused.error : 'Failed to get upload token');
  }
  const { uploadUrl, key, objectId } = (await tokenRes.json()) as {
    uploadUrl: string;
    key: string;
    objectId: string;
  };

  // The same Content-Type the upload was asked for: storage refuses any other.
  const uploadRes = await fetch(uploadUrl, {
    method: 'PUT',
    headers: { 'Content-Type': file.type },
    body: file,
  });
  if (!uploadRes.ok) throw new Error('Failed to upload file');

  const completeRes = await fetch('/api/upload/complete', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ objectId }),
  });
  await parse(completeRes, 'Failed to complete upload');

  return key;
}

const STORAGE_PUBLIC_URL =
  process.env.NEXT_PUBLIC_STORAGE_PUBLIC_URL || 'https://storage.koompi.cloud';

/** Build the public URL the browser fetches an uploaded image from. */
export function imageSrc(key?: string | null): string {
  return key ? `${STORAGE_PUBLIC_URL}/${key}` : '';
}

export interface Product {
  id: string;
  name: string;
  amount: string;
  currency: 'USD' | 'KHR';
  description: string;
}

export interface Order {
  id: string;
  product_id: string;
  amount: string;
  currency: 'USD' | 'KHR';
  status: 'pending' | 'paid' | 'failed';
  payment_id: string | null;
  created_at: string;
  paid_at: string | null;
}

/** Products and this person's orders (none when signed out); `paymentId` (back from paying) has the server check that payment first. */
export async function listOrders(
  paymentId?: string | null
): Promise<{ enabled: boolean; products: Product[]; orders: Order[] }> {
  const q = paymentId ? `?payment_id=${encodeURIComponent(paymentId)}` : '';
  const res = await fetch(`/api/payments${q}`, { headers: authHeaders() });
  return parse(res, 'Failed to load payments');
}

/** An unpaid order and the link to pay it (ABA, ACLEDA, Wing or KHQR). */
export async function checkout(productId: string): Promise<{ orderId: string; checkoutUrl: string }> {
  const res = await fetch('/api/payments/checkout', {
    method: 'POST',
    headers: authHeaders(true),
    body: JSON.stringify({ productId }),
  });
  return parse(res, 'Failed to start the payment');
}

/** Who is signed in and whether they are an admin (lib/admin.ts); null when signed out or the session ended. */
export async function getMe(): Promise<{ user: AuthUser; isAdmin: boolean } | null> {
  if (!getToken()) return null;
  const res = await fetch('/api/me', { headers: authHeaders(), cache: 'no-store' });
  if (res.status === 401) return null;
  return parse(res, 'Could not check who is signed in');
}

export interface Admin {
  userId: string;
  name: string | null;
  email: string | null;
  avatar: string | null;
  /** The person named by KOOMPI_OWNER_ID: always an admin, can't be removed. */
  owner: boolean;
  you: boolean;
  addedBy: string | null;
  createdAt: string | null;
}

/** The app's admins (admins only). */
export async function listAdmins(): Promise<Admin[]> {
  const res = await fetch('/api/admins', { headers: authHeaders(), cache: 'no-store' });
  const data = await parse<{ admins: Admin[] }>(res, 'Could not load the admins');
  return data.admins ?? [];
}

/** Make someone an admin by their id in this app (a users.user_key) or their KOOMPI ID: they must have signed in here once. */
export async function addAdmin(userId: string): Promise<void> {
  const res = await fetch('/api/admins', { method: 'POST', headers: authHeaders(true), body: JSON.stringify({ userId }) });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Could not add the admin');
}

/** Stop someone being an admin (never the owner, never the last one). */
export async function removeAdmin(userId: string): Promise<void> {
  const res = await fetch(`/api/admins?userId=${encodeURIComponent(userId)}`, { method: 'DELETE', headers: authHeaders() });
  if (!res.ok) throw new Error((await res.json().catch(() => null))?.error ?? 'Could not remove the admin');
}
