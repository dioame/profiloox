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
  /** Optional Pantawid / PhilSys PCN — not the household ID. */
  pcn?: string;
  provider: string;
  account_number: string;
  account_name: string;
  /** True when a representative is encoding / claiming on behalf of the household. */
  is_representative?: boolean;
  remarks?: string;
  card_front?: string;
  card_back?: string;
  certified: boolean;
  updated_by: string;
  updated_at: string;
}

export interface UpliftHousehold extends UpliftHouseholdBase {
  financial: UpliftFinancial | null;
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
  pcn: '',
  provider: '',
  account_number: '',
  account_name: '',
  is_representative: false,
  remarks: '',
  certified: false,
  updated_by: '',
  updated_at: ''
};
