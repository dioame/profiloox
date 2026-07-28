import { APPROVED_FSP_OPTIONS } from '@/constants/options';

/** Providers that do not require ATM card photo upload. */
export const NO_CARD_UPLOAD_PROVIDERS = [
  'GCash',
  'Land Bank of the Philippines',
  'LAND BANK OF THE PHILIPPINES'
] as const;

/** @deprecated Card upload no longer required for any provider. */
export function providerNeedsCardUpload(_provider: string): boolean {
  return false;
}

/** Provider list for the financial address form — GCash & Landbank first. */
export const UPLIFT_PROVIDER_OPTIONS: string[] = [
  'GCash',
  'Land Bank of the Philippines',
  ...APPROVED_FSP_OPTIONS.filter(
    (opt) =>
      !opt.toLowerCase().includes('land bank of the philippines') &&
      !opt.toLowerCase().includes('g-xchange')
  )
];

export const UPLIFT_MAX_CARD_BYTES = 3 * 1024 * 1024;

/** Common representative relationships — encoders can tap to fill. */
export const UPLIFT_RELATIONSHIP_OPTIONS = [
  'Spouse',
  'Child',
  'Parent',
  'Sibling',
  'Grandparent',
  'Grandchild',
  'Aunt / Uncle',
  'Niece / Nephew',
  'In-law',
  'Cousin',
  'Guardian',
  'Caregiver',
  'Relative',
  'Neighbor',
  'Friend'
] as const;

/** Read-only fields shown on the household detail panel. */
export const UPLIFT_DISPLAY_FIELDS: Array<{ key: keyof import('@/types/uplift').UpliftHouseholdBase; label: string }> = [
  { key: 'household_id', label: 'Household ID (HHID)' },
  { key: 'last_name', label: 'Last Name' },
  { key: 'first_name', label: 'First Name' },
  { key: 'middle_name', label: 'Middle Name' },
  { key: 'suffix', label: 'Suffix / Ext' },
  { key: 'birth_date', label: 'Birth Date' },
  { key: 'barangay', label: 'Barangay' },
  { key: 'city_municipality', label: 'City / Municipality' },
  { key: 'province', label: 'Province' },
  { key: 'other_address', label: 'Other Address' },
  { key: 'status', label: 'Status' },
  { key: 'paid_at', label: 'Paid At' },
  { key: 'payout_site', label: 'Payout Site' },
  { key: 'claimant', label: 'Claimant' },
  { key: 'payout_master', label: 'Payout Master' },
  { key: 'encoded_by', label: 'Encoded By' },
  { key: 'imported_at', label: 'Imported At' },
  { key: 'updated_at', label: 'Last Updated' }
];

export const UPLIFT_PAGE_SIZE = 25;
export const UPLIFT_DOWNLOAD_CHUNK = 500;
