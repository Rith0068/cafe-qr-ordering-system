'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Coffee, ImagePlus, Pencil, Plus, Trash2, UtensilsCrossed } from 'lucide-react';
import { toast } from 'sonner';
import { Empty, Modal } from '@/components/cafe/ui';
import { api, menuImg, money, type Category, type CategoryType, type MenuItem } from '@/lib/cafe-client';
import { uploadRefusal } from '@/lib/upload-rules';

interface Form { id?: number; name: string; description: string; price: string; category_id: string; category_type: CategoryType; image: string | null; is_available: boolean }
const blank = (cat?: number): Form => ({ name: '', description: '', price: '', category_id: cat ? String(cat) : '', category_type: 'drinks', image: null, is_available: true });
const categoryTypes: { value: CategoryType; label: string }[] = [
  { value: 'drinks', label: 'Drinks' },
  { value: 'food', label: 'Food' },
  { value: 'desserts', label: 'Desserts' },
  { value: 'snacks', label: 'Snacks' },
  { value: 'other', label: 'Other' },
];

async function uploadImage(file: File): Promise<string> {
  const refusal = uploadRefusal(file.type, file.size);
  if (refusal) throw new Error(refusal);
  const t = await api<{ uploadUrl: string; key: string; objectId: string }>('/api/admin/upload/token', { method: 'POST', body: { contentType: file.type, size: file.size } });
  const put = await fetch(t.uploadUrl, { method: 'PUT', headers: { 'Content-Type': file.type }, body: file }).catch(() => null);
  if (!put?.ok) throw new Error('The upload failed. Try again.');
  await api('/api/admin/upload/complete', { method: 'POST', body: { objectId: t.objectId } });
  return t.key;
}

