'use client';

import { useCallback, useEffect, useState } from 'react';
import QRCode from 'qrcode';
import { Download, Image as ImageIcon, Printer, QrCode, RefreshCw } from 'lucide-react';
import { toast } from 'sonner';
import { Empty } from '@/components/cafe/ui';
import { api, type CafeTable } from '@/lib/cafe-client';
import { useCafeBranding } from '@/components/cafe/branding';

const qrUrl = (text: string, size: number) =>
  QRCode.toDataURL(text, { width: size, margin: 1, errorCorrectionLevel: 'M', color: { dark: '#3B2A1D', light: '#FFFFFF' } });

const loadImg = (src: string) =>
  new Promise<HTMLImageElement>((res, rej) => {
    const i = new Image();
    i.onload = () => res(i);
    i.onerror = rej;
    i.src = src;
  });

function rr(g: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

/** The table card as a PNG: cafe name, QR code, "Scan to view our menu" and the table. */
async function cardPng(url: string, table: string, cafeName: string): Promise<string> {
  const W = 900, H = 1200;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const g = cv.getContext('2d')!;
  try { await Promise.all([document.fonts.load('600 40px Poppins'), document.fonts.load('700 90px Poppins')]); } catch { /* fall back to sans-serif */ }
  g.fillStyle = '#F8F5EF'; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#E8DDCC'; g.lineWidth = 8; rr(g, 36, 36, W - 72, H - 72, 40); g.stroke();
  g.textAlign = 'center';
  g.fillStyle = '#6F4E37'; g.font = '600 40px Poppins, sans-serif'; g.fillText(cafeName, W / 2, 130);
  g.fillStyle = '#FFFFFF'; rr(g, 120, 190, 660, 660, 32); g.fill();
  g.strokeStyle = '#E8DDCC'; g.lineWidth = 3; g.stroke();
  g.drawImage(await loadImg(await qrUrl(url, 600)), 150, 220, 600, 600);
  g.fillStyle = '#6F655C'; g.font = '500 30px Poppins, sans-serif'; g.fillText('SCAN TO VIEW', W / 2, 930);
  g.fillStyle = '#6F4E37'; g.font = '700 92px Poppins, sans-serif'; g.fillText('Our Menu', W / 2, 1030);
  g.fillStyle = '#292522'; g.font = '600 44px Poppins, sans-serif'; g.fillText(table, W / 2, 1105);
  return cv.toDataURL('image/png');
}

function save(href: string, name: string) {
  const a = document.createElement('a');
  a.href = href;
  a.download = name;
  a.click();
}

export default function QrPage() {
  const brand = useCafeBranding();
  const [tables, setTables] = useState<CafeTable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [base, setBase] = useState('');
  const [qrs, setQrs] = useState<Record<number, string>>({});
  const [printIds, setPrintIds] = useState<number[]>([]);

  const load = useCallback(() => api<{ tables: CafeTable[] }>('/api/admin/tables').then((d) => (setTables(d.tables), setError(null))).catch((e) => setError(e.message)), []);
  useEffect(() => {
    load();
    setBase(localStorage.getItem('cafe_base_url') || window.location.origin);
  }, [load]);

  const link = useCallback((t: CafeTable) => `${base.replace(/\/+$/, '')}/menu?table=${t.qr_code_token}`, [base]);

  useEffect(() => {
    if (!tables || !base) return;
    let stop = false;
    Promise.all(tables.map(async (t) => [t.id, await qrUrl(link(t), 600)] as const)).then((pairs) => !stop && setQrs(Object.fromEntries(pairs)));
    return () => { stop = true; };
  }, [tables, base, link]);

  const changeBase = (v: string) => {
    setBase(v);
    try { localStorage.setItem('cafe_base_url', v); } catch { /* ignore */ }
  };

  const print = (ids: number[]) => {
    if (!ids.length) return toast.error('There are no active tables to print.');
    setPrintIds(ids);
    setTimeout(() => window.print(), 300);
  };

  const regenerate = async (t: CafeTable) => {
    if (!confirm(`Make a new QR code for ${t.table_number}? The old printed code will stop working.`)) return;
    try {
      await api(`/api/admin/tables/${t.id}`, { method: 'PUT', body: { table_number: t.table_number, table_name: t.table_name, status: t.status, regenerate: true } });
      toast.success('New QR code created. Print it and replace the old one.');
      load();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not regenerate.');
    }
  };

  const active = (tables ?? []).filter((t) => t.status === 'active');

  return (
    <>
      <div className="ad-head">
        <div><h1>QR codes</h1><p>Each table has its own code. Customers scan it to open the menu for that table.</p></div>
        <button type="button" className="cf-btn" onClick={() => print(active.map((t) => t.id))}><Printer size={18} aria-hidden />Print all active</button>
      </div>

      <section className="ad-panel" style={{ marginBottom: 18 }}>
        <label className="cf-label" htmlFor="base">Website address in the QR codes</label>
        <input id="base" className="cf-input" value={base} onChange={(e) => changeBase(e.target.value)} style={{ maxWidth: 480 }} inputMode="url" />
        <p className="cf-muted" style={{ marginTop: 6 }}>Open this page from your cafe&apos;s real web address (or change it here) before you print.</p>
      </section>

      {error && <p className="cf-error">{error}</p>}
      {!tables && !error && <div className="cf-skel" style={{ height: 260 }} aria-busy="true" />}
      {tables && tables.length === 0 && <Empty icon={<QrCode />} title="No tables yet" hint="Add tables first, then come back for their QR codes." />}
      {tables && tables.length > 0 && (
        <div className="ad-qr-grid">
          {tables.map((t) => (
            <article key={t.id} className="ad-qr">
              <div className="ad-qr-head">
                <div><h3>{t.table_number}</h3>{t.table_name && <span className="cf-muted">{t.table_name}</span>}</div>
                <span className={`cf-badge ${t.status === 'active' ? 'cf-badge-ok' : 'cf-badge-muted'}`}>{t.status === 'active' ? 'Active' : 'Inactive'}</span>
              </div>
              {qrs[t.id] ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={qrs[t.id]} alt={`QR code for ${t.table_number}`} />
              ) : <div className="cf-skel" style={{ height: 240 }} />}
              <code>{link(t)}</code>
              <div className="ad-qr-btns">
                <button type="button" className="cf-btn cf-btn-sm" onClick={async () => save(await cardPng(link(t), t.table_number, brand.name), `${t.table_number.replace(/\W+/g, '-')}-card.png`)}><Download size={16} aria-hidden />Card PNG</button>
                <button type="button" className="cf-btn cf-btn-soft cf-btn-sm" disabled={!qrs[t.id]} onClick={() => save(qrs[t.id], `${t.table_number.replace(/\W+/g, '-')}-qr.png`)}><ImageIcon size={16} aria-hidden />QR only</button>
                <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => print([t.id])}><Printer size={16} aria-hidden />Print</button>
                <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => regenerate(t)}><RefreshCw size={16} aria-hidden />Regenerate</button>
              </div>
            </article>
          ))}
        </div>
      )}

      <div className="print-area" aria-hidden>
        {printIds.map((id) => {
          const t = tables?.find((x) => x.id === id);
          if (!t || !qrs[id]) return null;
          return (
            <div key={id} className="cf-print-card">
              <div className="pc-name">{brand.name}</div>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qrs[id]} alt="" />
              <div className="pc-scan">SCAN TO VIEW</div>
              <div className="pc-menu">Our Menu</div>
              <div className="pc-table">{t.table_number}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}
