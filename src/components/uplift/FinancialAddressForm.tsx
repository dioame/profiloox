'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Info, Plus } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { UPLIFT_PROVIDER_OPTIONS, UPLIFT_RELATIONSHIP_OPTIONS } from '@/constants/uplift';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import {
  EMPTY_FINANCIAL,
  newFinancialId,
  normalizeFinancialList
} from '@/types/uplift';

type Props = {
  household: UpliftHousehold;
  encoderName: string;
  saving?: boolean;
  /** When set, edit that entry; otherwise add a new bank. */
  editingEntry?: UpliftFinancial | null;
  onSubmit: (financial: UpliftFinancial) => Promise<void> | void;
  onCancel?: () => void;
};

export default function FinancialAddressForm({
  household,
  encoderName,
  saving,
  editingEntry = null,
  onSubmit,
  onCancel
}: Props) {
  const existingBanks = normalizeFinancialList(household.financial);
  const seed = editingEntry || null;
  const [pcn, setPcn] = useState(seed?.pcn || '');
  const [provider, setProvider] = useState(seed?.provider || '');
  const [accountNumber, setAccountNumber] = useState(seed?.account_number || '');
  const [accountName, setAccountName] = useState(
    seed?.account_name ||
      [household.first_name, household.middle_name, household.last_name, household.suffix]
        .filter(Boolean)
        .join(' ')
  );
  const [certified, setCertified] = useState(Boolean(seed?.certified));
  const [isRepresentative, setIsRepresentative] = useState(Boolean(seed?.is_representative));
  const [representativeMobile, setRepresentativeMobile] = useState(
    seed?.representative_mobile || ''
  );
  const [representativeRelationship, setRepresentativeRelationship] = useState(
    seed?.representative_relationship || ''
  );
  const [remarks, setRemarks] = useState(seed?.remarks || '');
  const [error, setError] = useState('');

  useEffect(() => {
    const next = editingEntry || null;
    setPcn(next?.pcn || '');
    setProvider(next?.provider || '');
    setAccountNumber(next?.account_number || '');
    setAccountName(
      next?.account_name ||
        [household.first_name, household.middle_name, household.last_name, household.suffix]
          .filter(Boolean)
          .join(' ')
    );
    setCertified(Boolean(next?.certified));
    setIsRepresentative(Boolean(next?.is_representative));
    setRepresentativeMobile(next?.representative_mobile || '');
    setRepresentativeRelationship(next?.representative_relationship || '');
    setRemarks(next?.remarks || '');
    setError('');
  }, [
    household.household_id,
    editingEntry,
    household.first_name,
    household.middle_name,
    household.last_name,
    household.suffix
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');

    if (!provider) {
      setError('Select a provider.');
      return;
    }
    if (!accountNumber.trim()) {
      setError('Account number is required.');
      return;
    }
    if (!accountName.trim()) {
      setError('Account name is required.');
      return;
    }
    if (isRepresentative && !representativeMobile.trim()) {
      setError('Mobile number is required for a representative.');
      return;
    }
    if (isRepresentative && !representativeRelationship.trim()) {
      setError('Relationship is required for a representative.');
      return;
    }
    if (!certified) {
      setError('Please certify that the account information is accurate.');
      return;
    }
    if (!encoderName.trim()) {
      setError('Encoder name is required.');
      return;
    }

    const financial: UpliftFinancial = {
      ...EMPTY_FINANCIAL,
      id: editingEntry?.id || newFinancialId(),
      pcn: pcn.trim(),
      provider,
      account_number: accountNumber.trim(),
      account_name: accountName.trim(),
      is_representative: isRepresentative,
      representative_mobile: isRepresentative ? representativeMobile.trim() : '',
      representative_relationship: isRepresentative ? representativeRelationship.trim() : '',
      remarks: remarks.trim(),
      certified: true,
      updated_by: encoderName.trim(),
      updated_at: new Date().toISOString(),
      card_front: '',
      card_back: ''
    };

    try {
      await onSubmit(financial);
    } catch (err: any) {
      setError(err?.message || 'Could not save financial address.');
    }
  };

  const isEdit = Boolean(editingEntry?.id);

  return (
    <form className="uplift-financial-form" onSubmit={handleSubmit}>
      <div className="uplift-financial-body">
        {!isEdit && existingBanks.length > 0 ? (
          <div className="uplift-existing-banks">
            <p className="form-label">Existing banks</p>
            <ul>
              {existingBanks.map((b) => (
                <li key={b.id || `${b.provider}-${b.account_number}`}>
                  <strong>{b.provider}</strong>
                  <span>{b.account_number}</span>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="form-group">
          <label className="form-label">PCN</label>
          <input
            className="form-input uplift-touch-input"
            value={pcn}
            onChange={(e) => setPcn(e.target.value)}
            placeholder="Optional"
            autoComplete="off"
          />
        </div>

        <h3 className="uplift-section-title">
          {isEdit ? 'Edit Financial Address' : 'Add a New Financial Address'}
        </h3>
        <p className="uplift-section-sub">Banks and E-Wallets — you can add more than one</p>

        <div className="form-group">
          <label className="form-label">SELECT PROVIDER</label>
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
            <label className="form-label">ACCOUNT NUMBER</label>
            <input
              className="form-input uplift-touch-input"
              value={accountNumber}
              onChange={(e) => setAccountNumber(e.target.value)}
              placeholder="Account number or mobile"
              inputMode="numeric"
              autoComplete="off"
            />
          </div>
          <div className="form-group">
            <label className="form-label">ACCOUNT NAME</label>
            <input
              className="form-input uplift-touch-input"
              value={accountName}
              onChange={(e) => setAccountName(e.target.value)}
              placeholder="Registered account name"
              autoComplete="name"
            />
          </div>
        </div>

        <div className="uplift-info-box">
          <Info size={16} />
          <span>
            Ensure that your bank/wallet account name is registered under the same name in this
            household record.
          </span>
        </div>

        <label className="uplift-certify">
          <input
            type="checkbox"
            checked={isRepresentative}
            onChange={(e) => setIsRepresentative(e.target.checked)}
          />
          <span>Tick if representative</span>
        </label>

        {isRepresentative ? (
          <>
            <div className="form-group">
              <label className="form-label">MOBILE NUMBER *</label>
              <input
                className="form-input uplift-touch-input"
                value={representativeMobile}
                onChange={(e) => setRepresentativeMobile(e.target.value)}
                placeholder="09XXXXXXXXX"
                inputMode="tel"
                autoComplete="tel"
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">RELATIONSHIP *</label>
              <div className="uplift-suggest-chips" role="listbox" aria-label="Relationship suggestions">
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
                      onClick={() => setRepresentativeRelationship(opt)}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>
              <input
                className="form-input uplift-touch-input"
                value={representativeRelationship}
                onChange={(e) => setRepresentativeRelationship(e.target.value)}
                placeholder="Tap a suggestion or type"
                autoComplete="off"
                required
              />
            </div>
          </>
        ) : null}

        <div className="form-group">
          <label className="form-label">REMARKS</label>
          <textarea
            className="form-input uplift-touch-input uplift-remarks"
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Optional notes"
            rows={3}
          />
        </div>

        <label className="uplift-certify">
          <input
            type="checkbox"
            checked={certified}
            onChange={(e) => setCertified(e.target.checked)}
          />
          <span>
            I certify that the above account information I provided is accurate, valid, active, and
            registered under my name. I understand that incorrect or incomplete information may
            result in delays or unsuccessful payment transactions.
          </span>
        </label>

        {error ? <p className="uplift-field-error">{error}</p> : null}
      </div>

      <div className="uplift-form-footer uplift-form-footer-sticky">
        {onCancel ? (
          <button type="button" className="btn btn-secondary" onClick={onCancel} disabled={saving}>
            Back
          </button>
        ) : null}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? 'Saving…' : isEdit ? 'Save changes' : 'Add bank'}
          {isEdit ? <ArrowRight size={16} /> : <Plus size={16} />}
        </button>
      </div>
    </form>
  );
}
