'use client';

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  Plus,
  ShieldOff,
  Trash2
} from 'lucide-react';
import { PUBLIC_SCOPES, PublicScope } from '@/types/auth';

type ToastFn = (type: 'success' | 'error' | 'info', message: string) => void;

interface AccessSettingsPanelProps {
  addToast: ToastFn;
}

interface PublicLinkRow {
  id: string;
  token: string;
  label: string;
  scopes: PublicScope[];
  expiresAt: string | null;
  createdAt: string;
  revokedAt: string | null;
  active: boolean;
  url: string;
}

export default function AccessSettingsPanel({ addToast }: AccessSettingsPanelProps) {
  const [links, setLinks] = useState<PublicLinkRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
  const [label, setLabel] = useState('Field team access');
  const [expiryMode, setExpiryMode] = useState<'none' | 'timed'>('none');
  const [expiresInHours, setExpiresInHours] = useState('24');
  const [scopes, setScopes] = useState<PublicScope[]>([...PUBLIC_SCOPES]);

  const loadLinks = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/public-links');
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not load public links.');
      }
      setLinks(data.links || []);
    } catch (error: any) {
      addToast('error', error?.message || 'Could not load public links.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadLinks();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const toggleScope = (scope: PublicScope) => {
    setScopes((prev) =>
      prev.includes(scope) ? prev.filter((item) => item !== scope) : [...prev, scope]
    );
  };

  const handleCreate = async () => {
    if (scopes.length === 0) {
      addToast('error', 'Select at least one module for the public link.');
      return;
    }
    setCreating(true);
    try {
      const res = await fetch('/api/public-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label,
          expiryMode,
          expiresInHours: Number(expiresInHours),
          scopes
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not create link.');
      }
      addToast('success', 'Public link created.');
      setLinks((prev) => [data.link, ...prev]);
    } catch (error: any) {
      addToast('error', error?.message || 'Could not create link.');
    } finally {
      setCreating(false);
    }
  };

  const shareUrl = (link: PublicLinkRow) => {
    const origin =
      typeof window !== 'undefined' && window.location?.origin
        ? window.location.origin
        : '';
    if (link.token) {
      return `${origin}/access/${link.token}`;
    }
    return link.url?.startsWith('http') ? link.url : `${origin}${link.url || ''}`;
  };

  const copyUrl = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      addToast('success', 'Link copied.');
    } catch {
      addToast('error', 'Could not copy the link.');
    }
  };

  const expireLink = async (id: string) => {
    try {
      const res = await fetch(`/api/public-links/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'expire' })
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not expire link.');
      }
      addToast('success', 'Public link expired.');
      setLinks((prev) => prev.map((link) => (link.id === id ? data.link : link)));
    } catch (error: any) {
      addToast('error', error?.message || 'Could not expire link.');
    }
  };

  const removeLink = async (id: string) => {
    try {
      const res = await fetch(`/api/public-links/${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Could not delete link.');
      }
      addToast('info', 'Public link deleted.');
      setLinks((prev) => prev.filter((link) => link.id !== id));
    } catch (error: any) {
      addToast('error', error?.message || 'Could not delete link.');
    }
  };

  return (
    <div>
      <div className="glass-panel page-header" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
        <div>
          <h2 className="page-title" style={{ fontSize: '1.05rem' }}>
            <Link2 size={18} style={{ color: 'var(--accent-blue)' }} />
            Public access links
          </h2>
          <p className="page-subtitle">
            Generate shareable links for dashboard, survey, records, and uplift. Links can stay open
            until you expire them, or auto-expire after a set time.
          </p>
        </div>
      </div>

      <div className="glass-panel panel">
        <h3 style={{ fontSize: '0.9rem', marginBottom: '0.75rem' }}>Create link</h3>
        <div className="form-grid connection-form-grid">
          <label className="form-group">
            <span>Label</span>
            <input
              className="form-input"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder="Field team access"
            />
          </label>

          <label className="form-group">
            <span>Expiration</span>
            <select
              className="form-input"
              value={expiryMode}
              onChange={(e) => setExpiryMode(e.target.value as 'none' | 'timed')}
            >
              <option value="none">No expiry (admin can expire anytime)</option>
              <option value="timed">Expires after a set time</option>
            </select>
          </label>

          {expiryMode === 'timed' ? (
            <label className="form-group">
              <span>Expires in (hours)</span>
              <input
                className="form-input"
                type="number"
                min={1}
                value={expiresInHours}
                onChange={(e) => setExpiresInHours(e.target.value)}
              />
            </label>
          ) : null}
        </div>

        <div className="access-scope-row">
          <span>Modules included</span>
          <div className="access-scope-chips">
            {PUBLIC_SCOPES.map((scope) => (
              <button
                key={scope}
                type="button"
                className={`access-scope-chip ${scopes.includes(scope) ? 'active' : ''}`}
                onClick={() => toggleScope(scope)}
              >
                {scope}
              </button>
            ))}
          </div>
        </div>

        <button onClick={handleCreate} disabled={creating} className="btn btn-primary" style={{ marginTop: '0.85rem' }}>
          {creating ? <Loader2 size={14} className="animate-spin" /> : <Plus size={14} />}
          <span>{creating ? 'Creating...' : 'Generate public link'}</span>
        </button>
      </div>

      <div className="glass-panel panel">
        <h3 style={{ fontSize: '0.9rem', marginBottom: '0.75rem' }}>Existing links</h3>
        {loading ? (
          <p style={{ color: 'var(--text-secondary)' }}>Loading links…</p>
        ) : links.length === 0 ? (
          <p style={{ color: 'var(--text-secondary)' }}>No public links yet.</p>
        ) : (
          <div className="access-link-list">
            {links.map((link) => (
              <article key={link.id} className={`access-link-row ${link.active ? '' : 'expired'}`}>
                <div>
                  <strong>{link.label}</strong>
                  <p>
                    {link.active ? (
                      <span className="badge-online">
                        <CheckCircle2 size={11} /> Active
                      </span>
                    ) : (
                      <span className="badge-offline">Expired</span>
                    )}{' '}
                    · {link.scopes.join(', ')} ·{' '}
                    {link.expiresAt
                      ? `expires ${new Date(link.expiresAt).toLocaleString()}`
                      : 'no auto-expiry'}
                  </p>
                  <code className="access-link-url">{shareUrl(link)}</code>
                </div>
                <div className="toolbar">
                  <button onClick={() => copyUrl(shareUrl(link))} className="btn btn-secondary btn-sm">
                    <Copy size={13} />
                    <span>Copy</span>
                  </button>
                  {link.active ? (
                    <button onClick={() => expireLink(link.id)} className="btn btn-secondary btn-sm">
                      <ShieldOff size={13} />
                      <span>Expire</span>
                    </button>
                  ) : null}
                  <button onClick={() => removeLink(link.id)} className="btn btn-secondary btn-sm">
                    <Trash2 size={13} />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
