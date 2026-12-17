'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { Armchair, Pencil, Plus, QrCode, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, Modal } from '@/components/cafe/ui';
import { api, type CafeTable } from '@/lib/cafe-client';

export default function TablesPage() {
  const [list, setList] = useState<CafeTable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<CafeTable> | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => api<{ tables: CafeTable[] }>('/api/admin/tables').then((d) => (setList(d.tables), setError(null))).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    setFormError(null);
    try {
      const body = { table_number: edit.table_number, table_name: edit.table_name, status: edit.status ?? 'active' };
      if (edit.id) await api(`/api/admin/tables/${edit.id}`, { method: 'PUT', body });
      else await api('/api/admin/tables', { method: 'POST', body });
      toast.success(edit.id ? 'Table updated' : 'Table added. Its QR code is ready.');
      setEdit(null);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (t: CafeTable) => {
    try {
      await api(`/api/admin/tables/${t.id}`, { method: 'PUT', body: { table_number: t.table_number, table_name: t.table_name, status: t.status === 'active' ? 'inactive' : 'active' } });
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update the table.');
    }
  };

  const remove = async (t: CafeTable) => {
    if (!confirm(`Delete ${t.table_number}? Its QR code will stop working.`)) return;
    try {
      await api(`/api/admin/tables/${t.id}`, { method: 'DELETE' });
      toast.success('Table deleted');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete.');
    }
  };

  return (
    <>
      <div className="ad-head">
        <div><h1>Tables</h1><p>One table, one QR code. Inactive tables cannot place orders.</p></div>
        <div className="ad-actions">
          <Link href="/admin/qr" className="cf-btn cf-btn-soft"><QrCode size={18} aria-hidden />QR codes</Link>
          <button type="button" className="cf-btn" onClick={() => { setFormError(null); setEdit({ table_number: '', table_name: '', status: 'active' }); }}><Plus size={18} aria-hidden />Add table</button>
        </div>
      </div>
      <section className="ad-panel">
        {error && <p className="cf-error">{error}</p>}
        {!list && !error && <div className="cf-skel" style={{ height: 160 }} aria-busy="true" />}
        {list && list.length === 0 && <Empty icon={<Armchair />} title="No tables yet" hint="Add your first table to create its QR code." />}
        {list && list.length > 0 && (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Table</th><th>Name</th><th>Active</th><th className="num">Orders</th><th /></tr></thead>
              <tbody>
                {list.map((t) => (
                  <tr key={t.id}>
                    <td><strong>{t.table_number}</strong></td>
                    <td className="cf-muted">{t.table_name || '-'}</td>
                    <td><button type="button" className="cf-switch" role="switch" aria-checked={t.status === 'active'} aria-label={`${t.table_number} active`} onClick={() => toggle(t)} /></td>
                    <td className="num">{t.order_count}</td>
                    <td>
                      <div className="ad-row-actions">
                        <button type="button" className="cf-icon-btn" aria-label={`Edit ${t.table_number}`} onClick={() => { setFormError(null); setEdit(t); }}><Pencil size={18} /></button>
                        <button type="button" className="cf-icon-btn" aria-label={`Delete ${t.table_number}`} onClick={() => remove(t)}><Trash2 size={18} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {edit && (
        <Modal title={edit.id ? 'Edit table' : 'Add table'} onClose={() => setEdit(null)}>
          <form onSubmit={save}>
            <div className="cf-field"><label className="cf-label" htmlFor="tn">Table number</label><input id="tn" className="cf-input" value={edit.table_number ?? ''} onChange={(e) => setEdit({ ...edit, table_number: e.target.value })} placeholder="Table 05" maxLength={30} required autoFocus /></div>
            <div className="cf-field"><label className="cf-label" htmlFor="tm">Name <span className="cf-muted">(optional)</span></label><input id="tm" className="cf-input" value={edit.table_name ?? ''} onChange={(e) => setEdit({ ...edit, table_name: e.target.value })} placeholder="Window seat" maxLength={60} /></div>
            <div className="cf-field"><label className="cf-label" htmlFor="ts">Status</label><select id="ts" className="cf-input" value={edit.status ?? 'active'} onChange={(e) => setEdit({ ...edit, status: e.target.value as 'active' | 'inactive' })}><option value="active">Active</option><option value="inactive">Inactive</option></select></div>
            {formError && <p className="cf-error" role="alert">{formError}</p>}
            <div className="cf-modal-foot">
              <button type="button" className="cf-btn cf-btn-outline" onClick={() => setEdit(null)}>Cancel</button>
              <button type="submit" className="cf-btn" disabled={busy || !edit.table_number?.trim()}>{busy ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
