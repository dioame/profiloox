'use client';

import React, { useEffect, useState } from 'react';
import { DownloadCloud, Loader2, MapPin, AlertTriangle, X } from 'lucide-react';
import {
  downloadUpliftAreaPack,
  getDownloadedUpliftAreas,
  isUpliftHouseholdsReady,
  isUpliftMunicipalityDownloaded,
  OfflinePrepProgress,
  UpliftAreaFilter,
  UpliftDownloadedArea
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
 * New municipalities are appended; already-downloaded municipalities cannot be fetched again.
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
  const [downloaded, setDownloaded] = useState<UpliftDownloadedArea[]>([]);
  const [areaCount, setAreaCount] = useState<number | null>(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState<OfflinePrepProgress | null>(null);
  const [error, setError] = useState('');

  const alreadyDownloaded = isUpliftMunicipalityDownloaded({ province, municipality });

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
    if (!city.trim()) {
      setAreaCount(null);
      return;
    }
    try {
      const qs = new URLSearchParams({ page: '1', pageSize: '1' });
      if (prov) qs.set('province', prov);
      qs.set('municipality', city);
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

    setDownloaded(getDownloadedUpliftAreas());
    setProvince('');
    setMunicipality('');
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
    if (!upliftArea.municipality.trim()) {
      setError('Select a city / municipality.');
      return;
    }
    if (isUpliftMunicipalityDownloaded(upliftArea)) {
      setError('This municipality is already downloaded. Pick a different one.');
      return;
    }
    setError('');
    setRunning(true);
    setProgress({ total: 1, done: 0, current: 'Starting…', percent: 0 });
    try {
      await downloadUpliftAreaPack(upliftArea, (p) => setProgress(p));
      setDownloaded(getDownloadedUpliftAreas());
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

  const availableCities = cities.filter(
    (c) => !isUpliftMunicipalityDownloaded({ province, municipality: c })
  );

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

        <h2>{downloaded.length ? 'Add municipality' : 'Download households'}</h2>
        <p>
          {downloaded.length
            ? 'Download another city without replacing data already on this device. Municipalities you already have cannot be downloaded again.'
            : 'Choose a province and city to keep offline on this device. You can add more municipalities later.'}
        </p>

        {downloaded.length > 0 ? (
          <div className="uplift-downloaded-list">
            <strong>Already on this device</strong>
            <ul>
              {downloaded.map((a) => (
                <li key={`${a.province}::${a.municipality}`}>
                  {[a.municipality, a.province].filter(Boolean).join(', ')}
                  {a.count > 0 ? ` · ${a.count.toLocaleString()} HH` : ''}
                </li>
              ))}
            </ul>
          </div>
        ) : null}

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
                <option value="">Select province…</option>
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
                disabled={running || !province}
                onChange={(e) => setMunicipality(e.target.value)}
              >
                <option value="">Select city…</option>
                {cities.map((c) => {
                  const taken = isUpliftMunicipalityDownloaded({ province, municipality: c });
                  return (
                    <option key={c} value={c} disabled={taken}>
                      {c}
                      {taken ? ' (already downloaded)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>
            <p className="offline-prep-area-count">
              {!municipality.trim()
                ? 'Select a city to estimate household count'
                : alreadyDownloaded
                  ? 'Already downloaded — choose a different city'
                  : areaCount == null
                    ? 'Estimating household count…'
                    : `${areaCount.toLocaleString()} household${areaCount === 1 ? '' : 's'} will be added`}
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
              disabled={
                running ||
                !municipality.trim() ||
                alreadyDownloaded ||
                availableCities.length === 0
              }
              onClick={() => void handleDownload({ province, municipality })}
            >
              {running ? <Loader2 size={14} className="animate-spin" /> : <DownloadCloud size={14} />}
              <span>
                {running
                  ? 'Downloading…'
                  : downloaded.length
                    ? 'Add municipality'
                    : 'Download households'}
              </span>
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
