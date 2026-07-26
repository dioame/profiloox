export type TemplateFieldType =
  | 'text'
  | 'textarea'
  | 'number'
  | 'date'
  | 'phone'
  | 'email'
  | 'select';

export interface TemplateField {
  key: string;
  label: string;
  type: TemplateFieldType;
  section: string;
  required?: boolean;
  placeholder?: string;
  options?: string[];
  /** Show a type-to-filter box when the choice list is long */
  searchable?: boolean;
  /** Width of the field on the form, out of 12 */
  span?: number;
  readOnly?: boolean;
  /** Locked fields cannot be renamed or removed */
  locked?: boolean;
}

export interface SurveyTemplate {
  name: string;
  updated_at: string;
  fields: TemplateField[];
}

export interface SurveyRecord {
  record_id: string; // Auto-generated ID (e.g. REC-20260725-XXXX)
  collection_date?: string;
  encoder_name?: string;
  beneficiary_id?: string;
  pcn_or_ephilid?: string;
  last_name?: string;
  first_name?: string;
  middle_name?: string;
  suffix?: string;
  birth_date?: string;
  sex?: string;
  mobile_number?: string;
  id_verification_method?: string;
  has_existing_fsp?: string;
  nominated_fsp?: string;
  fsp_account_name?: string;
  fsp_account_no_or_mobile?: string;
  encoder_notes?: string;

  // Upload status & metadata
  sync_status?: 'synced' | 'pending' | 'error';
  synced_at?: string | null;
  created_at?: string;
  updated_at?: string;
  sync_error?: string;

  // Answers to fields added through the form template
  [key: string]: any;
}

export interface SyncResult {
  success: boolean;
  synced_count: number;
  failed_count: number;
  errors?: { record_id: string; error: string }[];
  message: string;
}

export interface DBStats {
  total: number;
  synced: number;
  pending: number;
  todayCount: number;
}