export default function MenuAdminPage() {
  const [items, setItems] = useState<MenuItem[] | null>(null);
  const [cats, setCats] = useState<Category[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 10;
  const [form, setForm] = useState<Form | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const load = useCallback(async () => {
    try {
      const [m, c] = await Promise.all([api<{ items: MenuItem[] }>('/api/admin/menu'), api<{ categories: Category[] }>('/api/admin/categories')]);
      setItems(m.items);
      setCats(c.categories);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not load the menu.');
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (items ?? []).filter((i) => (!cat || String(i.category_id) === cat) && (!term || i.name.toLowerCase().includes(term)));
  }, [items, q, cat]);
  const totalPages = Math.max(1, Math.ceil(shown.length / pageSize));
  const paginatedItems = shown.slice((page - 1) * pageSize, page * pageSize);

  useEffect(() => { setPage(1); }, [q, cat]);
  useEffect(() => { if (page > totalPages) setPage(totalPages); }, [page, totalPages]);

  const openEdit = (i: MenuItem) => {
    setFormError(null);
    const selectedCategory = cats.find((c) => c.id === i.category_id);
    setForm({ id: i.id, name: i.name, description: i.description ?? '', price: String(i.price), category_id: String(i.category_id), category_type: selectedCategory?.type ?? 'other', image: i.image, is_available: !!i.is_available });
  };

  const pick = async (file?: File) => {
    if (!file || !form) return;
    setUploading(true);
    setFormError(null);
    try {
      const key = await uploadImage(file);
      setForm((f) => (f ? { ...f, image: key } : f));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : 'Could not upload the image.');
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = '';
    }
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setBusy(true);
    setFormError(null);
    try {
      const body = { name: form.name, description: form.description, price: Number(form.price), category_id: Number(form.category_id), image: form.image, is_available: form.is_available };
      if (form.id) await api(`/api/admin/menu/${form.id}`, { method: 'PUT', body });
      else await api('/api/admin/menu', { method: 'POST', body });
      toast.success(form.id ? 'Item updated' : 'Item added');
      setForm(null);
      load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Could not save.');
    } finally {
      setBusy(false);
    }
  };

  const flip = async (i: MenuItem) => {
    const next = !i.is_available;
    setItems((cur) => cur && cur.map((x) => (x.id === i.id ? { ...x, is_available: next ? 1 : 0 } : x)));
    try {
      await api(`/api/admin/menu/${i.id}`, { method: 'PATCH', body: { is_available: next } });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update.');
      load();
    }
  };

  const remove = async (i: MenuItem) => {
    if (!confirm(`Delete "${i.name}"? Past orders keep their own copy.`)) return;
    try {
      await api(`/api/admin/menu/${i.id}`, { method: 'DELETE' });
      toast.success('Item deleted');
      load();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not delete.');
    }
  };

  return (
    <>
      <div className="ad-head">
        <div><h1>Menu items</h1><p>Prices, photos and availability. Changes show to customers straight away.</p></div>
        <button type="button" className="cf-btn" disabled={cats.length === 0} onClick={() => { setFormError(null); const first = cats[0]; setForm({ ...blank(first?.id), category_type: first?.type ?? 'other' }); }}><Plus size={18} aria-hidden />Add item</button>
      </div>
      <section className="ad-panel">
        <div className="ad-toolbar">
          <input className="cf-input" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search items" />
          <select className="cf-input" value={cat} onChange={(e) => setCat(e.target.value)} aria-label="Filter by category">
            <option value="">All categories</option>
            {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>
        {error && <p className="cf-error">{error}</p>}
        {!items && !error && <div className="cf-skel" style={{ height: 240 }} aria-busy="true" />}
        {items && items.length === 0 && <Empty icon={<UtensilsCrossed />} title="No menu items yet" hint={cats.length ? 'Add your first item.' : 'Create a category first.'} />}
        {items && items.length > 0 && shown.length === 0 && <Empty icon={<UtensilsCrossed />} title="No items match" />}
        {shown.length > 0 && (
          <div className="ad-table-wrap">
            <table className="ad-table">
              <thead><tr><th>Item</th><th>Category</th><th className="num">Price</th><th>Available</th><th /></tr></thead>
              <tbody>
                {paginatedItems.map((i) => (
                  <tr key={i.id}>
                    <td>
                      <div className="ad-item-name">
                        {i.image ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={menuImg(i.image)} alt="" className="ad-thumb" loading="lazy" />
                        ) : <span className="ad-thumb ad-img-ph"><Coffee size={20} /></span>}
                        <div><strong>{i.name}</strong>{i.is_sample ? <span className="ad-tag">Sample</span> : null}<small>{i.description}</small></div>
                      </div>
                    </td>
                    <td><strong>{i.category_name}</strong><small className="ad-tag" style={{ display: 'table', marginTop: 4 }}>{categoryTypes.find((t) => t.value === cats.find((c) => c.id === i.category_id)?.type)?.label ?? 'Other'}</small></td>
                    <td className="num">{money(i.price)}</td>
                    <td><button type="button" className="cf-switch" role="switch" aria-checked={!!i.is_available} aria-label={`${i.name} available`} onClick={() => flip(i)} /></td>
                    <td>
                      <div className="ad-row-actions">
                        <button type="button" className="cf-icon-btn" aria-label={`Edit ${i.name}`} onClick={() => openEdit(i)}><Pencil size={18} /></button>
                        <button type="button" className="cf-icon-btn" aria-label={`Delete ${i.name}`} onClick={() => remove(i)}><Trash2 size={18} /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {shown.length > 0 && totalPages > 1 && (
          <div className="ad-toolbar" style={{ justifyContent: 'space-between', alignItems: 'center', marginTop: 16 }}>
            <small className="cf-muted">Showing {(page - 1) * pageSize + 1}–{Math.min(page * pageSize, shown.length)} of {shown.length} items</small>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>Previous</button>
              <span className="cf-muted" aria-live="polite">Page {page} of {totalPages}</span>
              <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next</button>
            </div>
          </div>
        )}
        {items?.some((i) => i.is_sample) && <p className="cf-muted" style={{ marginTop: 14 }}>Items tagged Sample came with the system. Edit or delete them freely.</p>}
      </section>

      {form && (
        <Modal title={form.id ? 'Edit item' : 'Add item'} onClose={() => setForm(null)}>
          <form onSubmit={save}>
            <div className="cf-field">
              <span className="cf-label">Photo</span>
              <div className="ad-img-pick">
                {form.image ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={menuImg(form.image)} alt="Item preview" />
                ) : <span className="ad-img-ph"><ImagePlus size={26} /></span>}
                <div style={{ display: 'grid', gap: 8 }}>
                  <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={(e) => pick(e.target.files?.[0])} />
                  <button type="button" className="cf-btn cf-btn-soft cf-btn-sm" disabled={uploading} onClick={() => fileRef.current?.click()}>{uploading ? 'Uploading...' : form.image ? 'Change photo' : 'Upload photo'}</button>
                  {form.image && <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => setForm({ ...form, image: null })}>Remove</button>}
                </div>
              </div>
            </div>
            <div className="cf-field"><label className="cf-label" htmlFor="mn">Name</label><input id="mn" className="cf-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} maxLength={80} required /></div>
            <div className="ad-grid2">
              <div className="cf-field"><label className="cf-label" htmlFor="mp">Price ($)</label><input id="mp" className="cf-input" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="3.50" required /></div>
              <div className="cf-field"><label className="cf-label" htmlFor="mct">Category type</label><select id="mct" className="cf-input" value={form.category_type} onChange={(e) => { const nextType = e.target.value as CategoryType; const matching = cats.filter((c) => c.type === nextType); setForm({ ...form, category_type: nextType, category_id: matching.some((c) => String(c.id) === form.category_id) ? form.category_id : String(matching[0]?.id ?? '') }); }} required>{categoryTypes.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></div>
            </div>
            <div className="cf-field"><label className="cf-label" htmlFor="mc">Category</label><select id="mc" className="cf-input" value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} required>{cats.filter((c) => c.type === form.category_type).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>{cats.filter((c) => c.type === form.category_type).length === 0 && <small className="cf-muted">No categories in this type yet. Create one in Categories first.</small>}</div>
            <div className="cf-field"><label className="cf-label" htmlFor="md">Description</label><textarea id="md" className="cf-input" rows={3} maxLength={300} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
            <label className="ad-check"><input type="checkbox" checked={form.is_available} onChange={(e) => setForm({ ...form, is_available: e.target.checked })} />Available to order</label>
            {formError && <p className="cf-error" role="alert">{formError}</p>}
            <div className="cf-modal-foot">
              <button type="button" className="cf-btn cf-btn-outline" onClick={() => setForm(null)}>Cancel</button>
              <button type="submit" className="cf-btn" disabled={busy || uploading || !form.name.trim() || !form.price || !form.category_id}>{busy ? 'Saving...' : 'Save'}</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
