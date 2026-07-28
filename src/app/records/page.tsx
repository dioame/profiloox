'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { Database, Search, Download, RefreshCw, Eye, X, Filter } from 'lucide-react';
import { getAllLocalRecords, updateRecordSyncStatus } from '@/db/indexedDB';
import { SurveyRecord, SurveyTemplate } from '@/types';
import Notification, { ToastMessage } from '@/components/Notification';
import { loadTemplate, prettifyKey } from '@/lib/template';

const INTERNAL_KEYS = [
  'sync_status',
  'synced_at',
  'sync_error',
  'created_at',
  'updated_at',
  '__source'
];

type RecordSource = 'device' | 'cloud' | 'both';

function csvCell(value: unknown): string {
  const text = String(value ?? '');
  return `"${text.replace(/"/g, '""')}"`;
}

export default function RecordsPage() {
  const [records, setRecords] = useState<SurveyRecord[]>([]);
  const [template, setTemplate] = useState<SurveyTemplate | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'synced' | 'pending'>('all');
  const [selectedRecord, setSelectedRecord] = useState<SurveyRecord | null>(null);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [cloudError, setCloudError] = useState<string>('');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  };

  /** Show entries saved on this device plus everything already on the cloud server. */
  const fetchRecords = async () => {
    setIsLoading(true);
    setCloudError('');

    const byId = new Map<string, SurveyRecord>();

    try {
      const localData = await getAllLocalRecords();
      for (const record of localData) {
        byId.set(record.record_id, { ...record, __source: 'device' as RecordSource });
      }
    } catch (err) {
      console.error('Could not read saved records:', err);
    }

    if (typeof navigator !== 'undefined' && navigator.onLine) {
      try {
        const res = await fetch('/api/records', { cache: 'no-store' });
        const data = await res.json();

        if (data.success && Array.isArray(data.data)) {
          for (const remote of data.data as SurveyRecord[]) {
            if (!remote?.record_id) continue;
            const local = byId.get(remote.record_id);
            byId.set(remote.record_id, {
              ...remote,
              ...(local || {}),
              sync_status: 'synced',
              __source: (local ? 'both' : 'cloud') as RecordSource
            });
          }
        } else if (data.error) {
          setCloudError(data.error);
        }
      } catch (e: any) {
        setCloudError(e?.message || 'Could not reach the cloud server.');
      }
    }

    const merged = Array.from(byId.values()).sort((a, b) =>
      String(b.created_at || '').localeCompare(String(a.created_at || ''))
    );

    setRecords(merged);
    setIsLoading(false);
  };

  useEffect(() => {
    setTemplate(loadTemplate());
    setIsOnline(navigator.onLine);
    fetchRecords();

    const handleOnline = () => {
      setIsOnline(true);
      fetchRecords();
    };
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const labelFor = (key: string) => template?.fields.find((field) => field.key === key)?.label || prettifyKey(key);

  /** Every answer column across the template and the saved records. */
  const answerKeys = useMemo(() => {
    const keys: string[] = ['record_id'];
    for (const field of template?.fields ?? []) {
      if (!keys.includes(field.key)) keys.push(field.key);
    }
    for (const record of records) {
      for (const key of Object.keys(record)) {
        if (!keys.includes(key) && !INTERNAL_KEYS.includes(key)) keys.push(key);
      }
    }
    return keys;
  }, [template, records]);

  /** A handful of answers shown as table columns. */
  const previewKeys = useMemo(() => {
    const skip = ['record_id', 'collection_date'];
    const fromTemplate = (template?.fields ?? [])
      .filter((field) => !skip.includes(field.key) && field.type !== 'textarea')
      .map((field) => field.key);
    const fallback = answerKeys.filter((key) => !skip.includes(key));
    return (fromTemplate.length > 0 ? fromTemplate : fallback).slice(0, 4);
  }, [template, answerKeys]);

  const handleSyncRecord = async (record: SurveyRecord) => {
    if (!isOnline) {
      addToast('error', 'You need internet to send this entry.');
      return;
    }

    try {
      setIsSyncing(true);
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record)
      });
      const data = await res.json();

      if (data.success) {
        await updateRecordSyncStatus(record.record_id, 'synced');
        addToast('success', `Record ${record.record_id} was sent to the cloud server.`);
        fetchRecords();
      } else {
        addToast('error', `Could not send the entry: ${data.error}`);
      }
    } catch (e: any) {
      addToast('error', `Could not reach the cloud server: ${e?.message}`);
    } finally {
      setIsSyncing(false);
    }
  };

  const handleExportCSV = () => {
    if (records.length === 0) {
      addToast('info', 'There are no entries to export yet.');
      return;
    }

    const headers = [...answerKeys.map(labelFor), 'Upload Status', 'Date Saved'];
    const rows = records.map((record) =>
      [
        ...answerKeys.map((key) => csvCell(record[key])),
        csvCell(record.sync_status === 'synced' ? 'Sent' : 'Waiting to send'),
        csvCell(record.created_at)
      ].join(',')
    );

    const blob = new Blob([[headers.map(csvCell).join(','), ...rows].join('\n')], {
      type: 'text/csv;charset=utf-8;'
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Survey_Records_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    addToast('success', 'Spreadsheet file downloaded.');
  };

  const filteredRecords = records.filter((record) => {
    const query = searchQuery.trim().toLowerCase();
    const matchesSearch =
      !query ||
      Object.entries(record)
        .filter(([key]) => !INTERNAL_KEYS.includes(key))
        .some(([, value]) => String(value ?? '').toLowerCase().includes(query));

    const matchesStatus =
      statusFilter === 'all'
        ? true
        : statusFilter === 'synced'
        ? record.sync_status === 'synced'
        : record.sync_status !== 'synced';

    return matchesSearch && matchesStatus;
  });

  return (
    <div>
      <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((item) => item.id !== id))} />

      <div className="glass-panel page-header">
        <div>
          <h1 className="page-title">
            <Database size={18} style={{ color: 'var(--accent-blue)' }} />
            Records
          </h1>
          <p className="page-subtitle">
            Entries saved on this device and everything already on the cloud server.
          </p>
        </div>

        <div className="toolbar">
          <button onClick={fetchRecords} disabled={isLoading} className="btn btn-secondary">
            <RefreshCw size={14} className={isLoading ? 'animate-spin' : ''} />
            <span>{isLoading ? 'Loading...' : 'Refresh'}</span>
          </button>
          <button onClick={handleExportCSV} className="btn btn-secondary">
            <Download size={14} />
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {cloudError ? (
        <div className="glass-panel panel" style={{ borderColor: 'rgba(217, 119, 6, 0.3)' }}>
          <p style={{ fontSize: '0.82rem', color: 'var(--accent-amber)' }}>
            Showing device entries only — the cloud server could not be read. {cloudError}
          </p>
        </div>
      ) : null}

      <div className="glass-panel panel">
        <div className="toolbar" style={{ marginBottom: '0.65rem' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: '200px' }}>
            <Search size={14} style={{ position: 'absolute', left: '0.65rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              placeholder="Search name, ID, mobile..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="form-input"
              style={{ paddingLeft: '2rem' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
            <Filter size={14} style={{ color: 'var(--text-muted)' }} />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as any)}
              className="form-select"
              style={{ width: 'auto', minWidth: '140px' }}
            >
              <option value="all">All ({records.length})</option>
              <option value="synced">Sent ({records.filter((r) => r.sync_status === 'synced').length})</option>
              <option value="pending">Waiting ({records.filter((r) => r.sync_status !== 'synced').length})</option>
            </select>
          </div>
        </div>

        <div className="table-responsive">
          <table className="data-table">
            <thead>
              <tr>
                <th>Record ID</th>
                <th>Date</th>
                {previewKeys.map((key) => (
                  <th key={key}>{labelFor(key)}</th>
                ))}
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredRecords.length === 0 ? (
                <tr>
                  <td colSpan={previewKeys.length + 4} style={{ textAlign: 'center', padding: '1.5rem', color: 'var(--text-secondary)' }}>
                    {isLoading ? 'Loading entries...' : 'No entries match.'}
                  </td>
                </tr>
              ) : (
                filteredRecords.map((record) => (
                  <tr key={record.record_id}>
                    <td style={{ fontWeight: 700, color: 'var(--accent-blue)' }}>{record.record_id}</td>
                    <td>{record.collection_date || '—'}</td>
                    {previewKeys.map((key) => (
                      <td key={key}>{String(record[key] ?? '') || '—'}</td>
                    ))}
                    <td>
                      {record.sync_status === 'synced' ? (
                        <span className="badge-online">Sent</span>
                      ) : (
                        <span className="badge-offline">Waiting</span>
                      )}
                      {record.__source === 'cloud' ? (
                        <span
                          style={{
                            display: 'block',
                            marginTop: '0.2rem',
                            fontSize: '0.68rem',
                            color: 'var(--text-muted)'
                          }}
                        >
                          cloud only
                        </span>
                      ) : null}
                    </td>
                    <td>
                      <div className="toolbar">
                        <button
                          onClick={() => setSelectedRecord(record)}
                          className="btn btn-secondary btn-icon"
                          title="View answers"
                        >
                          <Eye size={13} />
                        </button>

                        {record.sync_status !== 'synced' && (
                          <button
                            onClick={() => handleSyncRecord(record)}
                            disabled={isSyncing || !isOnline}
                            className="btn btn-primary btn-icon"
                            title="Send to cloud server"
                          >
                            <RefreshCw size={13} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {selectedRecord && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 1000,
            background: 'var(--bg-modal)',
            backdropFilter: 'blur(6px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '0.75rem'
          }}
        >
          <div
            className="glass-panel"
            style={{
              maxWidth: '680px',
              width: '100%',
              maxHeight: '88vh',
              overflowY: 'auto',
              padding: '1rem'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.65rem', marginBottom: '0.85rem' }}>
              <div>
                <h2 style={{ fontSize: '1.05rem', color: 'var(--accent-blue)' }}>{selectedRecord.record_id}</h2>
                <span className="page-subtitle">
                  {selectedRecord.collection_date || 'No date'}
                  {selectedRecord.encoder_name ? ` · ${selectedRecord.encoder_name}` : ''}
                </span>
              </div>

              <button onClick={() => setSelectedRecord(null)} style={{ background: 'none', border: 'none', color: 'var(--text-secondary)', cursor: 'pointer' }}>
                <X size={18} />
              </button>
            </div>

            <div className="detail-grid">
              {answerKeys
                .filter((key) => key !== 'record_id')
                .map((key) => {
                  const isLongAnswer = template?.fields.find((field) => field.key === key)?.type === 'textarea';
                  const value = String(selectedRecord[key] ?? '');

                  return (
                    <div
                      key={key}
                      className={isLongAnswer ? 'span-2 detail-notes' : undefined}
                    >
                      <span style={{ color: 'var(--text-muted)', display: 'block', fontSize: '0.65rem', fontWeight: 700, textTransform: 'uppercase' }}>
                        {labelFor(key)}
                      </span>
                      {isLongAnswer ? (
                        <p style={{ color: 'var(--text-primary)', whiteSpace: 'pre-wrap', margin: 0, fontSize: '0.8rem' }}>
                          {value || 'No remarks.'}
                        </p>
                      ) : (
                        <strong style={{ color: 'var(--text-primary)', fontSize: '0.85rem' }}>{value || '—'}</strong>
                      )}
                    </div>
                  );
                })}
            </div>

            <div className="form-actions">
              <button onClick={() => setSelectedRecord(null)} className="btn btn-secondary">
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
