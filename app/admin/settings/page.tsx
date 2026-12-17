'use client';

import { useEffect, useState } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import { ImagePlus, Save, ShieldCheck, Trash2, Users, Palette, Globe } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/cafe-client';
import type { CafeBrand } from '@/components/cafe/branding';

type AdminAccount = { id: number; username: string; email: string; role: string; created_at: string };
const DEFAULTS: CafeBrand = { name: 'Brew & Bean', logo: '', favicon: '', primary: '#6F4E37', secondary: '#E8DDCC', background: '#F8F5EF', text: '#292522', button: '#6F4E37' };

function imageData(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!['image/png', 'image/jpeg', 'image/webp', 'image/svg+xml'].includes(file.type)) return reject(new Error('Choose PNG, JPG, WebP or SVG.'));
    if (file.size > 500 * 1024) return reject(new Error('Image must be smaller than 500 KB.'));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not read this image.'));
    reader.readAsDataURL(file);
  });
}

export default function SettingsPage() {
  const [brand, setBrand] = useState<CafeBrand>(DEFAULTS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [admins, setAdmins] = useState<AdminAccount[]>([]);
  const [canManageAdmins, setCanManageAdmins] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [adding, setAdding] = useState(false);

  const load = async () => {
    try {
      const d = await api<{ branding: CafeBrand }>('/api/admin/settings');
      setBrand({ ...DEFAULTS, ...d.branding });
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not load website settings.');
    } finally { setLoading(false); }
    try {
      const d = await api<{ admins: AdminAccount[] }>('/api/admin/accounts');
      setAdmins(d.admins);
      setCanManageAdmins(true);
    } catch {
      setCanManageAdmins(false);
    }
  };

  useEffect(() => { load(); }, []);

  const upload = async (event: ChangeEvent<HTMLInputElement>, key: 'logo' | 'favicon') => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const data = await imageData(file);
      setBrand((old) => ({ ...old, [key]: data }));
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not use this image.');
    }
    event.target.value = '';
  };

  const saveBrand = async (event: FormEvent) => {
    event.preventDefault();
    setSaving(true);
    try {
      await api('/api/admin/settings', { method: 'PUT', body: brand });
      toast.success('Website branding saved.');
      window.location.reload();
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not save branding.');
    } finally { setSaving(false); }
  };

  const addAdmin = async (event: FormEvent) => {
    event.preventDefault();
    setAdding(true);
    try {
      await api('/api/admin/accounts', { method: 'POST', body: { name, email, password } });
      toast.success('Administrator account created.');
      setName(''); setEmail(''); setPassword('');
      const d = await api<{ admins: AdminAccount[] }>('/api/admin/accounts');
      setAdmins(d.admins);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not add administrator.');
    } finally { setAdding(false); }
  };

  const removeAdmin = async (admin: AdminAccount) => {
    if (!confirm(`Remove admin access for ${admin.email}? They will no longer be able to log in.`)) return;
    try {
      await api(`/api/admin/accounts?id=${admin.id}`, { method: 'DELETE' });
      setAdmins((old) => old.filter((a) => a.id !== admin.id));
      toast.success('Administrator removed.');
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not remove administrator.');
    }
  };

  if (loading) return <div className="cf-skel" style={{ height: 260 }} aria-busy="true" />;

  return (
    <>
      <div className="ad-head"><div><h1>Settings</h1><p>Customize your cafe website and manage who can sign in.</p></div></div>
      <section className="ad-panel" style={{ marginBottom: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}><Globe size={20} /><div><h2>Website branding</h2><p className="cf-muted">Change the name, logo and colors shown across your cafe website.</p></div></div>
        <form onSubmit={saveBrand}>
          <div className="cf-field">
            <label className="cf-label" htmlFor="brand-name">Website name</label>
            <input id="brand-name" className="cf-input" maxLength={60} value={brand.name} onChange={(e) => setBrand({ ...brand, name: e.target.value })} required />
          </div>
          <div className="cf-field">
            <label className="cf-label">Website logo</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <div className="cf-logo" style={{ width: 76, height: 76, borderRadius: 16, overflow: 'hidden', display: 'grid', placeItems: 'center', background: brand.secondary }}>
                {brand.logo ? <img src={brand.logo} alt="Logo preview" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <ImagePlus />}
              </div>
              <label className="cf-btn cf-btn-soft" style={{ cursor: 'pointer' }}>Upload logo<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => upload(e, 'logo')} /></label>
              {brand.logo && <button type="button" className="cf-btn cf-btn-outline" onClick={() => setBrand({ ...brand, logo: '' })}>Remove</button>}
            </div>
            <p className="cf-muted">PNG, JPG, WebP or SVG. Maximum 500 KB.</p>
          </div>
          <div className="cf-field">
            <label className="cf-label">Browser favicon</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              {brand.favicon && <img src={brand.favicon} alt="Favicon preview" style={{ width: 36, height: 36, objectFit: 'contain' }} />}
              <label className="cf-btn cf-btn-soft" style={{ cursor: 'pointer' }}>Upload favicon<input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden onChange={(e) => upload(e, 'favicon')} /></label>
              {brand.favicon && <button type="button" className="cf-btn cf-btn-outline" onClick={() => setBrand({ ...brand, favicon: '' })}>Remove</button>}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, margin: '22px 0 12px' }}><Palette size={20} /><h3>Website colors</h3></div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))', gap: 14 }}>
            {([
              ['primary', 'Primary color'], ['secondary', 'Secondary color'], ['background', 'Background color'], ['text', 'Text color'], ['button', 'Button color'],
            ] as const).map(([key, label]) => (
              <label key={key} className="cf-field"><span className="cf-label">{label}</span><span style={{ display: 'flex', alignItems: 'center', gap: 9 }}><input type="color" value={brand[key]} onChange={(e) => setBrand({ ...brand, [key]: e.target.value })} style={{ width: 48, height: 40, border: 0, background: 'transparent', cursor: 'pointer' }} /><code>{brand[key]}</code></span></label>
            ))}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: 16, borderRadius: 14, background: brand.background, color: brand.text, margin: '12px 0 18px', border: '1px solid var(--d-line)' }}>
            {brand.logo ? <img src={brand.logo} alt="" style={{ width: 36, height: 36, objectFit: 'contain' }} /> : <span style={{ width: 36, height: 36, borderRadius: 20, background: brand.primary }} />}
            <strong>{brand.name || 'Your cafe name'}</strong>
            <span style={{ marginLeft: 'auto', background: brand.button, color: '#fff', padding: '9px 14px', borderRadius: 99, fontSize: 13 }}>Order now</span>
          </div>
          <button type="submit" className="cf-btn" disabled={saving}><Save size={17} />{saving ? 'Saving...' : 'Save website branding'}</button>
        </form>
      </section>

      <section className="ad-panel">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 18 }}><Users size={20} /><div><h2>Admin accounts</h2><p className="cf-muted">Add another Gmail address so another person can log in to the admin dashboard.</p></div></div>
        {canManageAdmins ? <>
          <form onSubmit={addAdmin} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit,minmax(180px,1fr))', gap: 12, alignItems: 'end', marginBottom: 22 }}>
            <div className="cf-field"><label className="cf-label" htmlFor="admin-name">Full name</label><input id="admin-name" className="cf-input" value={name} onChange={(e) => setName(e.target.value)} required /></div>
            <div className="cf-field"><label className="cf-label" htmlFor="admin-email">Gmail address</label><input id="admin-email" className="cf-input" type="email" placeholder="person@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div className="cf-field"><label className="cf-label" htmlFor="admin-password">Temporary password</label><input id="admin-password" className="cf-input" type="password" minLength={10} value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            <button className="cf-btn" type="submit" disabled={adding || password.length < 10}>{adding ? 'Adding...' : 'Add admin'}</button>
          </form>
          <div className="ad-table-wrap"><table className="ad-table"><thead><tr><th>Name</th><th>Gmail</th><th>Access</th><th></th></tr></thead><tbody>
            {admins.map((a) => <tr key={a.id}><td>{a.username}</td><td>{a.email}</td><td><span className="cf-badge">{a.role === 'super_admin' ? 'Primary admin' : 'Admin'}</span></td><td>{a.role !== 'super_admin' && <button type="button" className="cf-btn cf-btn-outline cf-btn-sm" onClick={() => removeAdmin(a)} aria-label={`Remove ${a.email}`}><Trash2 size={15} />Remove</button>}</td></tr>)}
          </tbody></table></div>
          <p className="cf-muted" style={{ marginTop: 10 }}>The primary admin account is protected. New admin passwords must be at least 10 characters. Share the temporary password securely.</p>
        </> : <div className="cf-empty"><ShieldCheck size={24} /><p>Only the primary administrator can add or remove admin accounts. Ask the primary admin to create an account for you.</p></div>}
      </section>
    </>
  );
}
