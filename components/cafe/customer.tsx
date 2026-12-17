'use client';

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Coffee, Minus, Plus } from 'lucide-react';
import { api, menuImg, type Category, type MenuItem, type PublicTable } from '@/lib/cafe-client';

/** The customer side: the table from the QR code, the menu and the cart. No account anywhere. */

interface Line { id: number; qty: number }

interface Ctx {
  loading: boolean;
  error: string | null;
  token: string | null;
  table: PublicTable | null;
  invalidTable: boolean;
  canOrder: boolean;
  categories: Category[];
  items: MenuItem[];
  lines: { item: MenuItem; qty: number }[];
  count: number;
  subtotal: number;
  note: string;
  setNote: (v: string) => void;
  qtyOf: (id: number) => number;
  add: (id: number, qty?: number) => void;
  setQty: (id: number, qty: number) => void;
  clear: () => void;
  reload: () => Promise<void>;
}

const CustomerCtx = createContext<Ctx | null>(null);
export function useCustomer(): Ctx {
  const c = useContext(CustomerCtx);
  if (!c) throw new Error('CustomerProvider is missing');
  return c;
}

const TABLE_KEY = 'cafe_table';
const CART_KEY = 'cafe_cart';
const MAX_QTY = 20;

export function CustomerProvider({ children }: { children: ReactNode }) {
  const [token, setToken] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const [table, setTable] = useState<PublicTable | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [items, setItems] = useState<MenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [raw, setRaw] = useState<Line[]>([]);
  const [note, setNote] = useState('');

  // The QR code opens /menu?table=<token>: keep the token, and the cart that belongs to that table.
  useEffect(() => {
    try {
      const fromUrl = new URLSearchParams(window.location.search).get('table');
      const t = fromUrl || localStorage.getItem(TABLE_KEY);
      if (fromUrl) localStorage.setItem(TABLE_KEY, fromUrl);
      const saved = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
      if (saved && t && saved.token === t) {
        setRaw(Array.isArray(saved.lines) ? saved.lines : []);
        setNote(typeof saved.note === 'string' ? saved.note : '');
      }
      setToken(t);
    } catch {
      // Storage can be blocked: the menu still works, the cart just is not kept.
    }
    setStarted(true);
  }, []);

  const reload = useCallback(async () => {
    try {
      const data = await api<{ categories: Category[]; items: MenuItem[]; table: PublicTable | null }>(
        `/api/public/menu${token ? `?table=${encodeURIComponent(token)}` : ''}`
      );
      setCategories(data.categories);
      setItems(data.items);
      setTable(data.table);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the menu.');
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (started) reload();
  }, [started, reload]);

  useEffect(() => {
    if (!started) return;
    try {
      localStorage.setItem(CART_KEY, JSON.stringify({ token, lines: raw, note }));
    } catch {
      // ignore
    }
  }, [started, token, raw, note]);

  const lines = useMemo(
    () => raw.map((l) => ({ item: items.find((i) => i.id === l.id), qty: l.qty })).filter((l): l is { item: MenuItem; qty: number } => !!l.item && !!l.item.is_available),
    [raw, items]
  );
  const count = lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = lines.reduce((s, l) => s + l.item.price * l.qty, 0);

  const qtyOf = useCallback((id: number) => raw.find((l) => l.id === id)?.qty ?? 0, [raw]);
  const setQty = useCallback((id: number, qty: number) => {
    setRaw((cur) => {
      if (qty <= 0) return cur.filter((l) => l.id !== id);
      const n = Math.min(qty, MAX_QTY);
      return cur.some((l) => l.id === id) ? cur.map((l) => (l.id === id ? { id, qty: n } : l)) : [...cur, { id, qty: n }];
    });
  }, []);
  const add = useCallback((id: number, qty = 1) => {
    setRaw((cur) => {
      const have = cur.find((l) => l.id === id)?.qty ?? 0;
      const n = Math.min(have + qty, MAX_QTY);
      return have ? cur.map((l) => (l.id === id ? { id, qty: n } : l)) : [...cur, { id, qty: n }];
    });
  }, []);
  const clear = useCallback(() => {
    setRaw([]);
    setNote('');
  }, []);

  const value: Ctx = {
    loading, error, token, table,
    invalidTable: !!token && !loading && !error && !table,
    canOrder: !!table && table.status === 'active',
    categories, items, lines, count, subtotal, note, setNote, qtyOf, add, setQty, clear, reload,
  };
  return <CustomerCtx.Provider value={value}>{children}</CustomerCtx.Provider>;
}

export function FoodImg({ src, alt, className = '' }: { src?: string | null; alt: string; className?: string }) {
  const [bad, setBad] = useState(false);
  const url = menuImg(src);
  if (!url || bad) {
    return (
      <div className={`cf-img cf-img-empty ${className}`} role="img" aria-label={alt}>
        <Coffee size={28} aria-hidden />
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt={alt} loading="lazy" onError={() => setBad(true)} className={`cf-img ${className}`} />;
}

export function QtyStepper({ qty, onChange, label, min = 0 }: { qty: number; onChange: (n: number) => void; label: string; min?: number }) {
  return (
    <div className="cf-qty" role="group" aria-label={`Quantity of ${label}`}>
      <button type="button" onClick={() => onChange(Math.max(min, qty - 1))} aria-label={`Remove one ${label}`}>
        <Minus size={16} />
      </button>
      <span aria-live="polite">{qty}</span>
      <button type="button" onClick={() => onChange(Math.min(MAX_QTY, qty + 1))} disabled={qty >= MAX_QTY} aria-label={`Add one ${label}`}>
        <Plus size={16} />
      </button>
    </div>
  );
}
