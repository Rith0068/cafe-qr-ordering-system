'use client';

import { useCallback, useEffect, useState } from 'react';
import { Pencil, Plus, Tags, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, Modal } from '@/components/cafe/ui';
import { api, type Category } from '@/lib/cafe-client';

export default function CategoriesPage() {
  const [list, setList] = useState<Category[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [edit, setEdit] = useState<Partial<Category> | null>(null);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(() => api<{ categories: Category[] }>('/api/admin/categories').then((d) => (setList(d.categories), setError(null))).catch((e) => setError(e.message)), []);
  useEffect(() => { load(); }, [load]);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!edit) return;
    setBusy(true);
    setFormError(null);
    try {
      const body = { name: edit.name, description: edit.description, type: edit.type ?? 'other' };
      if (edit.id) await api(`/api/admin/categories/${edit.id}`, { method: 'PUT', body });
      else await api('/api/admin/categories', { method: 'POST', body });
      toast.success(edit.id ? 'Category updated' : 'Category added');
      setEdit(null);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const remove = async (c: Category) => {
    if (!confirm(`Delete the category "${c.name}"?`)) return;
    try {
      await api(`/api/admin/categories/${c.id}`, { method: 'DELETE' });
      toast.success('Category deleted');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete.');
    }
  };

  return (
    <>
      <div className="ad-head">
        <div><h1>Categories</h1><p>Group your menu so customers find things fast.</p></div>
        <button type="button" className="cf-btn" onClick={() => { setFormError(null); setEdit({ name: '', description: '', type: 'drinks' }); }}><Plus size={18} aria-hidden />Add category</button>
      </div>
      <section className="ad-panel">
        {error && <p className="cf-error">{error}</p>}
        {!list && !error && <div className="cf-skel" style={{ height: 160 }} aria-busy="true" />}
        {list && list.length === 0 && <Empty icon={<Tags />} title="No categories yet" hint="Add one, then put menu items in it." />}
        {list && list.length > 0 && (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Name</th><th>Type</th><th>Description</th><th className="num">Items</th><th /></tr></thead>
              <tbody>
                {list.map((c) => (
                  <tr key={c.id}>
                    <td><strong>{c.name}</strong></td>
                    <td><span className="ad-tag">{({ drinks: 'Drinks', food: 'Food', desserts: 'Desserts', snacks: 'Snacks', other: 'Other' } as Record<string, string>)[c.type] || 'Other'}</span></td>
                    <td className="cf-muted">{c.description || '-'}</td>
                    <td className="num">{c.item_count}</td>
                    <td>
                      <div className="ad-row-actions">
                        <button type="button" className="cf-icon-btn" aria-label={`Edit ${c.name}`} onClick={() => { setFormError(null); setEdit(c); }}><Pencil size={18} /></button>
                        <button type="button" className="cf-icon-btn" aria-label={`Delete ${c.name}`} onClick={() => remove(c)}><Trash2 size={18} /></button>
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
        <Modal title={edit.id ? 'Edit category' : 'Add category'} onClose={() => setEdit(null)}>
          <form onSubmit={save}>
            <div className="cf-field"><label className="cf-label" htmlFor="cn">Name</label><input id="cn" className="cf-input" value={edit.name ?? ''} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={60} required autoFocus /></div>
            <div className="cf-field"><label className="cf-label" htmlFor="ct">Category type</label><select id="ct" className="cf-input" value={edit.type ?? 'other'} onChange={(e) => setEdit({ ...edit, type: e.target.value as Category['type'] })}><option value="drinks">Drinks</option><option value="food">Food</option><option value="desserts">Desserts</option><option value="snacks">Snacks</option><option value="other">Other</option></select></div>
            <div className="cf-field"><label className="cf-label" htmlFor="cd">Description <span className="cf-muted">(optional)</span></label><input id="cd" className="cf-input" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} maxLength={200} /></div>
            {formError && <p className="cf-error" role="alert">{formError}</p>}
            <div className="cf-modal-foot">
              <button type="button" className="cf-btn cf-btn-outline" onClick={() => setEdit(null)}>Cancel</button>
              <button type="submit" className="cf-btn" disabled={busy || !edit.name?.trim()}>{busy ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
