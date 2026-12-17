'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { CafeMark, useCafeBranding } from '@/components/cafe/branding';
import { api } from '@/lib/cafe-client';

export default function LoginPage() {
  const router = useRouter();
  const brand = useCafeBranding();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await api('/api/admin/login', { method: 'POST', body: { email, password } });
      router.replace('/admin');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not log in.');
      setBusy(false);
    }
  };

  return (
    <div className="ad-login">
      <div className="ad-login-art">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="https://images.unsplash.com/photo-1611134434995-456b75d76d68?auto=format&fit=crop&w=1200&q=70" alt="" />
        <div>
          <h2>{brand.name}</h2>
          <p>Manage your menu, tables, QR codes and orders.</p>
        </div>
      </div>
      <div className="ad-login-form">
        <form onSubmit={submit} noValidate>
          <span className="cf-logo" style={{ marginBottom: 18 }}><CafeMark size={22} /></span>
          <h1 style={{ fontSize: '1.7rem', marginBottom: 6 }}>Admin login</h1>
          <p className="cf-muted" style={{ marginBottom: 22 }}>Sign in to manage the cafe.</p>
          <div className="cf-field">
            <label className="cf-label" htmlFor="email">Gmail address</label>
            <input id="email" className="cf-input" type="email" autoComplete="username" placeholder="admin@gmail.com" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="cf-field">
            <label className="cf-label" htmlFor="password">Password</label>
            <input id="password" className="cf-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
          </div>
          {error && <p className="cf-error" role="alert">{error}</p>}
          <button type="submit" className="cf-btn cf-btn-block" disabled={busy || !email || !password}>{busy ? 'Logging in...' : 'Log in'}</button>
        </form>
      </div>
    </div>
  );
}
