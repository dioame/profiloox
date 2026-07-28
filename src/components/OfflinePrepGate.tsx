'use client';

import React, { useEffect, useRef, useState } from 'react';
import { DownloadCloud, Loader2, CheckCircle2, AlertTriangle } from 'lucide-react';
import {
  canUseCacheApi,
  downloadOfflinePack,
  isOfflinePackReady,
  OfflinePrepProgress
} from '@/lib/offlinePrep';

type OfflinePrepGateProps = {
  /** When true, show and run the download (caller decides when). */
  open: boolean;
  /** Called only after the pack is fully ready. */
  onReady: () => void;
  title?: string;
  description?: string;
};

/**
 * Blocking modal: download app shell assets only (pages, chunks, template).
 * Household master data is downloaded separately on /uplift.
 */
export default function OfflinePrepGate({
  open,
  onReady,
  title = 'Prepare offline mode',
  description = 'Download app files to this device so survey encoding still works without internet.'
}: OfflinePrepGateProps) {
  const [progress, setProgress] = useState<OfflinePrepProgress>({
    total: 0,
    done: 0,
    current: '',
    percent: 0
  });
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [secure, setSecure] = useState(true);
  const started = useRef(false);

  const runDownload = async () => {
    setError('');
    setRunning(true);
    try {
      await downloadOfflinePack((p) => setProgress(p));
      onReady();
    } catch (err: any) {
      setError(err?.message || 'Download failed. Stay online and try again.');
      started.current = false;
    } finally {
      setRunning(false);
    }
  };

  useEffect(() => {
    if (!open) {
      started.current = false;
      return;
    }

    setSecure(canUseCacheApi());

    if (isOfflinePackReady()) {
      onReady();
      return;
    }

    if (started.current) return;
    started.current = true;
    void runDownload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  return (
    <div className="modal-backdrop offline-prep-backdrop" role="dialog" aria-modal="true">
      <div className="glass-panel offline-prep-card">
        <div className="offline-prep-icon">
          {error ? (
            <AlertTriangle size={28} style={{ color: 'var(--accent-rose)' }} />
          ) : progress.percent >= 100 && !running ? (
            <CheckCircle2 size={28} style={{ color: 'var(--accent-emerald)' }} />
          ) : (
            <DownloadCloud size={28} style={{ color: 'var(--accent-blue)' }} />
          )}
        </div>

        <h2>{title}</h2>
        <p>{description}</p>

        {!secure ? (
          <p className="offline-prep-http-note">
            This site is on <strong>HTTP</strong> (not HTTPS). Browsers block the PWA Cache API here, so
            files are warmed into the device instead. Survey answers still save on this device; for full
            installable offline PWA, serve the app over HTTPS.
          </p>
        ) : null}

        <div className="offline-prep-bar-track" aria-hidden={!running && !progress.total}>
          <div
            className="offline-prep-bar-fill"
            style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
          />
        </div>

        <div className="offline-prep-meta">
          {running || progress.total > 0 ? (
            <>
              <strong>{progress.percent}%</strong>
              <span>
                {progress.done}/{progress.total || '…'} files
                {progress.current ? ` · ${progress.current}` : ''}
              </span>
            </>
          ) : (
            <span>Checking offline pack…</span>
          )}
        </div>

        {error ? (
          <div className="offline-prep-error">
            <p>{error}</p>
            <button type="button" className="btn btn-primary" onClick={() => void runDownload()} disabled={running}>
              {running ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
              <span>{running ? 'Downloading…' : 'Retry download'}</span>
            </button>
          </div>
        ) : (
          <p className="offline-prep-wait">
            <Loader2 size={14} className="animate-spin" />
            Please wait — you cannot continue until this finishes.
          </p>
        )}
      </div>
    </div>
  );
}
