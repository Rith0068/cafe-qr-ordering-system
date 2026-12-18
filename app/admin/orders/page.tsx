'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, ClipboardList, GripVertical, RefreshCw, X, XCircle } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, StatusBadge } from '@/components/cafe/ui';
import { api, fmtTime, money, NEXT_STATUS, STATUS, timeAgo, type Order, type OrderStatus } from '@/lib/cafe-client';

const COLUMNS: { status: OrderStatus; title: string }[] = [
  { status: 'pending', title: 'New' },
  { status: 'accepted', title: 'Accepted' },
  { status: 'preparing', title: 'Preparing' },
  { status: 'ready', title: 'Ready to serve' },
];

/** The element under the pointer that an order can be dropped on: a column or one of the move-dock buttons. */
function dropTargetAt(x: number, y: number): OrderStatus | null {
  const el = document.elementFromPoint(x, y) as HTMLElement | null;
  const zone = el?.closest<HTMLElement>('[data-drop-status]');
  return zone ? (zone.dataset.dropStatus as OrderStatus) : null;
}

interface DragState {
  order: Order;
  x: number;
  y: number;
  over: OrderStatus | null;
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<Order[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [, tick] = useState(0);
  const [fresh, setFresh] = useState<Set<number>>(() => new Set());
  const seen = useRef<Set<number> | null>(null);
  const busyRef = useRef<number | null>(null);
  const pointer = useRef<{ order: Order; pointerId: number; startX: number; startY: number; active: boolean } | null>(null);
  const dragPoint = useRef<{ x: number; y: number } | null>(null);
  const autoScroll = useRef<number | null>(null);
  const suppressClick = useRef(false);

  const stopAutoScroll = useCallback(() => {
    if (autoScroll.current != null) {
      cancelAnimationFrame(autoScroll.current);
      autoScroll.current = null;
    }
  }, []);

  const load = useCallback(async () => {
    try {
      const d = await api<{ orders: Order[] }>('/api/admin/orders?active=1&limit=200');
      const known = seen.current;
      if (known) {
        const added = d.orders.filter((o) => !known.has(o.id)).map((o) => o.id);
        if (added.length) {
          setFresh((cur) => {
            const next = new Set(cur);
            added.forEach((id) => next.add(id));
            return next;
          });
        }
      }
      seen.current = new Set(d.orders.map((o) => o.id));
      setOrders(d.orders);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load orders.');
    }
  }, []);

  useEffect(() => {
    load();
    const t = setInterval(load, 5000);
    const clock = setInterval(() => tick((n) => n + 1), 30000);
    return () => { clearInterval(t); clearInterval(clock); };
  }, [load]);

  // Never leave the grabbing cursor on the page if the board goes away mid-drag.
  useEffect(() => () => {
    pointer.current = null;
    dragPoint.current = null;
    if (autoScroll.current != null) cancelAnimationFrame(autoScroll.current);
    document.body.classList.remove('ad-is-dragging');
  }, []);

  const clearFresh = useCallback((id: number) => {
    setFresh((cur) => {
      if (!cur.has(id)) return cur;
      const next = new Set(cur);
      next.delete(id);
      return next;
    });
  }, []);

  const move = useCallback(async (o: Order, status: OrderStatus) => {
    if (o.order_status === status || busyRef.current === o.id) return;
    if (status === 'rejected' && !confirm(`Reject order ${o.order_number}?`)) return;
    busyRef.current = o.id;
    setBusy(o.id);
    setSelectedId((cur) => (cur === o.id ? null : cur));
    try {
      await api(`/api/admin/orders/${o.id}`, { method: 'PATCH', body: { status } });
      clearFresh(o.id);
      toast.success(`${o.order_number}: ${STATUS[status].label.toLowerCase()}`);
      await load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not update the order.');
      await load();
    } finally {
      busyRef.current = null;
      setBusy(null);
    }
  }, [clearFresh, load]);

  // ---- drag a card by hand (mouse from anywhere on the card, touch/pen from its head or grip) ----
  const startAutoScroll = (order: Order, pointerId: number) => {
    if (autoScroll.current != null) return;
    const step = () => {
      autoScroll.current = null;
      const p = pointer.current;
      const pt = dragPoint.current;
      if (!p || !p.active || p.pointerId !== pointerId || !pt) return;
      const edge = 72;
      let dy = 0;
      let dx = 0;
      if (pt.y < edge) dy = -Math.ceil((edge - pt.y) / 5);
      else if (pt.y > window.innerHeight - edge) dy = Math.ceil((pt.y - (window.innerHeight - edge)) / 5);
      const board = document.querySelector<HTMLElement>('.ad-board');
      if (board && board.scrollWidth > board.clientWidth + 1) {
        const r = board.getBoundingClientRect();
        if (pt.x < r.left + 64) dx = -Math.ceil((r.left + 64 - pt.x) / 5);
        else if (pt.x > r.right - 64) dx = Math.ceil((pt.x - (r.right - 64)) / 5);
      }
      if (dy) window.scrollBy(0, Math.max(-28, Math.min(28, dy)));
      if (dx) {
        const board = document.querySelector<HTMLElement>('.ad-board');
        if (board) board.scrollLeft += Math.max(-28, Math.min(28, dx));
      }
      if (dy || dx) {
        const over = dropTargetAt(pt.x, pt.y);
        setDrag((cur) =>
          cur && cur.order.id === order.id && cur.over === over ? cur : { order, x: pt.x, y: pt.y, over }
        );
      }
      autoScroll.current = requestAnimationFrame(step);
    };
    autoScroll.current = requestAnimationFrame(step);
  };

  const startPointer = (e: React.PointerEvent<HTMLElement>, o: Order) => {
    if (busyRef.current === o.id) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const el = e.target as HTMLElement;
    if (el.closest('button, a, input, textarea, select')) return;
    const fromTouchHead = !!el.closest('[data-drag-handle], [data-drag-zone]');
    if (e.pointerType !== 'mouse' && !fromTouchHead) return;
    pointer.current = { order: o, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY, active: false };
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // Pointer capture can fail if the pointer already ended.
    }
  };

