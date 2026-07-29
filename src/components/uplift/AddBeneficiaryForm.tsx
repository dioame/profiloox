'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Info, Loader2, UserPlus, X } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { UPLIFT_PROVIDER_OPTIONS, UPLIFT_RELATIONSHIP_OPTIONS } from '@/constants/uplift';
import { getDownloadedUpliftAreas, getStoredUpliftArea } from '@/lib/offlinePrep';
import {
  listLocalUpliftMunicipalities,
  listLocalUpliftProvinces
} from '@/db/indexedDB';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import { EMPTY_FINANCIAL, newFinancialId } from '@/types/uplift';

type Props = {
  open: boolean;
  encoderName: string;
  isOnline: boolean;
  onClose: () => void;
  onCreated: (household: UpliftHousehold) => void;
};

function trimValue(value: string | null | undefined): string {
  return String(value ?? '').trim();
}

export default function AddBeneficiaryForm({
  open,
  encoderName,
  isOnline,
  onClose,
  onCreated
}: Props) {
  const [householdId, setHouseholdId] = useState('');
  const [firstName, setFirstName] = useState('');
  const [middleName, setMiddleName] = useState('');
  const [lastName, setLastName] = useState('');
  const [suffix, setSuffix] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [barangay, setBarangay] = useState('');
  const [province, setProvince] = useState('');
  const [municipality, setMunicipality] = useState('');
  const [otherAddress, setOtherAddress] = useState('');
  const [provinces, setProvinces] = useState<string[]>([]);
  const [municipalities, setMunicipalities] = useState<string[]>([]);

  const [pcn, setPcn] = useState('');
  const [provider, setProvider] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [accountName, setAccountName] = useState('');
  const [certified, setCertified] = useState(false);
  const [isRepresentative, setIsRepresentative] = useState(false);
  const [representativeMobile, setRepresentativeMobile] = useState('');
  const [representativeRelationship, setRepresentativeRelationship] = useState('');
  const [remarks, setRemarks] = useState('');

  const mobileLiveRef = useRef('');
  const relationshipLiveRef = useRef('');
  const isRepLiveRef = useRef(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    setError('');
    setHouseholdId('');
    setFirstName('');
    setMiddleName('');
    setLastName('');
    setSuffix('');
    setBirthDate('');
    setBarangay('');
    setOtherAddress('');
    setPcn('');
    setProvider('');
    setAccountNumber('');
    setAccountName('');
    setCertified(false);
    setIsRepresentative(false);
    setRepresentativeMobile('');
    setRepresentativeRelationship('');
    setRemarks('');
    mobileLiveRef.current = '';
    relationshipLiveRef.current = '';
    isRepLiveRef.current = false;

    const area = getStoredUpliftArea();
    const downloaded = getDownloadedUpliftAreas();
    const defaultProv = area.province || downloaded[0]?.province || '';
    const defaultMuni = area.municipality || downloaded[0]?.municipality || '';
    setProvince(defaultProv);
    setMunicipality(defaultMuni);

    (async () => {
      const localProv = await listLocalUpliftProvinces();
      if (localProv.length) {
        setProvinces(localProv);
        setMunicipalities(await listLocalUpliftMunicipalities(defaultProv || undefined));
        return;
      }
      if (!navigator.onLine) return;
      try {
        const res = await fetch('/api/uplift/households?meta=1', { cache: 'no-store' });
        const data = await res.json();
        if (data.success) {
          setProvinces(data.provinces || []);
          setMunicipalities(data.municipalities || []);
        }
      } catch {
        /* ignore */
      }
    })();
  }, [open]);

  useEffect(() => {
    if (!open || !province.trim()) return;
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

  // Auto-fill account name from beneficiary name when account name is empty.
  useEffect(() => {
    if (!open) return;
    const auto = [firstName, middleName, lastName, suffix].filter(Boolean).join(' ').trim();
    setAccountName((prev) => (prev.trim() ? prev : auto));
  }, [open, firstName, middleName, lastName, suffix]);

  const buildFinancial = (): UpliftFinancial | null => {
    const isRep = isRepLiveRef.current;
    const mobile = trimValue(mobileLiveRef.current);
    const relationship = trimValue(relationshipLiveRef.current);
    const accountNo = trimValue(accountNumber);
    const accountNm = trimValue(accountName);

    if (!provider) {
      setError('Select a financial provider.');
      return null;
    }
    if (!accountNo) {
      setError('Account number is required.');
      return null;
    }
    if (!accountNm) {
      setError('Account name is required.');
      return null;
    }
    if (isRep && !mobile) {
      setError('Mobile number is required for a representative.');
      return null;
    }
    if (isRep && !relationship) {
      setError('Relationship is required for a representative.');
      return null;
    }
    if (!certified) {
      setError('Please certify that the account information is accurate.');
      return null;
    }

    return {
      ...EMPTY_FINANCIAL,
      id: newFinancialId(),
      pcn: trimValue(pcn),
      provider,
      account_number: accountNo,
      account_name: accountNm,
      is_representative: isRep,
      representative_mobile: isRep ? mobile : '',
      representative_relationship: isRep ? relationship : '',
      remarks: trimValue(remarks),
      certified: true,
      updated_by: trimValue(encoderName),
      updated_at: new Date().toISOString(),
      card_front: '',
      card_back: ''
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!firstName.trim() || !lastName.trim()) {
      setError('First name and last name are required.');
      return;
    }
    if (!birthDate.trim()) {
      setError('Birth date is required.');
      return;
    }
    if (!province.trim() || !municipality.trim()) {
      setError('Province and municipality are required.');
      return;
    }
    if (!encoderName.trim()) {
      setError('Encoder name is required.');
      return;
    }

    const financial = buildFinancial();
    if (!financial) return;

    const payload = {
      household_id: householdId.trim() || undefined,
      first_name: firstName.trim(),
      middle_name: middleName.trim(),
      last_name: lastName.trim(),
      suffix: suffix.trim(),
      birth_date: birthDate.trim(),
      barangay: barangay.trim(),
      city_municipality: municipality.trim(),
      province: province.trim(),
      other_address: otherAddress.trim(),
      encoded_by: encoderName.trim(),
      status: 'WALK-IN',
      import_batch: 'manual',
      financial: [financial]
    };

    setSaving(true);
    try {
      const { saveLocalUpliftHousehold } = await import('@/db/indexedDB');

      if (isOnline) {
        const res = await fetch('/api/uplift/households', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });
        const data = await res.json();
        if (!res.ok || !data.success || !data.data) {
          throw new Error(data.error || 'Could not add beneficiary.');
        }
        const created = data.data as UpliftHousehold;
        await saveLocalUpliftHousehold({ ...created, sync_status: 'synced' });
        onCreated(created);
      } else {
        const stamp = new Date().toISOString();
        const id =
          payload.household_id ||
          `WLK-${stamp.slice(0, 10).replace(/-/g, '')}-${Math.random()
            .toString(36)
            .slice(2, 10)
            .toUpperCase()}`;
        const created: UpliftHousehold = {
          household_id: id,
          first_name: payload.first_name,
          middle_name: payload.middle_name,
          last_name: payload.last_name,
          suffix: payload.suffix,
          birth_date: payload.birth_date,
          barangay: payload.barangay,
          city_municipality: payload.city_municipality,
          province: payload.province,
          other_address: payload.other_address,
          status: 'WALK-IN',
          paid_at: '',
          payout_site: '',
          claimant: '',
          payout_master: '',
          encoded_by: payload.encoded_by,
          import_batch: 'manual-offline',
          imported_at: stamp,
          updated_at: stamp,
          financial: [financial],
          sync_status: 'pending'
        };
        await saveLocalUpliftHousehold(created);
        onCreated(created);
      }
    } catch (err: any) {
      setError(err?.message || 'Could not add beneficiary.');
    } finally {
      setSaving(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="modal-backdrop uplift-modal-backdrop"
      onClick={() => !saving && onClose()}
    >
      <div
        className="uplift-detail-modal uplift-add-beneficiary-modal is-editing"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label="Add beneficiary"
      >
        <div className="uplift-detail-header">
          <div>
            <h2>Add beneficiary</h2>
            <p>Walk-in (not on masterlist) + financial address</p>
          </div>
          <button
            className="btn btn-icon uplift-modal-close"
            onClick={onClose}
            disabled={saving}
            aria-label="Close"
          >
            <X size={18} />
          </button>
        </div>

        <form className="uplift-financial-form" onSubmit={handleSubmit} noValidate>
          <div className="uplift-financial-body">
            <h3 className="uplift-section-title">Household details</h3>
            <div className="form-grid uplift-search-grid">
              <div className="form-group" style={{ gridColumn: 'span 12' }}>
                <label className="form-label">Household ID (optional)</label>
                <input
                  className="form-input uplift-touch-input"
                  value={householdId}
                  onChange={(e) => setHouseholdId(e.target.value)}
                  placeholder="Leave blank to auto-generate (WLK-…)"
                  disabled={saving}
                  autoComplete="off"
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">First name *</label>
                <input
                  className="form-input uplift-touch-input"
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">Middle name</label>
                <input
                  className="form-input uplift-touch-input"
                  value={middleName}
                  onChange={(e) => setMiddleName(e.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">Last name *</label>
                <input
                  className="form-input uplift-touch-input"
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 4' }}>
                <label className="form-label">Suffix</label>
                <input
                  className="form-input uplift-touch-input"
                  value={suffix}
                  onChange={(e) => setSuffix(e.target.value)}
                  placeholder="Jr, Sr, III…"
                  disabled={saving}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 8' }}>
                <label className="form-label">Birth date *</label>
                <input
                  type="date"
                  className="form-input uplift-touch-input"
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  disabled={saving}
                  required
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">Province *</label>
                <input
                  className="form-input uplift-touch-input"
                  list="uplift-add-provinces"
                  value={province}
                  onChange={(e) => setProvince(e.target.value)}
                  placeholder="Province"
                  disabled={saving}
                  required
                />
                <datalist id="uplift-add-provinces">
                  {provinces.map((p) => (
                    <option key={p} value={p} />
                  ))}
                </datalist>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 6' }}>
                <label className="form-label">Municipality *</label>
                <input
                  className="form-input uplift-touch-input"
                  list="uplift-add-municipalities"
                  value={municipality}
                  onChange={(e) => setMunicipality(e.target.value)}
                  placeholder="City / Municipality"
                  disabled={saving}
                  required
                />
                <datalist id="uplift-add-municipalities">
                  {municipalities.map((m) => (
                    <option key={m} value={m} />
                  ))}
                </datalist>
              </div>
              <div className="form-group" style={{ gridColumn: 'span 12' }}>
                <label className="form-label">Barangay</label>
                <input
                  className="form-input uplift-touch-input"
                  value={barangay}
                  onChange={(e) => setBarangay(e.target.value)}
                  disabled={saving}
                />
              </div>
              <div className="form-group" style={{ gridColumn: 'span 12' }}>
                <label className="form-label">Other address</label>
                <input
                  className="form-input uplift-touch-input"
                  value={otherAddress}
                  onChange={(e) => setOtherAddress(e.target.value)}
                  disabled={saving}
                />
              </div>
            </div>

            <h3 className="uplift-section-title" style={{ marginTop: '1.25rem' }}>
              Financial address
            </h3>
            <p className="uplift-section-sub">Required for walk-in registration</p>

            <div className="form-group">
              <label className="form-label">PCN</label>
              <input
                className="form-input uplift-touch-input"
                value={pcn}
                onChange={(e) => setPcn(e.target.value)}
                placeholder="Optional"
                disabled={saving}
                autoComplete="off"
              />
            </div>

            <div className="form-group">
              <label className="form-label">SELECT PROVIDER *</label>
              <SearchableSelect
                options={UPLIFT_PROVIDER_OPTIONS}
                value={provider}
                onChange={setProvider}
                placeholder="Select…"
                searchPlaceholder="Search provider…"
              />
            </div>

            <div className="uplift-financial-fields">
              <div className="form-group">
                <label className="form-label">ACCOUNT NUMBER *</label>
                <input
                  className="form-input uplift-touch-input"
                  value={accountNumber}
                  onChange={(e) => setAccountNumber(e.target.value)}
                  placeholder="Account number or mobile"
                  disabled={saving}
                  autoComplete="off"
                />
              </div>
              <div className="form-group">
                <label className="form-label">ACCOUNT NAME *</label>
                <input
                  className="form-input uplift-touch-input"
                  value={accountName}
                  onChange={(e) => setAccountName(e.target.value)}
                  placeholder="Registered account name"
                  disabled={saving}
                  autoComplete="name"
                />
              </div>
            </div>

            <div className="uplift-info-box">
              <Info size={16} />
              <span>
                Ensure the bank/wallet account name matches this beneficiary’s name when possible.
              </span>
            </div>

            <div className="uplift-rep-block">
              <label className="uplift-certify">
                <input
                  type="checkbox"
                  checked={isRepresentative}
                  disabled={saving}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    isRepLiveRef.current = checked;
                    setIsRepresentative(checked);
                  }}
                />
                <span>Tick if representative</span>
              </label>

              <div className="uplift-rep-fields" hidden={!isRepresentative}>
                <div className="form-group">
                  <label className="form-label">MOBILE NUMBER *</label>
                  <input
                    className="form-input uplift-touch-input"
                    value={representativeMobile}
                    onChange={(e) => {
                      const v = e.target.value;
                      mobileLiveRef.current = v;
                      setRepresentativeMobile(v);
                    }}
                    placeholder="09XXXXXXXXX"
                    inputMode="tel"
                    disabled={saving}
                    autoComplete="tel"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">RELATIONSHIP *</label>
                  <div
                    className="uplift-suggest-chips"
                    role="listbox"
                    aria-label="Relationship suggestions"
                  >
                    {UPLIFT_RELATIONSHIP_OPTIONS.map((opt) => {
                      const active =
                        representativeRelationship.trim().toLowerCase() === opt.toLowerCase();
                      return (
                        <button
                          key={opt}
                          type="button"
                          role="option"
                          aria-selected={active}
                          className={`uplift-suggest-chip ${active ? 'active' : ''}`}
                          disabled={saving}
                          onClick={() => {
                            relationshipLiveRef.current = opt;
                            setRepresentativeRelationship(opt);
                          }}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    className="form-input uplift-touch-input"
                    value={representativeRelationship}
                    onChange={(e) => {
                      const v = e.target.value;
                      relationshipLiveRef.current = v;
                      setRepresentativeRelationship(v);
                    }}
                    placeholder="Tap a suggestion or type"
                    disabled={saving}
                    autoComplete="off"
                  />
                </div>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">REMARKS</label>
              <textarea
                className="form-input uplift-touch-input uplift-remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional notes"
                rows={3}
                disabled={saving}
              />
            </div>

            <label className="uplift-certify">
              <input
                type="checkbox"
                checked={certified}
                disabled={saving}
                onChange={(e) => setCertified(e.target.checked)}
              />
              <span>
                I certify that the above account information I provided is accurate, valid, active,
                and registered under my name. I understand that incorrect or incomplete information
                may result in delays or unsuccessful payment transactions.
              </span>
            </label>

            {error ? <p className="uplift-field-error">{error}</p> : null}
            {!isOnline ? (
              <p className="uplift-section-sub">
                Offline — walk-in + FSP are saved on this device. Use Sync when back online.
              </p>
            ) : null}
          </div>

          <div className="uplift-form-footer uplift-form-footer-sticky">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="spin" /> : <UserPlus size={16} />}
              {saving ? 'Saving…' : 'Save beneficiary + FSP'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
