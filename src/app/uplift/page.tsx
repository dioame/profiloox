'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  ChevronLeft,
  ChevronRight,
  Download,
  Link2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Upload,
  UserPlus,
  UserRound,
  Wallet,
  X
} from 'lucide-react';
import Notification, { ToastMessage } from '@/components/Notification';
import AddBeneficiaryForm from '@/components/uplift/AddBeneficiaryForm';
import FinancialAddressForm from '@/components/uplift/FinancialAddressForm';
import UpliftExportModal from '@/components/uplift/UpliftExportModal';
import UpliftHouseholdPrepGate from '@/components/uplift/UpliftHouseholdPrepGate';
import {
  getLocalUpliftHousehold,
  getLocalUpliftStats,
  getPendingUpliftUpdates,
  listLocalUpliftMunicipalities,
  listLocalUpliftProvinces,
  saveLocalUpliftHousehold,
  searchLocalUplift
} from '@/db/indexedDB';
import {
  getDownloadedUpliftAreas,
  getStoredEncoderName,
  isUpliftHouseholdsReady,
  setStoredEncoderName
} from '@/lib/offlinePrep';
import { UPLIFT_DISPLAY_FIELDS, UPLIFT_PAGE_SIZE } from '@/constants/uplift';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import {
  financialProvidersLabel,
  hasFinancialAddresses,
  normalizeFinancialList
} from '@/types/uplift';

type AuthRole = 'admin' | 'public' | 'anonymous';
type SyncStatusFilter = 'all' | 'pending' | 'synced' | 'updated';

