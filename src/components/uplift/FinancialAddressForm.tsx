'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Camera, Info, Upload, X } from 'lucide-react';
import SearchableSelect from '@/components/SearchableSelect';
import {
  providerNeedsCardUpload,
  UPLIFT_MAX_CARD_BYTES,
  UPLIFT_PROVIDER_OPTIONS
} from '@/constants/uplift';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import { EMPTY_FINANCIAL } from '@/types/uplift';

type Props = {
  household: UpliftHousehold;
  encoderName: string;
  saving?: boolean;
  onSubmit: (financial: UpliftFinancial) => Promise<void> | void;
  onCancel?: () => void;
};

async function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read image.'));
    reader.readAsDataURL(file);
  });
}

function CardUploadSlot({
  label,
  value,
  onChange,
  error
}: {
  label: string;
  value: string;
  onChange: (dataUrl: string) => void;
  error?: string;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [localError, setLocalError] = useState('');

  const handleFile = async (file: File | null) => {
    setLocalError('');
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError('Please upload an image file.');
      return;
    }
    if (file.size > UPLIFT_MAX_CARD_BYTES) {
      setLocalError('File must be 3 MB or smaller.');
      return;
    }
    try {
      const dataUrl = await fileToDataUrl(file);
      onChange(dataUrl);
    } catch {
      setLocalError('Could not read image.');
    }
  };

  const preview =
    value && value !== '[stored]' ? value : value === '[stored]' ? null : value || null;

  return (
    <div className="uplift-card-slot">
      <div className="uplift-card-label">{label}</div>
      <button
        type="button"
        className={`uplift-card-preview ${preview ? 'has-image' : ''}`}
        onClick={() => inputRef.current?.click()}
        aria-label={`Upload ${label}`}
      >
        {preview ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt={label} />
        ) : value === '[stored]' ? (
          <p>Photo on file. Tap to replace.</p>
        ) : (
          <div className="uplift-card-empty">
            <Camera size={28} />
            <p>Tap to take photo or upload</p>
          </div>
        )}
      </button>
      <div className="uplift-card-actions">
        <button
          type="button"
          className="btn btn-primary"
          onClick={() => inputRef.current?.click()}
        >
          <Upload size={16} />
          Upload / Camera
        </button>
        {value ? (
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => onChange('')}
            title="Remove"
            aria-label="Remove photo"
          >
            <X size={16} />
          </button>
        ) : null}
      </div>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        capture="environment"
        hidden
        onChange={(e) => {
          handleFile(e.target.files?.[0] || null);
          e.target.value = '';
        }}
      />
      {(localError || error) && (
        <p className="uplift-field-error">{localError || error}</p>
      )}
    </div>
  );
}

export default function FinancialAddressForm({
  household,
  encoderName,
  saving,
  onSubmit,
  onCancel
}: Props) {
  const existing = household.financial;
  const [provider, setProvider] = useState(existing?.provider || '');
  const [accountNumber, setAccountNumber] = useState(existing?.account_number || '');
  const [accountName, setAccountName] = useState(
    existing?.account_name ||
      [household.first_name, household.middle_name, household.last_name, household.suffix]
        .filter(Boolean)
        .join(' ')
  );
  const [cardFront, setCardFront] = useState(existing?.card_front || '');
  const [cardBack, setCardBack] = useState(existing?.card_back || '');
  const [certified, setCertified] = useState(Boolean(existing?.certified));
  const [error, setError] = useState('');

  const needsCard = providerNeedsCardUpload(provider);

  useEffect(() => {
    setProvider(existing?.provider || '');
    setAccountNumber(existing?.account_number || '');
    setAccountName(
      existing?.account_name ||
        [household.first_name, household.middle_name, household.last_name, household.suffix]
          .filter(Boolean)
          .join(' ')
    );
    setCardFront(existing?.card_front || '');
    setCardBack(existing?.card_back || '');
    setCertified(Boolean(existing?.certified));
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
      setError('Encoder name is required. Set your name before submitting.');
      return;
    }
    if (needsCard) {
      const hasFront = Boolean(cardFront) || Boolean(existing?.card_front);
      const hasBack = Boolean(cardBack) || Boolean(existing?.card_back);
      if (!hasFront) {
        setError('Front of card photo is required for this provider.');
        return;
      }
      if (!hasBack) {
        setError('Back of card photo is required for this provider.');
        return;
      }
    }

    const financial: UpliftFinancial = {
      ...EMPTY_FINANCIAL,
      provider,
      account_number: accountNumber.trim(),
      account_name: accountName.trim(),
      certified: true,
      updated_by: encoderName.trim(),
      updated_at: new Date().toISOString(),
      card_front:
        needsCard && cardFront && cardFront !== '[stored]' ? cardFront : '',
      card_back: needsCard && cardBack && cardBack !== '[stored]' ? cardBack : ''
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
        <h3 className="uplift-section-title">Add a New Financial Address</h3>
        <p className="uplift-section-sub">Other Banks and E-Wallets</p>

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

        {needsCard && (
          <>
            <div className="uplift-card-grid">
              <CardUploadSlot label="Front of Card" value={cardFront} onChange={setCardFront} />
              <CardUploadSlot label="Back of Card" value={cardBack} onChange={setCardBack} />
            </div>

            <div className="uplift-info-box">
              <Info size={16} />
              <span>Please upload a photo of your ATM Card with your ID for verification.</span>
            </div>
            <ol className="uplift-rules">
              <li>
                <strong>Upload a clear image:</strong> Ensure that the image is clear, well-lit, and
                captures the ID and the card clearly.
              </li>
              <li>
                <strong>Upload a maximum of 3 MB file:</strong> Please upload a file size not
                exceeding 3 MB.
              </li>
            </ol>
          </>
        )}

        {!needsCard && provider ? (
          <div className="uplift-info-box">
            <Info size={16} />
            <span>
              {provider} does not require card photo upload. Account number and name are enough.
            </span>
          </div>
        ) : null}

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
