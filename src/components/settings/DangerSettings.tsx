'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CloudOff,
  HardDrive,
  Loader2,
  LockOpen,
  Trash2,
  Bomb
} from 'lucide-react';
import {
  clearAllLocalRecords,
  getAllLocalRecords,
  getLocalStats
} from '@/db/indexedDB';
import {
  loadConnectionSettings,
  saveConnectionSettingsLocal,
  sanitizeConnectionSettings
} from '@/lib/connection';

type ToastFn = (type: 'success' | 'error' | 'info', message: string) => void;

interface DangerSettingsPanelProps {
  addToast: ToastFn;
}

export default function DangerSettingsPanel({ addToast }: DangerSettingsPanelProps) {
  const [localTotal, setLocalTotal] = useState(0);
  const [localPending, setLocalPending] = useState(0);
  const [cloudTotal, setCloudTotal] = useState<number | null>(null);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [clearingLocal, setClearingLocal] = useState(false);
  const [clearingCloud, setClearingCloud] = useState(false);
  const [clearingAll, setClearingAll] = useState(false);
  const [localConfirm, setLocalConfirm] = useState('');
  const [cloudConfirm, setCloudConfirm] = useState('');
  const [allConfirm, setAllConfirm] = useState('');
  const [providerName, setProviderName] = useState('MySQL');

  const refreshCounts = async () => {
    try {
      const stats = await getLocalStats();
      setLocalTotal(stats.total);
      setLocalPending(stats.pending);
    } catch {
      setLocalTotal(0);
      setLocalPending(0);
    }

    setCloudLoading(true);
    try {
      const res = await fetch('/api/records');
      const data = await res.json();
      if (data.success && Array.isArray(data.data)) {
        setCloudTotal(data.data.length);
      } else {
        setCloudTotal(null);
      }
    } catch {
      setCloudTotal(null);
    } finally {
      setCloudLoading(false);
    }

    try {
      const connection = loadConnectionSettings();
      setProviderName(connection.activeProvider);
      const res = await fetch('/api/connection');
      const data = await res.json();
      if (data.success && data.settings) {
        setProviderName(data.settings.activeProvider || connection.activeProvider);
      }
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    refreshCounts();
  }, []);

  const handleClearLocal = async () => {
    if (localConfirm !== 'DELETE LOCAL') {
      addToast('error', 'Type DELETE LOCAL to confirm removing device records.');
      return;
    }

    setClearingLocal(true);
    try {
      const removed = await clearAllLocalRecords();
      setLocalConfirm('');
      await refreshCounts();

      if (removed === 0) {
        addToast('info', 'This device already had no survey records.');
      } else {
        addToast('success', `Removed ${removed} record(s) from this device.`);
      }

      // If cloud is also empty, try unlocking the provider
      try {
        const records = await getAllLocalRecords();
        const unlockRes = await fetch('/api/connection/unlock', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ localRecordCount: records.length })
        });
        const unlockData = await unlockRes.json();
        if (unlockData.success && unlockData.settings) {
          saveConnectionSettingsLocal(sanitizeConnectionSettings(unlockData.settings));
          addToast('info', 'Provider selection is open again.');
        }
      } catch {
        /* unlock is best-effort */
      }
    } catch (error: any) {
      addToast('error', error?.message || 'Could not clear device records.');
    } finally {
      setClearingLocal(false);
    }
  };

  const handleClearCloud = async () => {
    if (cloudConfirm !== 'DELETE CLOUD') {
      addToast('error', 'Type DELETE CLOUD to confirm wiping cloud server records.');
      return;
    }

    setClearingCloud(true);
    try {
      const records = await getAllLocalRecords().catch(() => []);
      const res = await fetch('/api/danger/clear-cloud', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirm: 'DELETE CLOUD',
          localRecordCount: records.length
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not clear cloud server records.');
      }

      if (data.settings) {
        saveConnectionSettingsLocal(sanitizeConnectionSettings(data.settings));
      }

      setCloudConfirm('');
      await refreshCounts();
      addToast('success', data.message || 'Cloud server records removed.');
    } catch (error: any) {
      addToast('error', error?.message || 'Could not clear cloud server records.');
    } finally {
      setClearingCloud(false);
    }
  };

  const handleClearAll = async () => {
    if (allConfirm !== 'DELETE ALL') {
      addToast('error', 'Type DELETE ALL to confirm wiping local and cloud records.');
      return;
    }

    setClearingAll(true);
    try {
      const removedLocal = await clearAllLocalRecords();

      const res = await fetch('/api/danger/clear-cloud', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          confirm: 'DELETE CLOUD',
          localRecordCount: 0
        })
      });
      const data = await res.json();

      if (!res.ok || !data.success) {
        throw new Error(
          data.error ||
            `Device cleared (${removedLocal}), but cloud server wipe failed.`
        );
      }

      if (data.settings) {
        saveConnectionSettingsLocal(sanitizeConnectionSettings(data.settings));
      }

      setAllConfirm('');
      await refreshCounts();
      addToast(
        'success',
        `Wiped everything — ${removedLocal} local and ${data.deleted ?? 0} cloud server record(s). Provider unlocked.`
      );
    } catch (error: any) {
      addToast('error', error?.message || 'Could not wipe all records.');
      await refreshCounts();
    } finally {
      setClearingAll(false);
    }
  };

  return (
    <div>
      <div className="glass-panel page-header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div>
          <h2 className="page-title" style={{ fontSize: '1.05rem' }}>
            <AlertTriangle size={18} style={{ color: 'var(--accent-rose)' }} />
            Danger zone
          </h2>
          <p className="page-subtitle">
            Permanently remove survey records. These actions cannot be undone — type the
            confirmation phrase before wiping.
          </p>
        </div>
      </div>

      <div className="danger-grid">
        <section className="glass-panel panel danger-card">
          <div className="danger-card-head">
            <HardDrive size={18} />
            <div>
              <h3>Remove local data</h3>
              <p>Deletes every survey record saved on this device (including unsent entries).</p>
            </div>
          </div>

          <div className="danger-stats">
            <span>
              <strong>{localTotal}</strong> on device
            </span>
            <span>
              <strong>{localPending}</strong> waiting to send
            </span>
          </div>

          <label className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Type DELETE LOCAL to confirm
            </span>
            <input
              className="form-input"
              value={localConfirm}
              onChange={(e) => setLocalConfirm(e.target.value)}
              placeholder="DELETE LOCAL"
              autoComplete="off"
              spellCheck={false}
            />
          </label>

          <button
            onClick={handleClearLocal}
            disabled={clearingLocal || localConfirm !== 'DELETE LOCAL'}
            className="btn danger-btn"
          >
            {clearingLocal ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            <span>{clearingLocal ? 'Removing...' : 'Wipe device records'}</span>
          </button>
        </section>

        <section className="glass-panel panel danger-card">
          <div className="danger-card-head">
            <CloudOff size={18} />
            <div>
              <h3>Remove cloud server data</h3>
              <p>
                Deletes every survey record from the connected cloud server
                ({providerName}). Device copies are left alone.
              </p>
            </div>
          </div>

          <div className="danger-stats">
            <span>
              <strong>{cloudLoading ? '…' : cloudTotal === null ? '—' : cloudTotal}</strong>{' '}
              at cloud server
            </span>
            {cloudTotal === null && !cloudLoading ? (
              <span className="danger-muted">Could not reach cloud server</span>
            ) : null}
          </div>

          <label className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
            <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
              Type DELETE CLOUD to confirm
            </span>
            <input
              className="form-input"
              value={cloudConfirm}
              onChange={(e) => setCloudConfirm(e.target.value)}
              placeholder="DELETE CLOUD"
              autoComplete="off"
              spellCheck={false}
            />
          </label>

          <button
            onClick={handleClearCloud}
            disabled={clearingCloud || cloudConfirm !== 'DELETE CLOUD'}
            className="btn danger-btn"
          >
            {clearingCloud ? <Loader2 size={14} className="animate-spin" /> : <Trash2 size={14} />}
            <span>{clearingCloud ? 'Removing...' : 'Wipe cloud server records'}</span>
          </button>
        </section>
      </div>

      <section className="glass-panel panel danger-card danger-card-full">
        <div className="danger-card-head">
          <Bomb size={18} />
          <div>
            <h3>Wipe all — local and cloud</h3>
            <p>
              Removes every survey record on this device and at the cloud server in one step.
              The connection provider unlocks afterward so you can reconfigure before encoding.
            </p>
          </div>
        </div>

        <div className="danger-stats">
          <span>
            <strong>{localTotal}</strong> local
          </span>
          <span>
            <strong>{cloudLoading ? '…' : cloudTotal === null ? '—' : cloudTotal}</strong> cloud
          </span>
        </div>

        <label className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
          <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
            Type DELETE ALL to confirm
          </span>
          <input
            className="form-input"
            value={allConfirm}
            onChange={(e) => setAllConfirm(e.target.value)}
            placeholder="DELETE ALL"
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <button
          onClick={handleClearAll}
          disabled={clearingAll || allConfirm !== 'DELETE ALL'}
          className="btn danger-btn"
        >
          {clearingAll ? <Loader2 size={14} className="animate-spin" /> : <Bomb size={14} />}
          <span>{clearingAll ? 'Wiping everything...' : 'Wipe all local + cloud'}</span>
        </button>
      </section>

      <div className="glass-panel panel danger-note">
        <LockOpen size={15} />
        <p>
          After both local and cloud server records are gone, the Connection provider unlocks so you
          can choose a different backend before encoding again.
        </p>
      </div>
    </div>
  );
}
