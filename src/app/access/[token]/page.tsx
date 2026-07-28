'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import { useParams, useRouter } from 'next/navigation';
import { Loader2, Link2, ShieldAlert, UserRound } from 'lucide-react';
import OfflinePrepGate from '@/components/OfflinePrepGate';
import {
  getStoredEncoderName,
  setStoredEncoderName,
  clearOfflinePackReady
} from '@/lib/offlinePrep';

type Stage = 'encoder' | 'opening' | 'offline' | 'done' | 'error';

export default function AccessLinkPage() {
  const params = useParams();
  const router = useRouter();
  const token = String(params?.token || '');

  const [stage, setStage] = useState<Stage>('encoder');
  const [encoderName, setEncoderName] = useState('');
  const [error, setError] = useState('');
  const [label, setLabel] = useState('');
  const [redirectTo, setRedirectTo] = useState('/dashboard');
  const [opening, setOpening] = useState(false);

  useEffect(() => {
    setEncoderName(getStoredEncoderName());
  }, []);

  const redeemLink = async () => {
    const name = encoderName.trim();
    if (!name) {
      setError('Enter your encoder name to continue.');
      return;
    }
    if (!token) {
      setError('Missing access token.');
      setStage('error');
      return;
    }

    setError('');
    setOpening(true);
    setStage('opening');

    try {
      setStoredEncoderName(name);
      // Force a fresh offline pack for this session/device when opening a shared link
      clearOfflinePackReady();

      const res = await fetch(`/api/access/${encodeURIComponent(token)}`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'This public link is not available.');
      }

      setLabel(data.label || 'Public access');
      setRedirectTo(data.redirectTo || '/dashboard');
      setStage('offline');
    } catch (err: any) {
      setError(err?.message || 'Could not open this link.');
      setStage('error');
    } finally {
      setOpening(false);
    }
  };

  const finish = () => {
    setStage('done');
    router.replace(redirectTo);
    router.refresh();
  };

  return (
    <div className="login-page">
      <div className="login-card glass-panel">
        <div className="login-brand">
          <Image src="/profiloo.png" alt="profiloox" width={140} height={80} priority />
        </div>

        {stage === 'error' ? (
          <>
            <h1>
              <ShieldAlert size={18} />
              Link unavailable
            </h1>
            <p>{error}</p>
          </>
        ) : null}

        {stage === 'encoder' ? (
          <>
            <h1>
              <UserRound size={18} />
              Encoder name
            </h1>
            <p>Enter your name before opening this shared link. It will be saved on survey records from this device.</p>
            <form
              className="login-form"
              onSubmit={(e) => {
                e.preventDefault();
                void redeemLink();
              }}
            >
              <label className="form-group">
                <span>Your encoder name</span>
                <input
                  className="form-input"
                  value={encoderName}
                  onChange={(e) => setEncoderName(e.target.value)}
                  placeholder="e.g. Juan Dela Cruz"
                  autoFocus
                  required
                  minLength={2}
                  maxLength={120}
                />
              </label>
              {error ? <div className="login-error">{error}</div> : null}
              <button type="submit" className="btn btn-primary" disabled={opening || encoderName.trim().length < 2}>
                {opening ? <Loader2 size={14} className="animate-spin" /> : <Link2 size={14} />}
                <span>{opening ? 'Opening…' : 'Continue'}</span>
              </button>
            </form>
          </>
        ) : null}

        {stage === 'opening' ? (
          <>
            <h1>
              <Link2 size={18} />
              Opening public access
            </h1>
            <p>
              {label
                ? `Starting “${label}”…`
                : 'Validating your link and preparing dashboard, survey, and records.'}
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1rem' }}>
              <Loader2 size={22} className="animate-spin" style={{ color: 'var(--accent-blue)' }} />
            </div>
          </>
        ) : null}

        {stage === 'offline' || stage === 'done' ? (
          <>
            <h1>
              <Link2 size={18} />
              Preparing offline mode
            </h1>
            <p>
              {label ? `“${label}”` : 'Shared access'} — downloading files so you can encode without internet.
            </p>
          </>
        ) : null}
      </div>

      <OfflinePrepGate
        open={stage === 'offline'}
        onReady={finish}
        title="Download offline assets"
        description="Shared-link devices must finish this download before opening the app."
      />
    </div>
  );
}
