'use client';

import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { STATUS, type OrderStatus } from '@/lib/cafe-client';

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`cf-badge ${STATUS[status].cls}`}>{STATUS[status].label}</span>;
}

export function Modal({ title, onClose, children, wide }: { title: string; onClose: () => void; children: ReactNode; wide?: boolean }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);
  return (
    <div className="cf-overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`cf-modal ${wide ? 'cf-modal-wide' : ''}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="cf-modal-head">
          <h2>{title}</h2>
          <button type="button" className="cf-icon-btn" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Empty({ icon, title, hint, action }: { icon: ReactNode; title: string; hint?: string; action?: ReactNode }) {
  return (
    <div className="cf-empty">
      <div className="cf-empty-icon">{icon}</div>
      <p className="cf-empty-title">{title}</p>
      {hint && <p className="cf-muted">{hint}</p>}
      {action}
    </div>
  );
}

export function Skeleton({ h = 80, n = 3 }: { h?: number; n?: number }) {
  return (
    <div className="cf-skel-wrap" aria-busy="true" aria-label="Loading">
      {Array.from({ length: n }).map((_, i) => (
        <div key={i} className="cf-skel" style={{ height: h }} />
      ))}
    </div>
  );
}
