'use client';

import React, { Suspense, useEffect, useState } from 'react';
import Image from 'next/image';
import { useSearchParams } from 'next/navigation';
import { Lock, LogIn, Loader2 } from 'lucide-react';

function LoginForm() {
  const searchParams = useSearchParams();
  const nextPath = searchParams.get('next') || '/dashboard';

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const res = await fetch('/api/auth/me', { cache: 'no-store' });
        const data = await res.json();
        if (cancelled) return;
        if (data.role === 'admin' || data.role === 'public') {
          const target = nextPath.startsWith('/') ? nextPath : '/dashboard';
          window.location.replace(target);
          return;
        }
      } catch {
        /* stay on login */
      } finally {
        if (!cancelled) setChecking(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [nextPath]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Sign-in failed.');
      }
      // Force offline pack download on this device after admin login
      sessionStorage.setItem('profiloox-force-offline-prep', '1');
      const target = nextPath.startsWith('/') ? nextPath : '/dashboard';
      window.location.assign(target);
    } catch (err: any) {
      setError(err?.message || 'Sign-in failed.');
      setLoading(false);
    }
  };

  if (checking) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', padding: '1rem' }}>
        <Loader2 size={22} className="animate-spin" style={{ color: 'var(--accent-blue)' }} />
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="login-form">
      <label className="form-group">
        <span>Username</span>
        <input
          className="form-input"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          required
        />
      </label>
      <label className="form-group">
        <span>Password</span>
        <input
          className="form-input"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
        />
      </label>

      {error ? <div className="login-error">{error}</div> : null}

      <button type="submit" className="btn btn-primary" disabled={loading}>
        {loading ? <Loader2 size={14} className="animate-spin" /> : <LogIn size={14} />}
        <span>{loading ? 'Signing in...' : 'Sign in'}</span>
      </button>
    </form>
  );
}

export default function LoginPage() {
  return (
    <div className="login-page">
      <div className="login-card glass-panel">
        <div className="login-brand">
          <Image src="/profiloo.png" alt="profiloox" width={160} height={90} priority />
          <p className="login-org">RICTMS Profilox — DSWD Caraga</p>
        </div>
        <h1>
          <Lock size={18} />
          Admin sign-in
        </h1>
        <p>
          Sign in to access the RICTMS Profilox dashboard, survey, and records for DSWD Caraga.
        </p>
        <Suspense fallback={<p style={{ color: 'var(--text-muted)' }}>Loading…</p>}>
          <LoginForm />
        </Suspense>
      </div>
    </div>
  );
}
