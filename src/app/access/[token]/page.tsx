'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, Link2, ShieldAlert } from 'lucide-react';

export default function AccessLinkPage() {
  const params = useParams();
  const router = useRouter();
  const token = String(params?.token || '');
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');

  useEffect(() => {
    if (!token) {
      setError('Missing access token.');
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const res = await fetch(`/api/access/${encodeURIComponent(token)}`, { method: 'POST' });
        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || 'This public link is not available.');
        }
        if (cancelled) return;
        setLabel(data.label || 'Public access');
        router.replace(data.redirectTo || '/dashboard');
        router.refresh();
      } catch (err: any) {
        if (!cancelled) setError(err?.message || 'Could not open this link.');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token, router]);

  return (
    <div className="login-page">
      <div className="login-card glass-panel">
        <div className="login-brand">
          <Image src="/profiloo.png" alt="profiloox" width={140} height={80} priority />
        </div>
        {error ? (
          <>
            <h1>
              <ShieldAlert size={18} />
              Link unavailable
            </h1>
            <p>{error}</p>
          </>
        ) : (
          <>
            <h1>
              <Link2 size={18} />
              Opening public access
            </h1>
            <p>
              {label ? `Starting “${label}”…` : 'Validating your link and preparing dashboard, survey, and records.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
              <Loader2 size={22} className="animate-spin" style={{ color: 'var(--accent-blue)' }} />
            </div>
          </>
        )}
      </div>
    </div>
  );
}
