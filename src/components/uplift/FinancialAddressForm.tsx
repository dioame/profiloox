'use client';

import React, { useEffect, useState } from 'react';
import { ArrowRight, Info } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import { UPLIFT_PROVIDER_OPTIONS } from '@/constants/uplift';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import { EMPTY_FINANCIAL } from '@/types/uplift';

type Props = {
  household: UpliftHousehold;
  encoderName: string;
  saving?: boolean;
  onSubmit: (financial: UpliftFinancial) => Promise<void> | void;
  onCancel?: () => void;
};

export default function FinancialAddressForm({
  household,
  encoderName,
  saving,
  onSubmit,
  onCancel
}: Props) {
  const existing = household.financial;
  const [pcn, setPcn] = useState(existing?.pcn || '');
  const [provider, setProvider] = useState(existing?.provider || '');
  const [accountNumber, setAccountNumber] = useState(existing?.account_number || '');
  const [accountName, setAccountName] = useState(
    existing?.account_name ||
      [household.first_name, household.middle_name, household.last_name, household.suffix]
        .filter(Boolean)
        .join(' ')
  );
  const [certified, setCertified] = useState(Boolean(existing?.certified));
  const [isRepresentative, setIsRepresentative] = useState(Boolean(existing?.is_representative));
  const [remarks, setRemarks] = useState(existing?.remarks || '');
  const [error, setError] = useState('');

  useEffect(() => {
    setPcn(existing?.pcn || '');
    setProvider(existing?.provider || '');
    setAccountNumber(existing?.account_number || '');
    setAccountName(
      existing?.account_name ||
        [household.first_name, household.middle_name, household.last_name, household.suffix]
          .filter(Boolean)
          .join(' ')
    );
    setCertified(Boolean(existing?.certified));
    setIsRepresentative(Boolean(existing?.is_representative));
    setRemarks(existing?.remarks || '');
    setError('');
  }, [
    household.household_id,
    existing,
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
      pcn: pcn.trim(),
      provider,
      account_number: accountNumber.trim(),
      account_name: accountName.trim(),
      is_representative: isRepresentative,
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

  return (
    <form className="uplift-financial-form" onSubmit={handleSubmit}>
      <div className="uplift-financial-body">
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

        <h3 className="uplift-section-title">Add a New Financial Address</h3>
        <p className="uplift-section-sub">Banks and E-Wallets</p>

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
          {saving ? 'Saving…' : 'Submit'}
          <ArrowRight size={16} />
        </button>
      </div>
    </form>
  );
}
