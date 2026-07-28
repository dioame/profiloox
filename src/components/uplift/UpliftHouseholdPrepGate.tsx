'use client';

import React, { useEffect, useState } from 'react';
import { DownloadCloud, Loader2, MapPin, AlertTriangle, X } from 'lucide-react';
import {
  downloadUpliftAreaPack,
  getStoredUpliftArea,
  isUpliftHouseholdsReady,
  OfflinePrepProgress,
  setStoredUpliftArea,
  UpliftAreaFilter
} from '@/lib/offlinePrep';

type Props = {
  open: boolean;
  onReady: () => void;
  /** When true, show a close button (e.g. Change Area). First-time download stays blocking. */
  dismissible?: boolean;
  onClose?: () => void;
};

type AreaMeta = {
  total: number;
  provinces: string[];
  municipalities: string[];
};

/**
 * Separate from app offline pack — downloads household master data only on /uplift.
 */
export default function UpliftHouseholdPrepGate({
  open,
  onReady,
  dismissible = false,
  onClose
}: Props) {
  const [meta, setMeta] = useState<AreaMeta | null>(null);
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [cities, setCities] = useState<string[]>([]);
  const [areaCount, setAreaCount] = useState<number | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<OfflinePrepProgress | null>(null);
  const [error, setError] = useState('');

  const loadCities = async (prov: string) => {
    try {
      const qs = new URLSearchParams({ meta: '1' });
      if (prov) qs.set('province', prov);
      const res = await fetch(`/api/uplift/households?${qs}`, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res.ok) return;
      const data = await res.json();
      if (data.success) setCities(data.municipalities || []);
    } catch {
      /* ignore */
    }
  };

  const estimateArea = async (prov: string, city: string) => {
    try {
      const qs = new URLSearchParams({ page: '1', pageSize: '1' });
      if (prov) qs.set('province', prov);
      if (city) qs.set('municipality', city);
      const res = await fetch(`/api/uplift/download-pack?${qs}`, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (!res.ok) {
        setAreaCount(null);
        return;
      }
      const data = await res.json();
      if (data.success) setAreaCount(Number(data.total || 0));
      else setAreaCount(null);
    } catch {
      setAreaCount(null);
    }
  };

  useEffect(() => {
    if (!open) return;

    // First-time gate: already ready → continue. Area picker: always show UI.
    if (!dismissible && isUpliftHouseholdsReady()) {
      onReady();
      return;
    }

    const stored = getStoredUpliftArea();
    setProvince(stored.province);
    setMunicipality(stored.municipality);
    setLoadingMeta(true);
    setError('');
    setProgress(null);
    setRunning(false);

    (async () => {
      try {
        const res = await fetch('/api/uplift/households?meta=1', {
          cache: 'no-store',
          credentials: 'same-origin'
        });
        if (!res.ok) {
          if (!dismissible) onReady();
          else setError('Could not load areas. Stay online and try again.');
          return;
        }
        const data = await res.json();
        if (!data.success || Number(data.total || 0) === 0) {
          if (!dismissible) onReady();
          else setError('No households imported yet.');
          return;
        }
        setMeta({
          total: Number(data.total || 0),
          provinces: data.provinces || [],
          municipalities: data.municipalities || []
        });
        setCities(data.municipalities || []);
        if (stored.province) await loadCities(stored.province);
        await estimateArea(stored.province, stored.municipality);
      } catch {
        if (!dismissible) onReady();
        else setError('Could not load areas. Stay online and try again.');
      } finally {
        setLoadingMeta(false);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, dismissible]);

  useEffect(() => {
    if (!open || loadingMeta || !meta) return;
    void estimateArea(province, municipality);
  }, [open, loadingMeta, meta, province, municipality]);

  const handleDownload = async (area?: UpliftAreaFilter) => {
    const upliftArea = area || { province, municipality };
    setError('');
    setRunning(true);
    setProgress({ total: 1, done: 0, current: 'Starting…', percent: 0 });
    try {
      setStoredUpliftArea(upliftArea);
      await downloadUpliftAreaPack(upliftArea, (p) => setProgress(p));
      onReady();
    } catch (err: any) {
      setError(err?.message || 'Household download failed. Stay online and try again.');
    } finally {
      setRunning(false);
    }
  };

  const handleClose = () => {
    if (running) return;
    onClose?.();
  };

  if (!open) return null;

  return (
    <div
      className="modal-backdrop offline-prep-backdrop"
      role="dialog"
      aria-modal="true"
      onClick={dismissible && !running ? handleClose : undefined}
    >
      <div
        className="glass-panel offline-prep-card uplift-area-card"
        onClick={(e) => e.stopPropagation()}
      >
        {dismissible ? (
          <button
            type="button"
            className="btn btn-icon uplift-area-close"
            onClick={handleClose}
            disabled={running}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        ) : null}

        <div className="offline-prep-icon">
          {error ? (
            <AlertTriangle size={28} style={{ color: 'var(--accent-rose)' }} />
          ) : (
            <MapPin size={28} style={{ color: 'var(--accent-blue)' }} />
          )}
        </div>

        <h2>Download households</h2>
        <p>
          Choose a province and city to keep offline on this device. App files are already separate —
          this step only downloads household records for Uplift.
        </p>

        {loadingMeta ? (
          <p className="offline-prep-wait">
            <Loader2 size={14} className="animate-spin" />
            Checking available households…
          </p>
        ) : meta ? (
          <div className="offline-prep-area">
            <div className="form-group">
              <label className="form-label">Province</label>
              <select
                className="form-select"
                value={province}
                disabled={running}
                onChange={(e) => {
                  const next = e.target.value;
                  setProvince(next);
                  setMunicipality('');
                  void loadCities(next);
                }}
              >
                <option value="">All provinces ({meta.total.toLocaleString()} HH)</option>
                {meta.provinces.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">City / Municipality</label>
              <select
                className="form-select"
                value={municipality}
                disabled={running}
                onChange={(e) => setMunicipality(e.target.value)}
              >
                <option value="">All cities in selection</option>
                {cities.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <p className="offline-prep-area-count">
              {areaCount == null
                ? 'Estimating household count…'
                : `${areaCount.toLocaleString()} household${areaCount === 1 ? '' : 's'} will be downloaded`}
            </p>

            {running && progress ? (
              <>
                <div className="offline-prep-bar-track">
                  <div
                    className="offline-prep-bar-fill"
                    style={{ width: `${Math.min(100, Math.max(0, progress.percent))}%` }}
                  />
                </div>
                <div className="offline-prep-meta">
                  <strong>{progress.percent}%</strong>
                  <span>{progress.current}</span>
                </div>
              </>
            ) : null}

            {error ? <p className="uplift-field-error">{error}</p> : null}

            <button
              type="button"
              className="btn btn-primary"
              style={{ width: '100%' }}
              disabled={running}
              onClick={() => void handleDownload({ province, municipality })}
            >
              {running ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
              <span>{running ? 'Downloading…' : 'Download households'}</span>
            </button>

            {dismissible ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ width: '100%' }}
                disabled={running}
                onClick={handleClose}
              >
                Close
              </button>
            ) : null}
          </div>
        ) : (
          <div className="offline-prep-area">
            {error ? <p className="uplift-field-error">{error}</p> : null}
            {dismissible ? (
              <button type="button" className="btn btn-secondary" style={{ width: '100%' }} onClick={handleClose}>
                Close
              </button>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
}
