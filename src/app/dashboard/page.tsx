'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { LayoutDashboard, FileText, Database, RefreshCw, CheckCircle2, Clock, ShieldAlert, ArrowRight, Server } from 'lucide-react';
import StatCard from '@/components/StatCard';
import { getAllLocalRecords, getPendingRecords, updateRecordSyncStatus } from '@/db/indexedDB';
import { SurveyRecord, SyncResult } from '@/types';
import Notification, { ToastMessage } from '@/components/Notification';

function displayName(record: SurveyRecord): string {
  return [record.first_name, record.last_name].filter(Boolean).join(' ') || record.beneficiary_id || '—';
}

export default function Dashboard() {
  const [localRecords, setLocalRecords] = useState<SurveyRecord[]>([]);
  const [pendingRecords, setPendingRecords] = useState<SurveyRecord[]>([]);
  const [onlineCount, setOnlineCount] = useState<number | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  const loadData = async () => {
    try {
      const records = await getAllLocalRecords();
      setLocalRecords(records);
      const pending = await getPendingRecords();
      setPendingRecords(pending);

      if (navigator.onLine) {
        try {
          const res = await fetch('/api/records');
          const resData = await res.json();
          if (resData.success && Array.isArray(resData.data)) {
            setOnlineCount(resData.data.length);
          }
        } catch (e) {
          console.warn('Could not read the central office total:', e);
        }
      }
    } catch (err) {
      console.error('Error loading dashboard data:', err);
    }
  };

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      loadData();

      const handleOnline = () => {
        setIsOnline(true);
        loadData();
      };
      const handleOffline = () => setIsOnline(false);

      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const handleSyncAll = async () => {
    if (!isOnline) {
      addToast('error', 'You need internet before entries can be sent.');
      return;
    }

    if (pendingRecords.length === 0) {
      addToast('info', 'Every entry has already been sent.');
      return;
    }

    try {
      setIsSyncing(true);
      const res = await fetch('/api/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(pendingRecords)
      });
      const result: SyncResult = await res.json();

      if (result.success) {
        for (const record of pendingRecords) {
          if (result.errors && result.errors.some((e) => e.record_id === record.record_id)) {
            const err = result.errors.find((e) => e.record_id === record.record_id);
            await updateRecordSyncStatus(record.record_id, 'error', err?.error);
          } else {
            await updateRecordSyncStatus(record.record_id, 'synced');
          }
        }
        addToast('success', `${result.synced_count} entries were sent to the central office.`);
        await loadData();
      } else {
        addToast('error', `The entries could not be sent: ${result.message}`);
      }
    } catch (e: any) {
      addToast('error', `The entries could not be sent: ${e?.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const todayStr = new Date().toISOString().split('T')[0];
  const todayCount = localRecords.filter((r) => r.created_at?.startsWith(todayStr)).length;

  return (
    <div>
      <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((item) => item.id !== id))} />

      <div
        className="glass-panel page-header"
        style={{ background: 'var(--gradient-hero)' }}
      >
        <div>
          <h1 className="page-title">profiloox Analytics</h1>
          <p className="page-subtitle" style={{ maxWidth: '560px' }}>
            Collect surveys offline. Entries stay on this device and are sent when you are back online.
          </p>
        </div>

        <div className="toolbar">
          <Link href="/survey" className="btn btn-primary">
            <FileText size={14} />
            <span>New Survey</span>
          </Link>

          <button
            onClick={handleSyncAll}
            disabled={isSyncing || pendingRecords.length === 0 || !isOnline}
            className="btn btn-success"
          >
            <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
            <span>{isSyncing ? 'Sending...' : `Send (${pendingRecords.length})`}</span>
          </button>
        </div>
      </div>

      <div className="stats-grid">
        <StatCard
          title="Saved on Device"
          value={localRecords.length}
          icon={<Database size={16} />}
          description="Available offline"
          accentColor="#2563eb"
        />

        <StatCard
          title="Central Office"
          value={onlineCount !== null ? onlineCount : (isOnline ? '...' : 'Offline')}
          icon={<Server size={16} />}
          description="Received total"
          accentColor="#0891b2"
        />

        <StatCard
          title="Waiting to Send"
          value={pendingRecords.length}
          icon={<Clock size={16} />}
          description={pendingRecords.length > 0 ? 'Will send when online' : 'All sent'}
          accentColor={pendingRecords.length > 0 ? '#d97706' : '#10b981'}
        />

        <StatCard
          title="Today"
          value={todayCount}
          icon={<CheckCircle2 size={16} />}
          description={todayStr}
          accentColor="#7c3aed"
        />
      </div>

      {pendingRecords.length > 0 && (
        <div className="glass-panel panel" style={{ borderColor: 'var(--accent-amber)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.4rem' }}>
            <h2 style={{ fontSize: '0.95rem', color: 'var(--accent-amber)', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <ShieldAlert size={16} />
              <span>Waiting to Send ({pendingRecords.length})</span>
            </h2>

            <button onClick={handleSyncAll} disabled={isSyncing || !isOnline} className="btn btn-secondary btn-sm">
              <RefreshCw size={12} /> Send All
            </button>
          </div>

          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Record ID</th>
                  <th>Beneficiary Name</th>
                  <th>PCN / ePhilID</th>
                  <th>Mobile</th>
                  <th>Collection Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {pendingRecords.slice(0, 5).map((r) => (
                  <tr key={r.record_id}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-blue)' }}>{r.record_id}</td>
                    <td style={{ fontWeight: 600 }}>{displayName(r)}</td>
                    <td>{r.pcn_or_ephilid || '—'}</td>
                    <td>{r.mobile_number || '—'}</td>
                    <td>{r.collection_date || '—'}</td>
                    <td>
                      <span className="badge-offline">Waiting</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="glass-panel panel">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem', flexWrap: 'wrap', gap: '0.4rem' }}>
          <h2 style={{ fontSize: '0.95rem' }}>Recent Activity</h2>
          <Link href="/records" style={{ color: 'var(--accent-blue)', fontSize: '0.8rem', display: 'flex', alignItems: 'center', gap: '0.25rem', textDecoration: 'none', fontWeight: 600 }}>
            <span>View All</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {localRecords.length === 0 ? (
          <div style={{ padding: '1.5rem 0.75rem', textAlign: 'center', color: 'var(--text-secondary)' }}>
            <FileText size={28} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
            <p style={{ fontSize: '0.95rem', fontWeight: 600 }}>No surveys yet</p>
            <p className="page-subtitle" style={{ marginBottom: '0.85rem' }}>Start your first survey — internet is optional.</p>
            <Link href="/survey" className="btn btn-primary">
              New Survey
            </Link>
          </div>
        ) : (
          <div className="table-responsive">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Record ID</th>
                  <th>Beneficiary Name</th>
                  <th>PCN / ePhilID</th>
                  <th>Nominated FSP</th>
                  <th>Encoder</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {localRecords.slice(0, 8).map((r) => (
                  <tr key={r.record_id}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-blue)' }}>{r.record_id}</td>
                    <td style={{ fontWeight: 600 }}>{displayName(r)}</td>
                    <td>{r.pcn_or_ephilid || '—'}</td>
                    <td>{r.nominated_fsp || '—'}</td>
                    <td>{r.encoder_name || '—'}</td>
                    <td>
                      {r.sync_status === 'synced' ? (
                        <span className="badge-online">Sent</span>
                      ) : (
                        <span className="badge-offline">Waiting</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
