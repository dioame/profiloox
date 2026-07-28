'use client';

import React, { useEffect, useState } from 'react';
import {
  Cable,
  CheckCircle2,
  Database,
  Loader2,
  Lock,
  LockOpen,
  PlugZap,
  Save,
  ShieldAlert
} from 'lucide-react';
import { PROVIDER_OPTIONS } from '@/constants/connection';
import {
  loadConnectionSettings,
  saveConnectionSettingsLocal,
  sanitizeConnectionSettings
} from '@/lib/connection';
import {
  ConnectionConfigs,
  ConnectionProvider,
  ConnectionSettings
} from '@/types/connection';
import { getAllLocalRecords } from '@/db/indexedDB';

type ToastFn = (type: 'success' | 'error' | 'info', message: string) => void;

interface ConnectionSettingsPanelProps {
  addToast: ToastFn;
}

function Field({
  label,
  hint,
  children
}: {
  label: string;
  hint?: string;
  children: React.ReactNode;
}) {
  return (
    <label className="form-group" style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
      <span style={{ fontSize: '0.78rem', fontWeight: 600, color: 'var(--text-secondary)' }}>
        {label}
      </span>
      {children}
      {hint ? (
        <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{hint}</span>
      ) : null}
    </label>
  );
}

export default function ConnectionSettingsPanel({ addToast }: ConnectionSettingsPanelProps) {
  const [settings, setSettings] = useState<ConnectionSettings | null>(null);
  const [testing, setTesting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [unlocking, setUnlocking] = useState(false);
  const [localRecordCount, setLocalRecordCount] = useState(0);
  const [lastTest, setLastTest] = useState<{ ok: boolean; message: string; details?: string } | null>(
    null
  );

  useEffect(() => {
    const local = loadConnectionSettings();
    setSettings(local);

    (async () => {
      try {
        const res = await fetch('/api/connection');
        const data = await res.json();
        if (data.success && data.settings) {
          const merged = sanitizeConnectionSettings(data.settings);
          setSettings(merged);
          saveConnectionSettingsLocal(merged);
        }
      } catch {
        /* keep local draft */
      }
    })();

    (async () => {
      try {
        const records = await getAllLocalRecords();
        setLocalRecordCount(records.length);
      } catch {
        setLocalRecordCount(0);
      }
    })();
  }, []);

  if (!settings) {
    return (
      <div className="glass-panel panel">
        <p style={{ color: 'var(--text-secondary)' }}>Loading connection settings...</p>
      </div>
    );
  }

  const provider = settings.activeProvider;
  const configs = settings.configs;
  const encodingStarted = settings.locked || localRecordCount > 0;

  const setProvider = (next: ConnectionProvider) => {
    if (encodingStarted) {
      addToast(
        'error',
        'Encoding already started. Clear existing records before switching providers.'
      );
      return;
    }
    setSettings((prev) => (prev ? { ...prev, activeProvider: next } : prev));
    setLastTest(null);
  };

  const patchConfig = <K extends keyof ConnectionConfigs>(
    key: K,
    patch: Partial<ConnectionConfigs[K]>
  ) => {
    setSettings((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        configs: {
          ...prev.configs,
          [key]: { ...prev.configs[key], ...patch }
        }
      };
    });
    setLastTest(null);
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      const res = await fetch('/api/connection', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not save connection.');
      }
      const saved = sanitizeConnectionSettings(data.settings);
      setSettings(saved);
      saveConnectionSettingsLocal(saved);
      addToast(
        'success',
        data.details ? `${data.message} ${data.details}` : data.message || 'Connection saved.'
      );
    } catch (error: any) {
      addToast('error', error?.message || 'Could not save connection.');
    } finally {
      setSaving(false);
    }
  };

  const handleUnlock = async () => {
    setUnlocking(true);
    try {
      const records = await getAllLocalRecords().catch(() => []);
      setLocalRecordCount(records.length);

      const res = await fetch('/api/connection/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ localRecordCount: records.length })
      });
      const data = await res.json();

      if (data.settings) {
        const next = sanitizeConnectionSettings(data.settings);
        setSettings(next);
        saveConnectionSettingsLocal(next);
      }

      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not unlock the provider.');
      }

      addToast('success', data.message || 'Provider selection is open again.');
    } catch (error: any) {
      addToast('error', error?.message || 'Could not unlock the provider.');
    } finally {
      setUnlocking(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    setLastTest(null);
    try {
      const res = await fetch('/api/connection/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...settings, provider })
      });
      const data = await res.json();
      setLastTest({
        ok: Boolean(data.ok || data.success),
        message: data.message || (data.ok ? 'Connected.' : 'Connection failed.'),
        details: data.details
      });
      if (data.ok || data.success) {
        addToast('success', data.message || 'Connection succeeded.');
      } else {
        addToast('error', data.message || 'Connection failed.');
      }
    } catch (error: any) {
      setLastTest({ ok: false, message: error?.message || 'Connection test failed.' });
      addToast('error', error?.message || 'Connection test failed.');
    } finally {
      setTesting(false);
    }
  };

  return (
    <div>
      <div className="glass-panel page-header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.65rem' }}>
          <div>
            <h2 className="page-title" style={{ fontSize: '1.05rem' }}>
              <Cable size={18} style={{ color: 'var(--accent-blue)' }} />
              Connection
            </h2>
            <p className="page-subtitle">
              Choose where profiloox stores and syncs survey records. Saving applies that
              provider — for SQLite, the database file and tables are created automatically.
            </p>
          </div>
          <div className="toolbar">
            <button onClick={handleTest} disabled={testing || saving} className="btn btn-secondary">
              {testing ? <Loader2 size={14} className="animate-spin" /> : <PlugZap size={14} />}
              <span>{testing ? 'Testing...' : 'Test connection'}</span>
            </button>
            <button onClick={handleSave} disabled={saving || testing} className="btn btn-primary">
              {saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}
              <span>{saving ? 'Saving...' : 'Save connection'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className={`connection-lock-banner ${encodingStarted ? 'locked' : 'open'}`}>
        {encodingStarted ? <Lock size={16} /> : <LockOpen size={16} />}
        <div>
          <strong>
            {encodingStarted
              ? `Provider locked to ${PROVIDER_OPTIONS.find((item) => item.id === provider)?.name}`
              : 'Set up your connection before encoding'}
          </strong>
          <p>
            {encodingStarted
              ? `Records already exist${
                  localRecordCount > 0 ? ` (${localRecordCount} on this device)` : ''
                }, so the provider cannot change mid-collection. You can still update credentials for the same provider.`
              : 'No records yet, so you can freely pick a provider. Once the first survey is saved, this choice is locked to keep all data in one place.'}
          </p>
        </div>
        {encodingStarted && (
          <button onClick={handleUnlock} disabled={unlocking} className="btn btn-secondary btn-sm">
            {unlocking ? <Loader2 size={13} className="animate-spin" /> : <LockOpen size={13} />}
            <span>{unlocking ? 'Checking...' : 'Unlock'}</span>
          </button>
        )}
      </div>

      <div className="glass-panel panel">
        <h3 style={{ fontSize: '0.9rem', marginBottom: '0.75rem' }}>Provider</h3>
        <div className="connection-provider-grid">
          {PROVIDER_OPTIONS.map((option) => {
            const active = provider === option.id;
            const disabled = encodingStarted && !active;
            return (
              <button
                key={option.id}
                type="button"
                disabled={disabled}
                title={disabled ? 'Locked while records exist' : undefined}
                className={`connection-provider-card ${active ? 'active' : ''} ${
                  disabled ? 'locked' : ''
                }`}
                onClick={() => setProvider(option.id)}
              >
                <span className="connection-provider-badge">{option.badge}</span>
                <strong>{option.name}</strong>
                <span>{option.blurb}</span>
                {active && encodingStarted ? (
                  <span className="connection-provider-lock">
                    <Lock size={11} /> In use
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      <div className="glass-panel panel">
        <h3 style={{ fontSize: '0.9rem', marginBottom: '0.85rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
          <Database size={16} style={{ color: 'var(--accent-blue)' }} />
          {PROVIDER_OPTIONS.find((item) => item.id === provider)?.name} settings
        </h3>

        <div className="form-grid connection-form-grid">
          {provider === 'sqlite' && (
            <Field
              label="Database file path"
              hint="On save, the folder and SQLite file are created with survey_records tables."
            >
              <input
                className="form-input"
                value={configs.sqlite.filePath}
                onChange={(e) => patchConfig('sqlite', { filePath: e.target.value })}
                placeholder="./data/profiloox.sqlite"
              />
            </Field>
          )}

          {provider === 'mysql' && (
            <>
              <Field label="Connection URL (optional)" hint="If set, host fields below are ignored.">
                <input
                  className="form-input"
                  value={configs.mysql.url}
                  onChange={(e) => patchConfig('mysql', { url: e.target.value })}
                  placeholder="mysql://user:pass@host:3306/survey_db"
                />
              </Field>
              <Field label="Host">
                <input
                  className="form-input"
                  value={configs.mysql.host}
                  onChange={(e) => patchConfig('mysql', { host: e.target.value })}
                />
              </Field>
              <Field label="Port">
                <input
                  className="form-input"
                  value={configs.mysql.port}
                  onChange={(e) => patchConfig('mysql', { port: e.target.value })}
                />
              </Field>
              <Field label="User">
                <input
                  className="form-input"
                  value={configs.mysql.user}
                  onChange={(e) => patchConfig('mysql', { user: e.target.value })}
                />
              </Field>
              <Field label="Password">
                <input
                  className="form-input"
                  type="password"
                  value={configs.mysql.password}
                  onChange={(e) => patchConfig('mysql', { password: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Database">
                <input
                  className="form-input"
                  value={configs.mysql.database}
                  onChange={(e) => patchConfig('mysql', { database: e.target.value })}
                />
              </Field>
              <label className="form-group connection-checkbox">
                <input
                  type="checkbox"
                  checked={configs.mysql.ssl}
                  onChange={(e) => patchConfig('mysql', { ssl: e.target.checked })}
                />
                <span>Use SSL</span>
              </label>
            </>
          )}

          {provider === 'postgresql' && (
            <>
              <Field label="Connection URL (optional)" hint="If set, host fields below are ignored.">
                <input
                  className="form-input"
                  value={configs.postgresql.url}
                  onChange={(e) => patchConfig('postgresql', { url: e.target.value })}
                  placeholder="postgresql://user:pass@host:5432/survey_db"
                />
              </Field>
              <Field label="Host">
                <input
                  className="form-input"
                  value={configs.postgresql.host}
                  onChange={(e) => patchConfig('postgresql', { host: e.target.value })}
                />
              </Field>
              <Field label="Port">
                <input
                  className="form-input"
                  value={configs.postgresql.port}
                  onChange={(e) => patchConfig('postgresql', { port: e.target.value })}
                />
              </Field>
              <Field label="User">
                <input
                  className="form-input"
                  value={configs.postgresql.user}
                  onChange={(e) => patchConfig('postgresql', { user: e.target.value })}
                />
              </Field>
              <Field label="Password">
                <input
                  className="form-input"
                  type="password"
                  value={configs.postgresql.password}
                  onChange={(e) => patchConfig('postgresql', { password: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Database">
                <input
                  className="form-input"
                  value={configs.postgresql.database}
                  onChange={(e) => patchConfig('postgresql', { database: e.target.value })}
                />
              </Field>
              <label className="form-group connection-checkbox">
                <input
                  type="checkbox"
                  checked={configs.postgresql.ssl}
                  onChange={(e) => patchConfig('postgresql', { ssl: e.target.checked })}
                />
                <span>Use SSL</span>
              </label>
            </>
          )}

          {provider === 'turso' && (
            <>
              <Field label="Database URL" hint="From the Turso dashboard (libsql://...).">
                <input
                  className="form-input"
                  value={configs.turso.url}
                  onChange={(e) => patchConfig('turso', { url: e.target.value })}
                  placeholder="libsql://your-db.turso.io"
                />
              </Field>
              <Field label="Auth token">
                <input
                  className="form-input"
                  type="password"
                  value={configs.turso.authToken}
                  onChange={(e) => patchConfig('turso', { authToken: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
            </>
          )}

          {provider === 'supabase' && (
            <>
              <Field label="Project URL">
                <input
                  className="form-input"
                  value={configs.supabase.url}
                  onChange={(e) => patchConfig('supabase', { url: e.target.value })}
                  placeholder="https://xxxx.supabase.co"
                />
              </Field>
              <Field label="Anon key">
                <input
                  className="form-input"
                  type="password"
                  value={configs.supabase.anonKey}
                  onChange={(e) => patchConfig('supabase', { anonKey: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Service role key (optional)" hint="Preferred for server-side sync tests.">
                <input
                  className="form-input"
                  type="password"
                  value={configs.supabase.serviceRoleKey}
                  onChange={(e) => patchConfig('supabase', { serviceRoleKey: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Table name">
                <input
                  className="form-input"
                  value={configs.supabase.tableName}
                  onChange={(e) => patchConfig('supabase', { tableName: e.target.value })}
                />
              </Field>
            </>
          )}

          {provider === 'mongodb' && (
            <>
              <Field label="Connection URI">
                <input
                  className="form-input"
                  value={configs.mongodb.uri}
                  onChange={(e) => patchConfig('mongodb', { uri: e.target.value })}
                  placeholder="mongodb+srv://user:pass@cluster.mongodb.net"
                />
              </Field>
              <Field label="Database">
                <input
                  className="form-input"
                  value={configs.mongodb.database}
                  onChange={(e) => patchConfig('mongodb', { database: e.target.value })}
                />
              </Field>
              <Field label="Collection">
                <input
                  className="form-input"
                  value={configs.mongodb.collection}
                  onChange={(e) => patchConfig('mongodb', { collection: e.target.value })}
                />
              </Field>
            </>
          )}

          {provider === 'googlesheets' && (
            <>
              <Field label="Spreadsheet ID" hint="From the sheet URL between /d/ and /edit.">
                <input
                  className="form-input"
                  value={configs.googlesheets.spreadsheetId}
                  onChange={(e) => patchConfig('googlesheets', { spreadsheetId: e.target.value })}
                />
              </Field>
              <Field label="Sheet / tab name">
                <input
                  className="form-input"
                  value={configs.googlesheets.sheetName}
                  onChange={(e) => patchConfig('googlesheets', { sheetName: e.target.value })}
                />
              </Field>
              <Field label="API key" hint="Best for a quick read/metadata test.">
                <input
                  className="form-input"
                  type="password"
                  value={configs.googlesheets.apiKey}
                  onChange={(e) => patchConfig('googlesheets', { apiKey: e.target.value })}
                  placeholder="••••••••"
                />
              </Field>
              <Field label="Service account email (optional)">
                <input
                  className="form-input"
                  value={configs.googlesheets.serviceAccountEmail}
                  onChange={(e) =>
                    patchConfig('googlesheets', { serviceAccountEmail: e.target.value })
                  }
                  placeholder="name@project.iam.gserviceaccount.com"
                />
              </Field>
              <Field
                label="Private key (optional)"
                hint="Paste the full PEM key if using a service account for writes."
              >
                <textarea
                  className="form-input"
                  rows={4}
                  value={configs.googlesheets.privateKey}
                  onChange={(e) => patchConfig('googlesheets', { privateKey: e.target.value })}
                  placeholder="-----BEGIN PRIVATE KEY-----"
                />
              </Field>
            </>
          )}
        </div>

        {lastTest && (
          <div className={`connection-test-result ${lastTest.ok ? 'ok' : 'fail'}`}>
            {lastTest.ok ? <CheckCircle2 size={16} /> : <ShieldAlert size={16} />}
            <div>
              <strong>{lastTest.message}</strong>
              {lastTest.details ? <p>{lastTest.details}</p> : null}
            </div>
          </div>
        )}
      </div>

      <div className="glass-panel panel" style={{ fontSize: '0.82rem', color: 'var(--text-secondary)' }}>
        <p style={{ marginBottom: '0.4rem' }}>
          <strong style={{ color: 'var(--text-primary)' }}>How locking works:</strong> the provider
          stays editable until the first record is stored. After that it is frozen, and unlocking is
          only allowed when this device and the cloud server both hold zero records.
        </p>
        <p>
          Save keeps the active provider on this server (in <code>.data/connection.json</code>);
          Test checks live credentials without a restart.
        </p>
      </div>
    </div>
  );
}
