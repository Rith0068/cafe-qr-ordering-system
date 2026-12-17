'use client';

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { Armchair, BarChart3, ClipboardList, History, LayoutDashboard, LogOut, Menu as MenuIcon, QrCode, Settings, Tags, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { api, ApiError, money, type Order } from '@/lib/cafe-client';
import { CafeMark, useCafeBranding } from '@/components/cafe/branding';

const NAV = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard },
  { href: '/admin/orders', label: 'Orders', icon: ClipboardList },
  { href: '/admin/menu', label: 'Menu items', icon: UtensilsCrossed },
  { href: '/admin/categories', label: 'Categories', icon: Tags },
  { href: '/admin/tables', label: 'Tables', icon: Armchair },
  { href: '/admin/qr', label: 'QR codes', icon: QrCode },
  { href: '/admin/history', label: 'Order history', icon: History },
  { href: '/admin/reports', label: 'Sales reports', icon: BarChart3 },
  { href: '/admin/settings', label: 'Settings', icon: Settings },
];

function beep() {
  try {
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = new Ctx();
    [880, 1175].forEach((f, i) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.frequency.value = f;
      o.connect(g);
      g.connect(ctx.destination);
      g.gain.setValueAtTime(0.0001, ctx.currentTime + i * 0.18);
      g.gain.exponentialRampToValueAtTime(0.25, ctx.currentTime + i * 0.18 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + i * 0.18 + 0.16);
      o.start(ctx.currentTime + i * 0.18);
      o.stop(ctx.currentTime + i * 0.18 + 0.17);
    });
  } catch {
    // Browsers may block sound until the page has been tapped.
  }
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const brand = useCafeBranding();
  const path = usePathname();
  const router = useRouter();
  const isLogin = path === '/admin/login';
  const [admin, setAdmin] = useState<{ email: string; role?: string } | null>(null);
  const [checked, setChecked] = useState(false);
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(0);
  const seen = useRef<Set<number> | null>(null);

  // Who is logged in. Every admin API route also checks this on the server; this only decides what to show.
  useEffect(() => {
    if (isLogin || admin) return;
    let stop = false;
    api<{ admin: { email: string; role?: string } }>('/api/admin/me')
      .then((d) => !stop && (setAdmin(d.admin), setChecked(true)))
      .catch(() => !stop && router.replace('/admin/login'));
    return () => { stop = true; };
  }, [isLogin, admin, router]);

  useEffect(() => setOpen(false), [path]);

  // New orders: check every 5 seconds, tell the staff with a toast and a sound.
  useEffect(() => {
    if (!admin) return;
    let stop = false;
    const poll = async () => {
      try {
        const d = await api<{ orders: Order[] }>('/api/admin/orders?status=pending&limit=50');
        if (stop) return;
        setPending(d.orders.length);
        if (seen.current) {
          const known = seen.current;
          const fresh = d.orders.filter((o) => !known.has(o.id));
          fresh.forEach((o) =>
            toast(`New order from ${o.table_number ?? 'a table'}`, {
              description: `${o.order_number} · ${money(o.total_amount)}`,
              duration: 12000,
              action: { label: 'View', onClick: () => router.push('/admin/orders') },
            })
          );
          if (fresh.length) beep();
        }
        seen.current = new Set(d.orders.map((o) => o.id));
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) { setAdmin(null); router.replace('/admin/login'); }
      }
    };
    poll();
    const t = setInterval(poll, 5000);
    return () => { stop = true; clearInterval(t); };
  }, [admin, router]);

  useEffect(() => {
    if (isLogin) return;
    document.title = `${pending > 0 ? `(${pending}) ` : ''}Admin | ${brand.name}`;
  }, [pending, isLogin, path, brand.name]);

  const logout = async () => {
    await api('/api/admin/logout', { method: 'POST' }).catch(() => null);
    setAdmin(null);
    setChecked(false);
    seen.current = null;
    router.replace('/admin/login');
  };

  if (isLogin) return <>{children}</>;
  if (!checked || !admin) return <div className="ad-content" aria-busy="true"><div className="cf-skel" style={{ height: 120 }} /></div>;

  return (
    <div className="ad-shell">
      <aside className={`ad-side ${open ? 'is-open' : ''}`} aria-label="Admin navigation">
        <div className="ad-brand"><span className="cf-logo"><CafeMark size={22} /></span>{brand.name}</div>
        <nav className="ad-nav">
          {NAV.map((n) => {
            const active = n.href === '/admin' ? path === '/admin' : path.startsWith(n.href);
            return (
              <Link key={n.href} href={n.href} aria-current={active ? 'page' : undefined}>
                <n.icon size={19} aria-hidden />
                {n.label}
                {n.href === '/admin/orders' && pending > 0 && <span className="ad-count" aria-label={`${pending} pending`}>{pending}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="ad-user">
          <span>{admin.email}</span>
          <button type="button" onClick={logout}><LogOut size={18} aria-hidden />Log out</button>
        </div>
      </aside>
      <div className={`ad-scrim ${open ? 'is-open' : ''}`} onClick={() => setOpen(false)} />
      <div className="ad-main">
        <div className="ad-top">
          <button type="button" className="cf-icon-btn" onClick={() => setOpen(true)} aria-label="Open menu"><MenuIcon size={22} /></button>
          <strong>{brand.name}</strong>
          {pending > 0 && <Link href="/admin/orders" className="ad-count" style={{ marginLeft: 'auto' }}>{pending} new</Link>}
        </div>
        <main className="ad-content">{children}</main>
      </div>
    </div>
  );
}
