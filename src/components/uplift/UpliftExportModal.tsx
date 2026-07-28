'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Download, Loader2, X } from 'lucide-react';
import {
  listLocalUpliftMunicipalities,
  listLocalUpliftProvinces
} from '@/db/indexedDB';

export type UpliftExportScope = 'all' | 'province' | 'municipality';

type Props = {
  open: boolean;
  isOnline: boolean;
  onClose: () => void;
  onToast: (type: 'success' | 'error' | 'info', message: string) => void;
  onlyWithFinancial?: boolean;
};

export default function UpliftExportModal({
  open,
  isOnline,
  onClose,
  onToast,
  onlyWithFinancial = false
}: Props) {
  const [scope, setScope] = useState<UpliftExportScope>('all');
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [provinces, setProvinces] = useState<string[]>([]);
  const [municipalities, setMunicipalities] = useState<string[]>([]);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const stopTick = () => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  };

  useEffect(() => {
    if (!open) {
      stopTick();
      setExporting(false);
      setProgress(0);
      setStatus('');
      return;
    }

    setLoadingMeta(true);
    (async () => {
      try {
        // Prefer offline pack lists so export filters match downloaded data.
        const localProvinces = await listLocalUpliftProvinces();
        if (localProvinces.length) {
          setProvinces(localProvinces);
          setMunicipalities(await listLocalUpliftMunicipalities());
        } else if (navigator.onLine) {
          const res = await fetch('/api/uplift/households?meta=1', { cache: 'no-store' });
          const data = await res.json();
          if (data.success) {
            setProvinces(data.provinces || []);
            setMunicipalities(data.municipalities || []);
          }
        }
      } catch {
        /* ignore */
      } finally {
        setLoadingMeta(false);
      }
    })();
  }, [open]);

  useEffect(() => {
    if (!open || !province) {
      void listLocalUpliftMunicipalities().then(setMunicipalities);
      return;
    }
    void (async () => {
      const local = await listLocalUpliftMunicipalities(province);
      if (local.length) {
        setMunicipalities(local);
        return;
      }
      if (!navigator.onLine) return;
      try {
        const qs = new URLSearchParams({ meta: '1', province });
        const res = await fetch(`/api/uplift/households?${qs}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) setMunicipalities(data.municipalities || []);
      } catch {
        /* ignore */
      }
    })();
  }, [open, province]);

  useEffect(() => () => stopTick(), []);

  const handleExport = async () => {
    if (!isOnline) {
      onToast('error', 'Connect to the internet to export Excel.');
      return;
    }
    if (scope === 'province' && !province.trim()) {
      onToast('error', 'Select a province.');
      return;
    }
    if (scope === 'municipality' && !municipality.trim()) {
      onToast('error', 'Select a municipality.');
      return;
    }

    setExporting(true);
    setProgress(5);
    setStatus('Counting households…');

    const qs = new URLSearchParams();
    if (scope === 'province' || scope === 'municipality') {
      if (province.trim()) qs.set('province', province.trim());
    }
    if (scope === 'municipality' && municipality.trim()) {
      qs.set('municipality', municipality.trim());
    }
    if (onlyWithFinancial) qs.set('financial', '1');

    try {
      const countQs = new URLSearchParams(qs);
      countQs.set('count', '1');
      const countRes = await fetch(`/api/uplift/export?${countQs}`, { cache: 'no-store' });
      const countData = await countRes.json().catch(() => ({}));
      const total = Number(countData.total || 0);
      setStatus(
        total > 0
          ? `Building Excel for ${total.toLocaleString()} household${total === 1 ? '' : 's'}…`
          : 'Building Excel…'
      );
      setProgress(15);

      stopTick();
      tickRef.current = setInterval(() => {
        setProgress((p) => (p >= 88 ? p : p + Math.max(1, Math.round((90 - p) * 0.08))));
      }, 400);

      const res = await fetch(`/api/uplift/export?${qs}`);
      stopTick();
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Export failed.');
      }

      setProgress(92);
      setStatus('Preparing download…');
      const blob = await res.blob();
      setProgress(98);

      const disposition = res.headers.get('Content-Disposition') || '';
      const match = /filename="([^"]+)"/i.exec(disposition);
      const fallbackScope =
        scope === 'all'
          ? 'ALL'
          : [municipality, province]
              .filter(Boolean)
              .join('_')
              .replace(/\s+/g, '_')
              .toUpperCase() || 'AREA';
      const filename =
        match?.[1] || `uplift_intake_${fallbackScope}_${new Date().toISOString().slice(0, 10)}.xlsx`;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);

      setProgress(100);
      setStatus('Done');
      const label =
        scope === 'all'
          ? 'all areas'
          : scope === 'province'
            ? province
            : [municipality, province].filter(Boolean).join(', ');
      onToast('success', `Export downloaded (${label}${total ? ` · ${total.toLocaleString()} HH` : ''}).`);
      onClose();
    } catch (err: any) {
      stopTick();
      onToast('error', err?.message || 'Export failed.');
      setStatus('');
      setProgress(0);
    } finally {
      setExporting(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="modal-backdrop uplift-modal-backdrop"
      onClick={() => !exporting && onClose()}
    >
      <div
        className="uplift-detail-modal uplift-export-modal"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Export households"
      >
        <div className="uplift-detail-header">
          <div>
            <h2>Export Excel</h2>
            <p>Export all households, or limit by province / municipality</p>
          </div>
          <button
            className="btn btn-icon uplift-modal-close"
            onClick={onClose}
            disabled={exporting}
            aria-label="Close export"
          >
            <X size={18} />
          </button>
        </div>

        <div className="form-grid uplift-search-grid">
          <div className="form-group" style={{ gridColumn: 'span 12' }}>
            <label className="form-label">Scope</label>
            <select
              className="form-select uplift-touch-input"
              value={scope}
              disabled={exporting || loadingMeta}
              onChange={(e) => {
                const next = e.target.value as UpliftExportScope;
                setScope(next);
                if (next === 'all') {
                  setProvince('');
                  setMunicipality('');
                }
                if (next === 'province') setMunicipality('');
              }}
            >
              <option value="all">All households</option>
              <option value="province">By province</option>
              <option value="municipality">By municipality</option>
            </select>
          </div>

          {scope !== 'all' ? (
            <div className="form-group" style={{ gridColumn: 'span 12' }}>
              <label className="form-label">Province</label>
              <select
                className="form-select uplift-touch-input"
                value={province}
                disabled={exporting || loadingMeta}
                onChange={(e) => {
                  setProvince(e.target.value);
                  setMunicipality('');
                }}
              >
                <option value="">Select province…</option>
                {provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {scope === 'municipality' ? (
            <div className="form-group" style={{ gridColumn: 'span 12' }}>
              <label className="form-label">Municipality</label>
              <select
                className="form-select uplift-touch-input"
                value={municipality}
                disabled={exporting || loadingMeta || !province}
                onChange={(e) => setMunicipality(e.target.value)}
              >
                <option value="">Select municipality…</option>
                {municipalities.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          ) : null}

          {exporting ? (
            <div className="form-group" style={{ gridColumn: 'span 12' }}>
              <div className="offline-prep-bar-track">
                <div
                  className="offline-prep-bar-fill"
                  style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
                />
              </div>
              <div className="offline-prep-meta">
                <strong>{Math.round(progress)}%</strong>
                <span>{status || 'Working…'}</span>
              </div>
            </div>
          ) : null}
        </div>

        <div className="uplift-form-footer uplift-form-footer-sticky">
          <button type="button" className="btn btn-secondary" onClick={onClose} disabled={exporting}>
            Cancel
          </button>
          <button
            type="button"
            className="btn btn-primary"
            disabled={exporting || loadingMeta || !isOnline}
            onClick={() => void handleExport()}
          >
            {exporting ? <Loader2 size={16} className="spin" /> : <Download size={16} />}
            {exporting ? 'Exporting…' : 'Download Excel'}
          </button>
        </div>
      </div>
    </div>
  );
}
