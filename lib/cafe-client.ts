export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

/** fetch + JSON for the cafe's own API. Throws ApiError with a message that is safe to show. */
export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: opts.method ?? 'GET',
    headers: opts.body !== undefined ? { 'Content-Type': 'application/json' } : undefined,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    cache: 'no-store',
  }).catch(() => null);
  if (!res) throw new ApiError('No connection. Check your internet and try again.', 0);
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError((data && data.error) || 'Something went wrong. Please try again.', res.status);
  return data as T;
}

export type OrderStatus = 'pending' | 'accepted' | 'preparing' | 'ready' | 'completed' | 'rejected';

export type CategoryType = 'drinks' | 'food' | 'desserts' | 'snacks' | 'other';
export interface Category { id: number; name: string; description: string | null; type: CategoryType; sort_order?: number; item_count?: number }
export interface MenuItem {
  id: number; category_id: number; category_name?: string; category_type?: CategoryType; name: string; description: string | null;
  price: number; image: string | null; is_available: number; is_sample?: number;
}
export interface PublicTable { id: number; table_number: string; table_name: string | null; status: 'active' | 'inactive' }
export interface CafeTable extends PublicTable { qr_code_token: string; order_count?: number; created_at?: string }
export interface OrderLine { id?: number; menu_item_id?: number | null; item_name: string; quantity: number; unit_price: number; subtotal: number }
export interface Order {
  id: number; order_number: string; table_id: number; table_number?: string; table_name?: string | null;
  total_amount: number; order_status: OrderStatus; special_instructions: string | null;
  created_at: string; updated_at: string; items: OrderLine[];
}

export const NEXT_STATUS: Record<OrderStatus, OrderStatus[]> = {
  pending: ['accepted', 'rejected'],
  accepted: ['preparing', 'rejected'],
  preparing: ['ready', 'rejected'],
  ready: ['completed'],
  completed: [],
  rejected: [],
};

export const STATUS: Record<OrderStatus, { label: string; cls: string; action: string }> = {
  pending: { label: 'Pending', cls: 'cf-badge-warn', action: 'Pending' },
  accepted: { label: 'Accepted', cls: 'cf-badge-sand', action: 'Accept' },
  preparing: { label: 'Preparing', cls: 'cf-badge-brown', action: 'Start preparing' },
  ready: { label: 'Ready', cls: 'cf-badge-ok', action: 'Mark ready' },
  completed: { label: 'Completed', cls: 'cf-badge-muted', action: 'Complete' },
  rejected: { label: 'Rejected', cls: 'cf-badge-bad', action: 'Reject' },
};

export const money = (n: number | string) => `$${Number(n).toFixed(2)}`;

const STORAGE_URL = process.env.NEXT_PUBLIC_STORAGE_PUBLIC_URL || 'https://storage.koompi.cloud';
/** A menu photo: a full URL (sample photos) or a storage key (uploaded). */
export function menuImg(v?: string | null): string {
  if (!v) return '';
  return v.startsWith('http') ? v : `${STORAGE_URL}/${v}`;
}

const tz = 'Asia/Phnom_Penh';
export const fmtTime = (iso: string) => new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export const fmtDateTime = (iso: string) =>
  new Intl.DateTimeFormat('en-GB', { timeZone: tz, day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }).format(new Date(iso));
export const fmtDay = (ymd: string) => new Intl.DateTimeFormat('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short' }).format(new Date(ymd + 'T00:00:00Z'));

export function timeAgo(iso: string): string {
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDateTime(iso);
}
