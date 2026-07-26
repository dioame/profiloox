import { SurveyTemplate, TemplateField, TemplateFieldType } from '@/types';
import { APPROVED_FSP_OPTIONS, ID_VERIFICATION_OPTIONS, SEX_OPTIONS } from './options';

export const SECTION_SURVEY_DETAILS = 'Survey Details';
export const SECTION_BENEFICIARY = 'Beneficiary Information';
export const SECTION_FSP = 'Financial Service Provider';
export const SECTION_REMARKS = 'Remarks';

export const FIELD_TYPES: { value: TemplateFieldType; label: string }[] = [
  { value: 'text', label: 'Short answer' },
  { value: 'textarea', label: 'Paragraph' },
  { value: 'select', label: 'Choices list' },
  { value: 'date', label: 'Date' },
  { value: 'number', label: 'Number' },
  { value: 'phone', label: 'Mobile number' },
  { value: 'email', label: 'Email address' }
];

export const DEFAULT_TEMPLATE_FIELDS: TemplateField[] = [
  {
    key: 'record_id',
    label: 'Record ID',
    type: 'text',
    section: SECTION_SURVEY_DETAILS,
    required: true,
    span: 4,
    readOnly: true,
    locked: true
  },
  {
    key: 'collection_date',
    label: 'Collection Date',
    type: 'date',
    section: SECTION_SURVEY_DETAILS,
    required: true,
    span: 4,
    locked: true
  },
  {
    key: 'encoder_name',
    label: 'Encoder Name',
    type: 'text',
    section: SECTION_SURVEY_DETAILS,
    required: true,
    span: 4,
    placeholder: 'e.g. Maria Santos'
  },
  {
    key: 'beneficiary_id',
    label: 'Beneficiary ID',
    type: 'text',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 6,
    placeholder: 'e.g. BEN-2026-08912'
  },
  {
    key: 'pcn_or_ephilid',
    label: 'PCN or ePhilID',
    type: 'text',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 6,
    placeholder: 'e.g. 1234-5678-9012'
  },
  {
    key: 'last_name',
    label: 'Last Name',
    type: 'text',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 4,
    placeholder: 'Dela Cruz'
  },
  {
    key: 'first_name',
    label: 'First Name',
    type: 'text',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 4,
    placeholder: 'Juan'
  },
  {
    key: 'middle_name',
    label: 'Middle Name',
    type: 'text',
    section: SECTION_BENEFICIARY,
    span: 2,
    placeholder: 'Reyes'
  },
  {
    key: 'suffix',
    label: 'Suffix',
    type: 'text',
    section: SECTION_BENEFICIARY,
    span: 2,
    placeholder: 'Jr. / Sr. / III'
  },
  {
    key: 'birth_date',
    label: 'Birth Date',
    type: 'date',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 4
  },
  {
    key: 'sex',
    label: 'Sex',
    type: 'select',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 4,
    options: [...SEX_OPTIONS]
  },
  {
    key: 'mobile_number',
    label: 'Mobile Number',
    type: 'phone',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 4,
    placeholder: '09171234567'
  },
  {
    key: 'id_verification_method',
    label: 'ID Verification Method',
    type: 'select',
    section: SECTION_BENEFICIARY,
    required: true,
    span: 12,
    options: [...ID_VERIFICATION_OPTIONS]
  },
  {
    key: 'has_existing_fsp',
    label: 'Has Existing FSP?',
    type: 'select',
    section: SECTION_FSP,
    span: 4,
    options: ['No', 'Yes']
  },
  {
    key: 'nominated_fsp',
    label: 'Nominated / Approved FSP',
    type: 'select',
    section: SECTION_FSP,
    span: 8,
    searchable: true,
    options: [...APPROVED_FSP_OPTIONS]
  },
  {
    key: 'fsp_account_name',
    label: 'FSP Account Name',
    type: 'text',
    section: SECTION_FSP,
    span: 6,
    placeholder: 'e.g. Juan R. Dela Cruz'
  },
  {
    key: 'fsp_account_no_or_mobile',
    label: 'FSP Account No. or Mobile',
    type: 'text',
    section: SECTION_FSP,
    span: 6,
    placeholder: 'e.g. 09171234567 or 1234-5678-90'
  },
  {
    key: 'encoder_notes',
    label: 'Encoder Notes',
    type: 'textarea',
    section: SECTION_REMARKS,
    span: 12,
    placeholder: 'Observations, special beneficiary needs, or field remarks...'
  }
];

export function createDefaultTemplate(): SurveyTemplate {
  return {
    name: 'Beneficiary Profiling Survey',
    updated_at: new Date().toISOString(),
    fields: DEFAULT_TEMPLATE_FIELDS.map((field) => ({
      ...field,
      options: field.options ? [...field.options] : undefined
    }))
  };
}
