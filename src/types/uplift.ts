export interface UpliftHouseholdBase {
  household_id: string;
  first_name: string;
  middle_name: string;
  last_name: string;
  suffix: string;
  birth_date: string;
  barangay: string;
  city_municipality: string;
  province: string;
  other_address: string;
  status: string;
  paid_at: string;
  payout_site: string;
  claimant: string;
  payout_master: string;
  encoded_by: string;
  import_batch: string;
  imported_at: string;
  updated_at: string;
}

export interface UpliftFinancial {
  /** Stable id for edit/delete within a household's bank list. */
  id?: string;
  /** Optional Pantawid / PhilSys PCN — not the household ID. */
  pcn?: string;
  provider: string;
  account_number: string;
  account_name: string;
  /** True when a representative is encoding / claiming on behalf of the household. */
  is_representative?: boolean;
  /** Required when is_representative is true. */
  representative_mobile?: string;
  /** Required when is_representative is true (e.g. spouse, child, relative). */
  representative_relationship?: string;
  remarks?: string;
  card_front?: string;
  card_back?: string;
  certified: boolean;
  updated_by: string;
  updated_at: string;
}

export interface UpliftHousehold extends UpliftHouseholdBase {
  /** One or more financial addresses (banks / e-wallets). Legacy single objects are normalized to a 1-item array. */
  financial: UpliftFinancial[];
  sync_status?: 'pending' | 'synced' | 'error';
}

export interface UpliftSearchParams {
  q?: string;
  firstName?: string;
  middleName?: string;
  lastName?: string;
  birthDate?: string;
  page?: number;
  pageSize?: number;
  municipality?: string;
  province?: string;
  hasFinancial?: 'all' | 'yes' | 'no';
  /** Local device sync / update status filter */
  syncStatus?: 'all' | 'pending' | 'synced' | 'updated';
}

export interface UpliftSearchResult {
  items: UpliftHousehold[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export const EMPTY_FINANCIAL: UpliftFinancial = {
  id: '',
  pcn: '',
  provider: '',
  account_number: '',
  account_name: '',
  is_representative: false,
  representative_mobile: '',
  representative_relationship: '',
  remarks: '',
  certified: false,
  updated_by: '',
  updated_at: ''
};

export function newFinancialId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `f-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizeOneFinancial(raw: Record<string, unknown>): UpliftFinancial | null {
  const provider = String(raw.provider || '').trim();
  if (!provider) return null;
  return {
    ...EMPTY_FINANCIAL,
    ...raw,
    id: String(raw.id || '') || newFinancialId(),
    provider,
    account_number: String(raw.account_number || '').trim(),
    account_name: String(raw.account_name || '').trim(),
    pcn: String(raw.pcn || '').trim(),
    remarks: String(raw.remarks || '').trim(),
    representative_mobile: String(raw.representative_mobile || '').trim(),
    representative_relationship: String(raw.representative_relationship || '').trim(),
    is_representative: Boolean(raw.is_representative),
    certified: Boolean(raw.certified),
    updated_by: String(raw.updated_by || '').trim(),
    updated_at: String(raw.updated_at || ''),
    card_front: '',
    card_back: ''
  };
}

/** Accepts legacy single object or array from financial_payload / IndexedDB. */
export function normalizeFinancialList(raw: unknown): UpliftFinancial[] {
  if (raw == null || raw === '') return [];
  try {
    const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) =>
          item && typeof item === 'object'
            ? normalizeOneFinancial(item as Record<string, unknown>)
            : null
        )
        .filter((f): f is UpliftFinancial => Boolean(f));
    }
    if (parsed && typeof parsed === 'object') {
      const one = normalizeOneFinancial(parsed as Record<string, unknown>);
      return one ? [one] : [];
    }
  } catch {
    /* ignore */
  }
  return [];
}

export function hasFinancialAddresses(
  h: { financial?: UpliftFinancial[] | UpliftFinancial | null } | null | undefined
): boolean {
  if (!h?.financial) return false;
  return normalizeFinancialList(h.financial).length > 0;
}

/** List badge text: first provider, or "Provider +N". */
export function financialProvidersLabel(
  financial: UpliftFinancial[] | UpliftFinancial | null | undefined
): string {
  const list = normalizeFinancialList(financial);
  if (!list.length) return '';
  if (list.length === 1) return list[0].provider;
  return `${list[0].provider} +${list.length - 1}`;
}
