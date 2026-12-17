"use client"

import * as React from "react"

/**
 * The cart of a shop's site, kept in this browser (localStorage) so it is
 * still there after a reload or the next visit, and the same in every tab.
 * Wrap the site in it once (app/layout.tsx, around SiteShell):
 *
 *   <CartProvider><SiteShell … actions={<CartButton />}>{children}</SiteShell></CartProvider>
 *
 * then anywhere: const { add, lines, count, subtotal } = useCart().
 * `id` is the thing as sold: a size or a choice is its own id
 * ("latte-large"). Prices here are for showing: the order's API route
 * prices each line again from the database, never from the browser.
 */

export interface CartItem {
  id: string
  name: string
  price: number
  image?: string | null
  /** A line under the name: "Large, less sugar". */
  note?: string
}

export interface CartLine extends CartItem {
  qty: number
}

export const MAX_QTY = 99

interface CartContextValue {
  lines: CartLine[]
  add: (item: CartItem, qty?: number) => void
  setQty: (id: string, qty: number) => void
  remove: (id: string) => void
  clear: () => void
  /** How many things, counting each one's quantity. */
  count: number
  subtotal: number
  currency: "USD" | "KHR"
  /** False until the browser has read the saved cart: show a placeholder, not "empty", before. */
  ready: boolean
  /** The CartSheet, opened by CartButton or after adding ("View cart"). */
  sheetOpen: boolean
  setSheetOpen: (open: boolean) => void
}

const CartContext = React.createContext<CartContextValue | null>(null)

const EMPTY: CartLine[] = []
const clampQty = (qty: number) => Math.max(0, Math.min(MAX_QTY, Math.floor(Number.isFinite(qty) ? qty : 0)))

/** Only lines that make sense: what another version of the site saved, or a hand edit, can't break the page. */
function cleanLines(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return EMPTY
  const seen = new Set<string>()
  const lines: CartLine[] = []
  for (const v of value) {
    if (!v || typeof v !== "object") continue
    const { id, name, price, qty, image, note } = v as Record<string, unknown>
    if (typeof id !== "string" || !id || seen.has(id) || typeof name !== "string") continue
    if (typeof price !== "number" || !Number.isFinite(price) || price < 0) continue
    const q = clampQty(Number(qty))
    if (q < 1) continue
    seen.add(id)
    lines.push({
      id,
      name,
      price,
      qty: q,
      ...(typeof image === "string" && image ? { image } : {}),
      ...(typeof note === "string" && note ? { note } : {}),
    })
  }
  return lines
}

interface Store {
  get: () => CartLine[]
  set: (lines: CartLine[]) => void
  subscribe: (listener: () => void) => () => void
}

const stores = new Map<string, Store>()

/** One store per storage key, shared by every hook on the page; another tab's change comes in through the storage event. */
function storeFor(key: string): Store {
  const existing = stores.get(key)
  if (existing) return existing
  let lines: CartLine[] | null = null
  const listeners = new Set<() => void>()
  const store: Store = {
    get() {
      if (lines === null) {
        try {
          lines = cleanLines(JSON.parse(window.localStorage.getItem(key) ?? "[]"))
        } catch {
          lines = EMPTY
        }
      }
      return lines
    },
    set(next) {
      lines = next
      try {
        if (next.length) window.localStorage.setItem(key, JSON.stringify(next))
        else window.localStorage.removeItem(key)
      } catch {
        // Storage is full or off: the cart still works until the page closes.
      }
      listeners.forEach((listener) => listener())
    },
    subscribe(listener) {
      listeners.add(listener)
      const onStorage = (event: StorageEvent) => {
        if (event.key !== key && event.key !== null) return
        lines = null
        listener()
      }
      window.addEventListener("storage", onStorage)
      return () => {
        listeners.delete(listener)
        window.removeEventListener("storage", onStorage)
      }
    },
  }
  stores.set(key, store)
  return store
}

const noSubscribe = () => () => {}

function CartProvider({
  children,
  storageKey = "cart",
  currency = "USD",
}: {
  children: React.ReactNode
  /** Where this browser keeps it; change it when one domain hosts two shops. */
  storageKey?: string
  /** What prices are in, for formatMoney. */
  currency?: "USD" | "KHR"
}) {
  const store = React.useMemo(() => (typeof window === "undefined" ? null : storeFor(storageKey)), [storageKey])
  // The server and the first paint see an empty cart; the saved one comes right after: no hydration mismatch.
  const lines = React.useSyncExternalStore(
    store?.subscribe ?? noSubscribe,
    () => store?.get() ?? EMPTY,
    () => EMPTY
  )
  const ready = React.useSyncExternalStore(noSubscribe, () => true, () => false)
  const [sheetOpen, setSheetOpen] = React.useState(false)

  const value = React.useMemo<CartContextValue>(() => {
    const update = (change: (lines: CartLine[]) => CartLine[]) => {
      if (store) store.set(change(store.get()))
    }
    const count = lines.reduce((n, line) => n + line.qty, 0)
    const subtotal = Math.round(lines.reduce((sum, line) => sum + line.price * line.qty, 0) * 100) / 100
    return {
      lines,
      count,
      subtotal,
      currency,
      ready,
      sheetOpen,
      setSheetOpen,
      add: (item, qty = 1) =>
        update((current) => {
          const at = current.findIndex((line) => line.id === item.id)
          if (at < 0) {
            const q = clampQty(qty)
            return q < 1 ? current : [...current, { ...item, qty: q }]
          }
          // The newest name, price and picture win: the menu may have changed since it was added.
          return current.map((line, i) => (i === at ? { ...line, ...item, qty: clampQty(line.qty + qty) || line.qty } : line))
        }),
      setQty: (id, qty) =>
        update((current) => {
          const q = clampQty(qty)
          return q < 1 ? current.filter((line) => line.id !== id) : current.map((line) => (line.id === id ? { ...line, qty: q } : line))
        }),
      remove: (id) => update((current) => current.filter((line) => line.id !== id)),
      clear: () => update(() => EMPTY),
    }
  }, [lines, currency, ready, sheetOpen, store])

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>
}

/** The cart: { lines, add(item, qty?), setQty(id, qty), remove(id), clear(), count, subtotal, ready }. Inside a CartProvider only. */
function useCart(): CartContextValue {
  const cart = React.useContext(CartContext)
  if (!cart) throw new Error("useCart needs a <CartProvider> around the page (app/layout.tsx)")
  return cart
}

export { CartProvider, useCart }