export default function UpliftPage() {
  const [role, setRole] = useState<AuthRole>('anonymous');
  const [isOnline, setIsOnline] = useState(true);
  const [encoderName, setEncoderName] = useState('');
  const [nameDraft, setNameDraft] = useState('');

  const [q, setQ] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [province, setProvince] = useState('');
  const [hasFinancial, setHasFinancial] = useState<'all' | 'yes' | 'no'>('all');
  const [syncStatus, setSyncStatus] = useState<SyncStatusFilter>('all');
  const [municipalities, setMunicipalities] = useState<string[]>([]);
  const [provinces, setProvinces] = useState<string[]>([]);
  const [householdsReady, setHouseholdsReady] = useState(false);
  const [areaPickerOpen, setAreaPickerOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [addBeneficiaryOpen, setAddBeneficiaryOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [offlineOnly, setOfflineOnly] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [stats, setStats] = useState({ total: 0, pending: 0, synced: 0, updated: 0 });
  const [downloadedAreaCount, setDownloadedAreaCount] = useState(0);

  useEffect(() => {
    setHouseholdsReady(isUpliftHouseholdsReady());
    setDownloadedAreaCount(getDownloadedUpliftAreas().length);
  }, []);

  const [items, setItems] = useState<UpliftHousehold[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  const [selected, setSelected] = useState<UpliftHousehold | null>(null);
  const [editing, setEditing] = useState(false);
  const [editingEntry, setEditingEntry] = useState<UpliftFinancial | null>(null);
  const [saving, setSaving] = useState(false);

  const [importing, setImporting] = useState(false);
  const [creatingLink, setCreatingLink] = useState(false);
  const [linkUrl, setLinkUrl] = useState('');

  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const isAdmin = role === 'admin';

  const addToast = (type: 'success' | 'error' | 'info', message: string) => {
    const id = Date.now().toString();
    setToasts((prev) => [...prev, { id, type, message }]);
    setTimeout(() => setToasts((prev) => prev.filter((t) => t.id !== id)), 4500);
  };

  useEffect(() => {
    const stored = getStoredEncoderName();
    setEncoderName(stored);
    setNameDraft(stored);
    setIsOnline(navigator.onLine);

    fetch('/api/auth/me')
      .then((r) => r.json())
      .then((data) => {
        if (data.role === 'admin') setRole('admin');
        else if (data.role === 'public') setRole('public');
        else setRole('anonymous');
      })
      .catch(() => setRole('anonymous'));

    const on = () => setIsOnline(true);
    const off = () => {
      setIsOnline(false);
      setOfflineOnly(true);
    };
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const refreshStats = useCallback(async () => {
    try {
      // Stats reflect this device's offline pack when Offline only is on.
      const local = await getLocalUpliftStats();
      if (!navigator.onLine || offlineOnly) {
        setStats(local);
        return;
      }
      const res = await fetch('/api/uplift/households?meta=1', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        setStats(local);
        return;
      }
      const withFinancial = Number(data.withFinancial || 0);
      const updated = Math.max(withFinancial, local.updated);
      const pending = local.pending;
      setStats({
        total: Number(data.total || local.total || 0),
        pending,
        synced: Math.max(0, updated - pending),
        updated
      });
    } catch {
      try {
        setStats(await getLocalUpliftStats());
      } catch {
        setStats({ total: 0, pending: 0, synced: 0, updated: 0 });
      }
    }
  }, [offlineOnly]);

  const refreshOfflineAreaOptions = useCallback(async (prov?: string) => {
    try {
      const [provList, muniList] = await Promise.all([
        listLocalUpliftProvinces(),
        listLocalUpliftMunicipalities(prov)
      ]);
      if (provList.length) setProvinces(provList);
      setMunicipalities(muniList);
      return provList.length > 0;
    } catch {
      return false;
    }
  }, []);

  const loadMeta = useCallback(
    async (prov?: string) => {
      if (!navigator.onLine || offlineOnly) {
        const ok = await refreshOfflineAreaOptions(prov);
        if (ok || !navigator.onLine) return;
      }
      try {
        const qs = new URLSearchParams({ meta: '1' });
        if (prov) qs.set('province', prov);
        const res = await fetch(`/api/uplift/households?${qs}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
          if (Array.isArray(data.provinces)) setProvinces(data.provinces);
          if (Array.isArray(data.municipalities)) setMunicipalities(data.municipalities);
        }
      } catch {
        await refreshOfflineAreaOptions(prov);
      }
    },
    [offlineOnly, refreshOfflineAreaOptions]
  );

  const mergeRemoteWithLocal = useCallback(async (remote: UpliftHousehold[]) => {
    return Promise.all(
      remote.map(async (h) => {
        const local = await getLocalUpliftHousehold(h.household_id);
        if (local?.sync_status === 'pending' || local?.sync_status === 'error') {
          return {
            ...h,
            financial: normalizeFinancialList(local.financial?.length ? local.financial : h.financial),
            sync_status: local.sync_status
          };
        }
        const financial = normalizeFinancialList(h.financial);
        return {
          ...h,
          financial,
          sync_status: financial.length ? ('synced' as const) : h.sync_status
        };
      })
    );
  }, []);

  const search = useCallback(
    async (pageNum = 1) => {
      setLoading(true);
      const params = {
        q,
        firstName,
        middleName,
        lastName,
        birthDate,
        municipality,
        province,
        hasFinancial,
        syncStatus,
        page: pageNum,
        pageSize: UPLIFT_PAGE_SIZE
      };

      // Offline only / offline network: table uses this device's downloaded pack.
      const useLocalOnly = !navigator.onLine || offlineOnly || syncStatus === 'pending';

      try {
        if (!useLocalOnly) {
          const qs = new URLSearchParams();
          Object.entries(params).forEach(([k, v]) => {
            if (k === 'syncStatus') return;
            if (v != null && String(v).trim() !== '' && v !== 'all') qs.set(k, String(v));
          });
          if (syncStatus === 'updated' || syncStatus === 'synced') {
            qs.set('hasFinancial', 'yes');
          }
          qs.set('page', String(pageNum));
          qs.set('pageSize', String(UPLIFT_PAGE_SIZE));

          const res = await fetch(`/api/uplift/households?${qs}`, { cache: 'no-store' });
          const data = await res.json();
          if (!res.ok || !data.success) throw new Error(data.error || 'Search failed.');

          let merged = await mergeRemoteWithLocal((data.items || []) as UpliftHousehold[]);
          if (syncStatus === 'synced') {
            merged = merged.filter(
              (h) => h.sync_status !== 'pending' && h.sync_status !== 'error'
            );
          }
          setItems(merged);
          setTotal(data.total || 0);
          setPage(data.page || pageNum);
          setTotalPages(data.totalPages || 1);
        } else {
          const data = await searchLocalUplift(params);
          setItems(data.items);
          setTotal(data.total);
          setPage(data.page);
          setTotalPages(data.totalPages);
        }
      } catch (err: any) {
        try {
          const data = await searchLocalUplift(params);
          setItems(data.items);
          setTotal(data.total);
          setPage(data.page);
          setTotalPages(data.totalPages);
          if (navigator.onLine) {
            addToast('info', 'Showing offline cache (server unavailable).');
          }
        } catch {
          addToast('error', err?.message || 'Could not search households.');
          setItems([]);
          setTotal(0);
        }
      } finally {
        setLoading(false);
        void refreshStats();
      }
    },
    [
      q,
      firstName,
      middleName,
      lastName,
      birthDate,
      municipality,
      province,
      hasFinancial,
      syncStatus,
      offlineOnly,
      refreshStats,
      mergeRemoteWithLocal
    ]
  );

  useEffect(() => {
    loadMeta();
    search(1);
    void refreshStats();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    // Re-run list when status chips / offline-only change
    if (!householdsReady) return;
    void search(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [syncStatus, offlineOnly]);

  useEffect(() => {
    void loadMeta(province || undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [offlineOnly, isOnline]);

  const syncPending = useCallback(async () => {
    if (!navigator.onLine) return 0;
    const pending = await getPendingUpliftUpdates();
    let ok = 0;
    for (const h of pending) {
      const list = normalizeFinancialList(h.financial);
      const isManual = String(h.import_batch || '').startsWith('manual');
      try {
        if (isManual) {
          const createRes = await fetch('/api/uplift/households', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              household_id: h.household_id,
              first_name: h.first_name,
              middle_name: h.middle_name,
              last_name: h.last_name,
              suffix: h.suffix,
              birth_date: h.birth_date,
              barangay: h.barangay,
              city_municipality: h.city_municipality,
              province: h.province,
              other_address: h.other_address,
              encoded_by: h.encoded_by,
              status: h.status || 'WALK-IN',
              import_batch: 'manual'
            })
          });
          const createData = await createRes.json().catch(() => ({}));
          // 409 = already on server — continue to financial patch if needed
          if (!createRes.ok && createRes.status !== 409) {
            continue;
          }
          if (list.length) {
            const patchRes = await fetch(
              `/api/uplift/households/${encodeURIComponent(h.household_id)}`,
              {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ financial: list })
              }
            );
            const patchData = await patchRes.json();
            if (patchRes.ok && patchData.success && patchData.data) {
              await saveLocalUpliftHousehold({
                ...patchData.data,
                financial: normalizeFinancialList(patchData.data.financial),
                sync_status: 'synced'
              });
              ok += 1;
              continue;
            }
          }
          const base =
            createRes.ok && createData.data
              ? (createData.data as UpliftHousehold)
              : { ...h, import_batch: 'manual' };
          await saveLocalUpliftHousehold({
            ...base,
            financial: list,
            sync_status: 'synced'
          });
          ok += 1;
          continue;
        }

        if (!list.length) continue;
        const res = await fetch(`/api/uplift/households/${encodeURIComponent(h.household_id)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ financial: list })
        });
        const data = await res.json();
        if (res.ok && data.success && data.data) {
          await saveLocalUpliftHousehold({
            ...data.data,
            financial: normalizeFinancialList(data.data.financial),
            sync_status: 'synced'
          });
          ok += 1;
        }
      } catch {
        /* retry later */
      }
    }
    await refreshStats();
    return ok;
  }, [refreshStats]);

  useEffect(() => {
    if (isOnline) void syncPending();
  }, [isOnline, syncPending]);

  const handleManualSync = async () => {
    if (!isOnline) {
      addToast('error', 'Connect to the internet to sync.');
      return;
    }
    setSyncing(true);
    try {
      const n = await syncPending();
      addToast(
        'success',
        n > 0 ? `Synced ${n} pending update${n === 1 ? '' : 's'}.` : 'Nothing pending to sync.'
      );
      await search(page);
    } catch (err: any) {
      addToast('error', err?.message || 'Sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  const openHousehold = async (h: UpliftHousehold, opts?: { edit?: boolean }) => {
    let full = h;
    if (navigator.onLine) {
      try {
        const res = await fetch(`/api/uplift/households/${encodeURIComponent(h.household_id)}`, {
          cache: 'no-store'
        });
        const data = await res.json();
        if (data.success && data.data) full = data.data;
      } catch {
        const local = await getLocalUpliftHousehold(h.household_id);
        if (local) full = local;
      }
    } else {
      const local = await getLocalUpliftHousehold(h.household_id);
      if (local) full = local;
    }
    setSelected({ ...full, financial: normalizeFinancialList(full.financial) });
    setEditing(Boolean(opts?.edit));
    setEditingEntry(null);
  };

  const openFinancialUpdate = async (h: UpliftHousehold) => {
    if (!encoderName && !isAdmin) {
      addToast('error', 'Encoder name is required.');
      return;
    }
    await openHousehold(h, { edit: true });
  };

  const saveEncoderName = () => {
    const name = nameDraft.trim();
    if (!name) {
      addToast('error', 'Enter your full name.');
      return;
    }
    setStoredEncoderName(name);
    setEncoderName(name);
    addToast('success', 'Encoder name saved.');
  };

  const handleImport = async (file: File | null) => {
    if (!file || !isAdmin) return;
    if (!isOnline) {
      addToast('error', 'Connect to the internet to import Excel.');
      return;
    }
    setImporting(true);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch('/api/uplift/households', { method: 'POST', body: form });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Import failed.');
      addToast('success', data.message || 'Import complete.');
      await loadMeta();
      await search(1);
      await refreshStats();
    } catch (err: any) {
      addToast('error', err?.message || 'Import failed.');
    } finally {
      setImporting(false);
    }
  };

  const handleExport = () => {
    setExportOpen(true);
  };

  const handleExportOne = async (h: UpliftHousehold) => {
    try {
      if (navigator.onLine) {
        const res = await fetch(`/api/uplift/export?id=${encodeURIComponent(h.household_id)}`);
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || 'Export failed.');
        }
        const blob = await res.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `uplift_${h.household_id.replace(/[^\w-]+/g, '_')}.xlsx`;
        a.click();
        URL.revokeObjectURL(url);
      } else {
        addToast('error', 'Connect to the internet to export Excel.');
        return;
      }
      addToast('success', 'Household export downloaded.');
    } catch (err: any) {
      addToast('error', err?.message || 'Export failed.');
    }
  };

  const handleGenerateLink = async () => {
    if (!isAdmin) return;
    setCreatingLink(true);
    try {
      const res = await fetch('/api/public-links', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          label: 'Uplift financial address',
          expiryMode: 'none',
          scopes: ['uplift']
        })
      });
      const data = await res.json();
      if (!res.ok || !data.success) throw new Error(data.error || 'Could not create link.');
      const origin = window.location.origin;
      const url = data.link?.token
        ? `${origin}/access/${data.link.token}`
        : data.link?.url || '';
      setLinkUrl(url);
      try {
        await navigator.clipboard.writeText(url);
        addToast('success', 'Public link created and copied.');
      } catch {
        addToast('success', 'Public link created.');
      }
    } catch (err: any) {
      addToast('error', err?.message || 'Could not create link.');
    } finally {
      setCreatingLink(false);
    }
  };

  const handleSaveFinancial = async (entry: UpliftFinancial) => {
    if (!selected) return;
    setSaving(true);
    try {
      const current = normalizeFinancialList(selected.financial);
      const idx = current.findIndex((f) => f.id && f.id === entry.id);
      const nextList =
        idx >= 0 ? current.map((f, i) => (i === idx ? entry : f)) : [...current, entry];

      if (navigator.onLine) {
        const res = await fetch(
          `/api/uplift/households/${encodeURIComponent(selected.household_id)}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ financial: nextList })
          }
        );
        const data = await res.json();
        if (!res.ok || !data.success) throw new Error(data.error || 'Save failed.');
        const updated = {
          ...(data.data as UpliftHousehold),
          financial: normalizeFinancialList((data.data as UpliftHousehold).financial)
        };
        await saveLocalUpliftHousehold({ ...updated, sync_status: 'synced' });
        setSelected(updated);
        setItems((prev) =>
          prev.map((h) => (h.household_id === updated.household_id ? updated : h))
        );
        addToast('success', idx >= 0 ? 'Bank updated.' : 'Bank added.');
        void refreshStats();
      } else {
        const updated: UpliftHousehold = {
          ...selected,
          financial: nextList,
          updated_at: new Date().toISOString(),
          sync_status: 'pending'
        };
        await saveLocalUpliftHousehold(updated);
        setSelected(updated);
        setItems((prev) =>
          prev.map((h) => (h.household_id === updated.household_id ? updated : h))
        );
        addToast('success', 'Saved offline — will sync when online.');
        void refreshStats();
      }
      setEditing(false);
      setEditingEntry(null);
    } catch (err: any) {
      addToast('error', err?.message || 'Could not save financial address.');
      throw err;
    } finally {
      setSaving(false);
    }
  };

  const activeFilterCount = [
    q,
    firstName,
    middleName,
    lastName,
    birthDate,
    province,
    municipality,
    hasFinancial !== 'all' ? hasFinancial : '',
    syncStatus !== 'all' ? syncStatus : '',
    offlineOnly ? 'offline' : ''
  ].filter((v) => String(v || '').trim() !== '').length;

  const clearFiltersAndSearch = async () => {
    setQ('');
    setFirstName('');
    setMiddleName('');
    setLastName('');
    setBirthDate('');
    setMunicipality('');
    setProvince('');
    setHasFinancial('all');
    setSyncStatus('all');
    setLoading(true);
    try {
      const empty = {
        q: '',
        firstName: '',
        middleName: '',
        lastName: '',
        birthDate: '',
        municipality: '',
        province: '',
        hasFinancial: 'all' as const,
        syncStatus: 'all' as const,
        page: 1,
        pageSize: UPLIFT_PAGE_SIZE
      };
      if (navigator.onLine) {
        await loadMeta();
        const qs = new URLSearchParams({ page: '1', pageSize: String(UPLIFT_PAGE_SIZE) });
        const res = await fetch(`/api/uplift/households?${qs}`, { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
          setItems(data.items || []);
          setTotal(data.total || 0);
          setPage(1);
          setTotalPages(data.totalPages || 1);
        }
      } else {
        const data = await searchLocalUplift(empty);
        setItems(data.items);
        setTotal(data.total);
        setPage(1);
        setTotalPages(data.totalPages);
      }
    } finally {
      setLoading(false);
      void refreshStats();
    }
  };

  const runSearchFromModal = async () => {
    await search(1);
    setSearchOpen(false);
  };

  // Encoder must set name first (for public / shared access)
  if (role === 'public' && !encoderName) {
    return (
      <div>
        <Notification toasts={toasts} onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))} />
        <div className="glass-panel panel page-wrap" style={{ maxWidth: 480, margin: '2rem auto' }}>
          <h1 className="page-title" style={{ fontSize: '1.25rem' }}>
            Enter your name
          </h1>
          <p className="page-subtitle" style={{ marginBottom: '1rem' }}>
            Encoders must identify themselves before updating financial addresses.
          </p>
          <div className="form-group">
            <label className="form-label">Full name</label>
            <input
              className="form-input"
              value={nameDraft}
              onChange={(e) => setNameDraft(e.target.value)}
              placeholder="e.g. Juan Dela Cruz"
            />
          </div>
          <button className="btn btn-primary" style={{ marginTop: '1rem' }} onClick={saveEncoderName}>
            Continue
          </button>
        </div>
      </div>
    );
  }

  if (!householdsReady) {
    return (
      <div>
        <Notification
          toasts={toasts}
          onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))}
        />
        <div className="glass-panel panel page-wrap" style={{ maxWidth: 520, margin: '2rem auto' }}>
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center' }}>
            Download household data for your area to continue on Uplift.
          </p>
        </div>
        <UpliftHouseholdPrepGate
          open
          onReady={() => {
            setHouseholdsReady(true);
            setDownloadedAreaCount(getDownloadedUpliftAreas().length);
            void loadMeta();
            void search(1);
          }}
        />
      </div>
    );
  }

  return (
    <div className="uplift-page">
      <Notification
        toasts={toasts}
        onDismiss={(id) => setToasts((t) => t.filter((x) => x.id !== id))}
      />

      <div className="glass-panel page-header uplift-page-header">
        <div>
          <h1 className="page-title">
            <Wallet size={22} style={{ marginRight: 8, verticalAlign: 'middle' }} />
            Uplift Pay
          </h1>
          <p className="page-subtitle">
            Search households, review imported details (read-only), and update financial addresses.
            {!isOnline && ' · Working offline'}
          </p>
        </div>
        <div className="toolbar uplift-toolbar" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
          {isAdmin && (
            <>
              <label className="btn btn-secondary" style={{ cursor: importing ? 'wait' : 'pointer' }}>
                {importing ? <Loader2 size={16} className="spin" /> : <Upload size={16} />}
                <span className="uplift-btn-label">{importing ? 'Importing…' : 'Import Excel'}</span>
                <input
                  type="file"
                  accept=".xlsx,.xls"
                  hidden
                  disabled={importing || !isOnline}
                  onChange={(e) => {
                    void handleImport(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
              </label>
              <button className="btn btn-secondary" onClick={() => handleExport()}>
                <Download size={16} />
                <span className="uplift-btn-label">Export</span>
              </button>
              <button
                className="btn btn-primary"
                onClick={handleGenerateLink}
                disabled={creatingLink}
              >
                {creatingLink ? <Loader2 size={16} className="spin" /> : <Link2 size={16} />}
                <span className="uplift-btn-label">Generate link</span>
              </button>
            </>
          )}
        </div>
      </div>

      {linkUrl && (
        <div className="glass-panel panel uplift-link-banner">
          <strong>Public encoder link:</strong>
          <code>{linkUrl}</code>
          <button
            className="btn btn-secondary"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(linkUrl);
                addToast('success', 'Copied.');
              } catch {
                addToast('error', 'Could not copy.');
              }
            }}
          >
            Copy
          </button>
        </div>
      )}

      {(isAdmin || role === 'public') ? (
        <div className="uplift-status-bar glass-panel panel">
          <div className="uplift-encoder-line">
            <UserRound size={14} />
            <span>
              Encoder:{' '}
              <strong>{encoderName || (isAdmin ? 'Admin' : '—')}</strong>
            </span>
            {!isOnline ? <span className="uplift-offline-pill">Offline</span> : null}
          </div>
          <div className="uplift-stat-chips">
            <button
              type="button"
              className={`uplift-stat-chip pending ${syncStatus === 'pending' ? 'active' : ''}`}
              onClick={() => {
                const next = syncStatus === 'pending' ? 'all' : 'pending';
                setSyncStatus(next);
              }}
              title="Filter pending (not yet synced)"
            >
              Pending <strong>{stats.pending}</strong>
            </button>
            <button
              type="button"
              className={`uplift-stat-chip synced ${syncStatus === 'synced' ? 'active' : ''}`}
              onClick={() => {
                const next = syncStatus === 'synced' ? 'all' : 'synced';
                setSyncStatus(next);
              }}
              title="Has FSP and already synced"
            >
              Synced <strong>{stats.synced}</strong>
            </button>
            <button
              type="button"
              className={`uplift-stat-chip updated ${syncStatus === 'updated' ? 'active' : ''}`}
              onClick={() => {
                const next = syncStatus === 'updated' ? 'all' : 'updated';
                setSyncStatus(next);
              }}
              title="Households with a financial address (FSP)"
            >
              Updated <strong>{stats.updated}</strong>
            </button>
            <button
              type="button"
              className="btn btn-secondary uplift-sync-btn"
              disabled={!isOnline}
              title="Export Excel (all, or by province/municipality)"
              onClick={() => handleExport()}
            >
              <Download size={14} />
              Export
            </button>
            <button
              type="button"
              className="btn btn-secondary uplift-sync-btn"
              disabled={!isOnline || syncing || stats.pending === 0}
              onClick={() => void handleManualSync()}
            >
              {syncing ? <Loader2 size={14} className="spin" /> : <RefreshCw size={14} />}
              Sync{stats.pending > 0 ? ` (${stats.pending})` : ''}
            </button>
          </div>
        </div>
      ) : null}

      <div className="glass-panel panel">
        <div className="uplift-list-toolbar">
          <div className="uplift-result-meta" style={{ marginBottom: 0 }}>
            {loading ? 'Searching…' : `${total.toLocaleString()} household${total === 1 ? '' : 's'}`}
            {totalPages > 1 && ` · Page ${page} of ${totalPages}`}
            {activeFilterCount > 0 && ` · ${activeFilterCount} filter${activeFilterCount === 1 ? '' : 's'}`}
          </div>
          <div className="uplift-list-actions">
            <button
              type="button"
              className="btn btn-secondary"
              title="Register a walk-in not on the masterlist"
              onClick={() => {
                if (!encoderName && !isAdmin) {
                  addToast('error', 'Encoder name is required.');
                  return;
                }
                setAddBeneficiaryOpen(true);
              }}
            >
              <UserPlus size={16} />
              <span className="uplift-btn-label">Add beneficiary</span>
            </button>
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => setSearchOpen(true)}
            >
              <Search size={16} />
              Quick search
              {activeFilterCount > 0 ? (
                <span className="uplift-filter-badge">{activeFilterCount}</span>
              ) : null}
            </button>
            <button
              type="button"
              className="btn btn-secondary"
              title="Add another municipality to this device (keeps existing downloads)"
              disabled={!isOnline}
              onClick={() => setAreaPickerOpen(true)}
            >
              <MapPin size={16} />
              <span className="uplift-btn-label">
                Area{downloadedAreaCount > 0 ? ` (${downloadedAreaCount})` : ''}
              </span>
            </button>
          </div>
        </div>

        <div className="uplift-active-filters">
          <button
            type="button"
            className={`uplift-chip uplift-chip-offline ${offlineOnly ? 'active' : ''}`}
            onClick={() => setOfflineOnly((v) => !v)}
            title={
              offlineOnly
                ? 'Showing only households downloaded on this device'
                : 'Tap to show only offline downloaded households'
            }
          >
            Offline only
          </button>
          {q ? <span className="uplift-chip">Search: {q}</span> : null}
          {firstName ? <span className="uplift-chip">FN: {firstName}</span> : null}
          {middleName ? <span className="uplift-chip">MN: {middleName}</span> : null}
          {lastName ? <span className="uplift-chip">LN: {lastName}</span> : null}
          {birthDate ? <span className="uplift-chip">DOB: {birthDate}</span> : null}
          {province ? <span className="uplift-chip">{province}</span> : null}
          {municipality ? <span className="uplift-chip">{municipality}</span> : null}
          {hasFinancial !== 'all' ? (
            <span className="uplift-chip">
              {hasFinancial === 'yes' ? 'Has FSP' : 'No FSP'}
            </span>
          ) : null}
          {syncStatus !== 'all' ? (
            <span className="uplift-chip">
              {syncStatus === 'pending'
                ? 'Pending sync'
                : syncStatus === 'synced'
                  ? 'Synced'
                  : 'Updated'}
            </span>
          ) : null}
          {activeFilterCount > (offlineOnly ? 1 : 0) ? (
            <button
              type="button"
              className="uplift-chip-clear"
              onClick={() => void clearFiltersAndSearch()}
            >
              Clear filters
            </button>
          ) : null}
        </div>

        <div className="table-responsive uplift-table-desktop">
          <table className="data-table">
            <thead>
              <tr>
                <th>HHID</th>
                <th>Name</th>
                <th>Birth date</th>
                <th>Barangay</th>
                <th>Municipality</th>
                <th>Financial</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {!loading && items.length === 0 && (
                <tr>
                  <td colSpan={7} style={{ textAlign: 'center', color: 'var(--text-secondary)' }}>
                    No households found. {isAdmin ? 'Import an Excel file to get started.' : ''}
                  </td>
                </tr>
              )}
              {items.map((h) => (
                <tr key={h.household_id}>
                  <td>
                    <code>{h.household_id}</code>
                  </td>
                  <td>
                    {[h.last_name, h.first_name, h.middle_name, h.suffix].filter(Boolean).join(', ')}
                  </td>
                  <td>{h.birth_date}</td>
                  <td>{h.barangay}</td>
                  <td>{h.city_municipality}</td>
                  <td>
                    {h.sync_status === 'pending' || h.sync_status === 'error' ? (
                      <span className="uplift-sync-tag pending">Pending</span>
                    ) : hasFinancialAddresses(h) ? (
                      <span className="badge-online">{financialProvidersLabel(h.financial)}</span>
                    ) : (
                      <span style={{ color: 'var(--text-secondary)' }}>—</span>
                    )}
                  </td>
                  <td>
                    <div className="uplift-row-actions">
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => void openHousehold(h)}
                      >
                        Open
                      </button>
                      <button
                        type="button"
                        className="btn btn-primary"
                        title="Update financial address"
                        onClick={() => void openFinancialUpdate(h)}
                      >
                        <Wallet size={16} />
                        Update
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="uplift-card-list">
          {!loading && items.length === 0 && (
            <p className="uplift-empty">
              No households found. {isAdmin ? 'Import an Excel file to get started.' : ''}
            </p>
          )}
          {items.map((h) => (
            <div key={h.household_id} className="uplift-hh-card">
              <button
                type="button"
                className="uplift-hh-card-main"
                onClick={() => void openHousehold(h)}
              >
                <div className="uplift-hh-card-top">
                  <strong>
                    {[h.last_name, h.first_name, h.middle_name, h.suffix].filter(Boolean).join(', ')}
                  </strong>
                </div>
                {h.sync_status === 'pending' || h.sync_status === 'error' ? (
                  <span className="uplift-sync-tag pending">Pending</span>
                ) : hasFinancialAddresses(h) ? (
                  <span className="badge-online uplift-hh-badge">
                    {financialProvidersLabel(h.financial)}
                  </span>
                ) : (
                  <span className="uplift-hh-pending">No FSP</span>
                )}
                <div className="uplift-hh-card-meta">
                  <span>{h.birth_date || '—'}</span>
                  <span>{h.barangay || '—'}</span>
                  <span>{h.city_municipality || '—'}</span>
                </div>
                <code className="uplift-hh-id">{h.household_id}</code>
              </button>
              <div className="uplift-hh-card-actions">
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => void openHousehold(h)}
                >
                  Open
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => void openFinancialUpdate(h)}
                >
                  <Wallet size={16} />
                  Update
                </button>
              </div>
            </div>
          ))}
        </div>

        {totalPages > 1 && (
          <div className="uplift-pagination">
            <button
              className="btn btn-secondary"
              disabled={page <= 1 || loading}
              onClick={() => search(page - 1)}
            >
              <ChevronLeft size={16} />
              Prev
            </button>
            <span>
              Page {page} / {totalPages}
            </span>
            <button
              className="btn btn-secondary"
              disabled={page >= totalPages || loading}
              onClick={() => search(page + 1)}
            >
              Next
              <ChevronRight size={16} />
            </button>
          </div>
        )}
      </div>

      {searchOpen && (
        <div
          className="modal-backdrop uplift-modal-backdrop uplift-search-backdrop"
          onClick={() => setSearchOpen(false)}
        >
          <div
            className="uplift-detail-modal uplift-search-modal"
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Quick search"
          >
            <div className="uplift-detail-header">
              <div>
                <h2>Quick search</h2>
                <p>Find households by name, birth date, or area</p>
              </div>
              <button
                className="btn btn-icon uplift-modal-close"
                onClick={() => setSearchOpen(false)}
                aria-label="Close search"
              >
                <X size={18} />
              </button>
            </div>

            <div className="form-grid uplift-search-grid">
              <div className="form-group" style={{ gridColumn: 'span 12' }}>
                <label className="form-label">Quick search</label>
                <input
                  className="form-input uplift-touch-input"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Name, HHID, or birth date"
                  autoFocus
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void runSearchFromModal();
                  }}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">First name</label>
                <input
                  className="form-input uplift-touch-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">Middle name</label>
                <input
                  className="form-input uplift-touch-input"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">Last name</label>
                <input
                  className="form-input uplift-touch-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">Birth date</label>
                <input
                  type="date"
                  className="form-input uplift-touch-input"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">Financial address</label>
                <select
                  className="form-select uplift-touch-input"
                  value={hasFinancial}
                  onChange={(e) => setHasFinancial(e.target.value as 'all' | 'yes' | 'no')}
                >
                  <option value="all">All</option>
                  <option value="yes">Updated</option>
                  <option value="no">Not yet</option>
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">Sync status</label>
                <select
                  className="form-select uplift-touch-input"
                  value={syncStatus}
                  onChange={(e) => setSyncStatus(e.target.value as SyncStatusFilter)}
                >
                  <option value="all">All</option>
                  <option value="pending">Pending (not synced)</option>
                  <option value="synced">Synced online</option>
                  <option value="updated">Updated (has FSP)</option>
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">
                  Province{!isOnline || offlineOnly ? ' (offline pack)' : ''}
                </label>
                <select
                  className="form-select uplift-touch-input"
                  value={province}
                  onChange={(e) => {
                    const next = e.target.value;
                    setProvince(next);
                    setMunicipality('');
                    void loadMeta(next);
                  }}
                >
                  <option value="">All</option>
                  {provinces.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">
                  Municipality{!isOnline || offlineOnly ? ' (offline pack)' : ''}
                </label>
                <select
                  className="form-select uplift-touch-input"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                >
                  <option value="">All</option>
                  {municipalities.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 12' }}>
                <label className="uplift-certify" style={{ marginTop: 0 }}>
                  <input
                    type="checkbox"
                    checked={offlineOnly}
                    onChange={(e) => setOfflineOnly(e.target.checked)}
                  />
                  <span>Offline only — show households downloaded on this device</span>
                </label>
              </div>
            </div>

            <div className="uplift-form-footer uplift-form-footer-sticky">
              <button
                type="button"
                className="btn btn-secondary"
                onClick={async () => {
                  await clearFiltersAndSearch();
                  setSearchOpen(false);
                }}
              >
                Clear
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={loading}
                onClick={() => void runSearchFromModal()}
              >
                <Search size={16} />
                {loading ? 'Searching…' : 'Search'}
              </button>
            </div>
          </div>
        </div>
      )}

      {selected && (
        <div
          className={`modal-backdrop uplift-modal-backdrop ${editing ? 'is-editing' : ''}`}
          onClick={() => {
            if (!saving) {
              setSelected(null);
              setEditing(false);
              setEditingEntry(null);
            }
          }}
        >
          <div
            className={`uplift-detail-modal ${editing ? 'is-editing' : ''}`}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="uplift-detail-header">
              <div>
                <h2>
                  {[selected.first_name, selected.middle_name, selected.last_name, selected.suffix]
                    .filter(Boolean)
                    .join(' ')}
                </h2>
                <p>
                  <code>{selected.household_id}</code>
                </p>
              </div>
              <button
                className="btn btn-icon uplift-modal-close"
                onClick={() => {
                  if (!saving) {
                    setSelected(null);
                    setEditing(false);
                    setEditingEntry(null);
                  }
                }}
                aria-label="Close"
              >
                <X size={18} />
              </button>
            </div>

            {!editing ? (
              <>
                <h3 className="uplift-section-title">Household information</h3>
                <p className="uplift-section-sub">Read-only · imported from UpliftPay sheet</p>
                <div className="detail-grid">
                  {UPLIFT_DISPLAY_FIELDS.map(({ key, label }) => (
                    <div key={key} className="detail-item">
                      <span className="detail-label">{label}</span>
                      <span className="detail-value">{String(selected[key] || '—')}</span>
                    </div>
                  ))}
                </div>

                <h3 className="uplift-section-title" style={{ marginTop: '1.25rem' }}>
                  Financial addresses
                </h3>
                {hasFinancialAddresses(selected) ? (
                  <div className="uplift-bank-list">
                    {normalizeFinancialList(selected.financial).map((f) => (
                      <div key={f.id || `${f.provider}-${f.account_number}`} className="uplift-bank-card">
                        <div className="detail-grid">
                          <div className="detail-item">
                            <span className="detail-label">PCN</span>
                            <span className="detail-value">{f.pcn || '—'}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Provider</span>
                            <span className="detail-value">{f.provider}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Account number</span>
                            <span className="detail-value">{f.account_number}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Account name</span>
                            <span className="detail-value">{f.account_name}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Representative</span>
                            <span className="detail-value">{f.is_representative ? 'Yes' : 'No'}</span>
                          </div>
                          {f.is_representative ? (
                            <>
                              <div className="detail-item">
                                <span className="detail-label">Mobile number</span>
                                <span className="detail-value">{f.representative_mobile || '—'}</span>
                              </div>
                              <div className="detail-item">
                                <span className="detail-label">Relationship</span>
                                <span className="detail-value">
                                  {f.representative_relationship || '—'}
                                </span>
                              </div>
                            </>
                          ) : null}
                          <div className="detail-item">
                            <span className="detail-label">Remarks</span>
                            <span className="detail-value">{f.remarks || '—'}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Updated by</span>
                            <span className="detail-value">{f.updated_by || '—'}</span>
                          </div>
                          <div className="detail-item">
                            <span className="detail-label">Updated at</span>
                            <span className="detail-value">
                              {f.updated_at ? new Date(f.updated_at).toLocaleString() : '—'}
                            </span>
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={() => {
                            if (!encoderName && !isAdmin) {
                              addToast('error', 'Encoder name is required.');
                              return;
                            }
                            setEditingEntry(f);
                            setEditing(true);
                          }}
                        >
                          Edit bank
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p style={{ color: 'var(--text-secondary)' }}>No financial address yet.</p>
                )}

                <div className="uplift-form-footer uplift-form-footer-sticky">
                  <button className="btn btn-secondary" onClick={() => handleExportOne(selected)}>
                    <Download size={16} />
                    <span className="uplift-btn-label">Export</span>
                  </button>
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      if (!encoderName && !isAdmin) {
                        addToast('error', 'Encoder name is required.');
                        return;
                      }
                      setEditingEntry(null);
                      setEditing(true);
                    }}
                  >
                    Add bank
                  </button>
                </div>
              </>
            ) : (
              <FinancialAddressForm
                household={selected}
                encoderName={encoderName || (isAdmin ? 'Admin' : '')}
                saving={saving}
                editingEntry={editingEntry}
                onCancel={() => {
                  setEditing(false);
                  setEditingEntry(null);
                }}
                onSubmit={handleSaveFinancial}
              />
            )}
          </div>
        </div>
      )}

      <UpliftHouseholdPrepGate
        open={areaPickerOpen}
        dismissible
        onClose={() => setAreaPickerOpen(false)}
        onReady={() => {
          setAreaPickerOpen(false);
          setHouseholdsReady(true);
          setDownloadedAreaCount(getDownloadedUpliftAreas().length);
          void loadMeta();
          void search(1);
          void refreshStats();
        }}
      />

      <UpliftExportModal
        open={exportOpen}
        isOnline={isOnline}
        onlyWithFinancial={
          syncStatus === 'updated' || syncStatus === 'synced' || hasFinancial === 'yes'
        }
        onClose={() => setExportOpen(false)}
        onToast={addToast}
      />

      <AddBeneficiaryForm
        open={addBeneficiaryOpen}
        encoderName={encoderName || (isAdmin ? 'Admin' : '')}
        isOnline={isOnline}
        onClose={() => setAddBeneficiaryOpen(false)}
        onCreated={(created) => {
          setAddBeneficiaryOpen(false);
          addToast(
            'success',
            `Added ${[created.first_name, created.last_name].filter(Boolean).join(' ')} with financial address.`
          );
          void refreshStats();
          void search(1);
          void openHousehold(created);
        }}
      />
    </div>
  );
}