  const cardPointerMove = (e: React.PointerEvent<HTMLElement>) => {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    if (!p.active) {
      if (Math.hypot(e.clientX - p.startX, e.clientY - p.startY) < 7) return;
      p.active = true;
      document.body.classList.add('ad-is-dragging');
      startAutoScroll(p.order, e.pointerId);
    }
    if (e.cancelable) e.preventDefault();
    dragPoint.current = { x: e.clientX, y: e.clientY };
    const over = dropTargetAt(e.clientX, e.clientY);
    setDrag((cur) =>
      cur && cur.order.id === p.order.id && cur.x === e.clientX && cur.y === e.clientY && cur.over === over
        ? cur
        : { order: p.order, x: e.clientX, y: e.clientY, over }
    );
  };

  const endPointer = (e: React.PointerEvent<HTMLElement>, cancelled: boolean) => {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointer.current = null;
    dragPoint.current = null;
    stopAutoScroll();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Already released.
    }
    document.body.classList.remove('ad-is-dragging');
    if (!p.active) return;
    suppressClick.current = true;
    setTimeout(() => { suppressClick.current = false; }, 80);
    const over = cancelled ? null : dropTargetAt(e.clientX, e.clientY);
    setDrag(null);
    if (over && over !== p.order.order_status) void move(p.order, over);
  };

  const abortPointer = (e: React.PointerEvent<HTMLElement>) => {
    const p = pointer.current;
    if (!p || p.pointerId !== e.pointerId) return;
    pointer.current = null;
    dragPoint.current = null;
    stopAutoScroll();
    document.body.classList.remove('ad-is-dragging');
    setDrag(null);
  };

  // ---- click a card, then click a column (or its Move here button) ----
  const selected = selectedId != null ? orders?.find((o) => o.id === selectedId) ?? null : null;
  const moving = drag?.order ?? selected;

  const cardClick = (e: React.MouseEvent<HTMLElement>, o: Order) => {
    if (suppressClick.current) return;
    const el = e.target as HTMLElement;
    if (el.closest('button, a, input, textarea, select')) return;
    if (busyRef.current === o.id) return;
    setSelectedId((cur) => (cur === o.id ? null : o.id));
  };

  const columnClick = (e: React.MouseEvent<HTMLElement>, status: OrderStatus) => {
    if (!selected) return;
    const el = e.target as HTMLElement;
    if (el.closest('button, a, input, textarea, select, .ad-order')) return;
    if (selected.order_status === status) return;
    void move(selected, status);
  };

  return (
    <>
      <div className="ad-head">
        <div>
          <h1>Live orders</h1>
          <p>Drag a card into a column, or click a card then a column, to move it by hand. On a phone, drag from the card&apos;s top edge. Updates every 5 seconds.</p>
        </div>
        <button type="button" className="cf-btn cf-btn-soft" onClick={load}><RefreshCw size={16} aria-hidden />Refresh</button>
      </div>

      {error && !orders && <Empty icon={<ClipboardList />} title="Could not load orders" hint={error} />}
      {!orders && !error && <div className="cf-skel" style={{ height: 260 }} aria-busy="true" />}
      {orders && orders.length === 0 && <Empty icon={<ClipboardList />} title="No open orders" hint="When a customer scans a table QR code and orders, it shows up here." />}
      {orders && orders.length > 0 && (
        <div className={`ad-board ${drag || selected ? 'is-moving' : ''}`}>
          {COLUMNS.map((col) => {
            const list = orders.filter((o) => o.order_status === col.status).reverse();
            const isOver = drag?.over === col.status;
            const canDropSelected = !!selected && selected.order_status !== col.status;
            return (
              <section
                key={col.status}
                className={`ad-col ${isOver ? 'is-over' : ''} ${canDropSelected ? 'is-target' : ''}`}
                aria-label={col.title}
                data-drop-status={col.status}
                onClick={(e) => columnClick(e, col.status)}
              >
                <div className="ad-col-head">
                  <span>{col.title}</span>
                  <span className="ad-col-tools">
                    {canDropSelected && (
                      <button
                        type="button"
                        className="ad-col-move"
                        onClick={(e) => { e.stopPropagation(); void move(selected, col.status); }}
                      >
                        Move here
                      </button>
                    )}
                    <span className="cf-badge cf-badge-muted">{list.length}</span>
                  </span>
                </div>
                {list.length === 0 && (
                  <p className="cf-muted" style={{ padding: '6px' }}>
                    {canDropSelected ? 'Drop or click here to move the order' : 'Nothing here.'}
                  </p>
                )}
                {list.map((o) => {
                  const isSelected = selected?.id === o.id;
                  const isDragging = drag?.order.id === o.id;
                  return (
                    <article
                      key={o.id}
                      className={`ad-order ${fresh.has(o.id) ? 'is-new' : ''} ${isSelected ? 'is-selected' : ''} ${isDragging ? 'is-dragging' : ''}`}
                      onPointerDown={(e) => startPointer(e, o)}
                      onPointerMove={cardPointerMove}
                      onPointerUp={(e) => endPointer(e, false)}
                      onPointerCancel={(e) => endPointer(e, true)}
                      onLostPointerCapture={abortPointer}
                      onClick={(e) => cardClick(e, o)}
                    >
                      <div className="ad-order-top">
                        <div className="ad-order-title" data-drag-zone>
                          <span className="ad-drag-handle" data-drag-handle title="Drag to move">
                            <GripVertical size={16} aria-hidden />
                          </span>
                          <div><strong>{o.table_number ?? 'Table'}</strong><div className="cf-muted">{o.order_number}</div></div>
                        </div>
                        <div style={{ textAlign: 'right' }}><StatusBadge status={o.order_status} /><div className="cf-muted" title={fmtTime(o.created_at)}>{timeAgo(o.created_at)}</div></div>
                      </div>
                      <ul>{o.items.map((l, i) => <li key={i}><span>{l.quantity} × {l.item_name}</span></li>)}</ul>
                      {o.special_instructions && <div className="ad-order-note"><strong>Note:</strong> {o.special_instructions}</div>}
                      <div className="ad-order-foot"><span>Total</span><span>{money(o.total_amount)}</span></div>
                      <div className="ad-order-btns">
                        {NEXT_STATUS[o.order_status].filter((s) => s !== 'rejected').map((s) => (
                          <button key={s} type="button" className="cf-btn cf-btn-sm" disabled={busy === o.id} onClick={() => move(o, s)}>{STATUS[s].action}</button>
                        ))}
                        {NEXT_STATUS[o.order_status].includes('rejected') && (
                          <button type="button" className="cf-btn cf-btn-sm cf-btn-danger" disabled={busy === o.id} onClick={() => move(o, 'rejected')}>Reject</button>
                        )}
                      </div>
                    </article>
                  );
                })}
              </section>
            );
          })}
        </div>
      )}

      {moving && (
        <div className="ad-move-dock" role="region" aria-label="Move order">
          <div className="ad-move-dock-label">
            <GripVertical size={16} aria-hidden />
            <span>Moving <strong>{moving.order_number}</strong></span>
            <span className="ad-move-dock-sub">{drag ? 'Drop on a column or a button' : 'Click a column or a button'}</span>
          </div>
          <div className="ad-move-dock-actions">
            <button
              type="button"
              data-drop-status="completed"
              className={`ad-move-done ${drag?.over === 'completed' ? 'is-over' : ''}`}
              disabled={busy === moving.id}
              onClick={() => void move(moving, 'completed')}
            >
              <CheckCircle2 size={17} aria-hidden /> Completed
            </button>
            <button
              type="button"
              data-drop-status="rejected"
              className={`ad-move-reject ${drag?.over === 'rejected' ? 'is-over' : ''}`}
              disabled={busy === moving.id}
              onClick={() => void move(moving, 'rejected')}
            >
              <XCircle size={17} aria-hidden /> Reject
            </button>
            <button
              type="button"
              className="ad-move-cancel"
              onClick={() => { setSelectedId(null); setDrag(null); }}
            >
              <X size={16} aria-hidden /> Cancel
            </button>
          </div>
        </div>
      )}

      {drag && (
        <div className="ad-drag-ghost" style={{ left: drag.x, top: drag.y }} aria-hidden>
          <GripVertical size={16} />
          <strong>{drag.order.table_number ?? 'Table'}</strong>
          <span>{drag.over ? `→ ${STATUS[drag.over].label}` : drag.order.order_number}</span>
        </div>
      )}
    </>
  );
}
