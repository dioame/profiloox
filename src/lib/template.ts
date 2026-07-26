import { SurveyTemplate, TemplateField, TemplateFieldType } from '@/types';
import { createDefaultTemplate, DEFAULT_TEMPLATE_FIELDS, SECTION_SURVEY_DETAILS } from '@/constants/template';

export const TEMPLATE_STORAGE_KEY = 'uplift-survey-template';

const VALID_TYPES: TemplateFieldType[] = ['text', 'textarea', 'number', 'date', 'phone', 'email', 'select'];

const TYPE_ALIASES: Record<string, TemplateFieldType> = {
  text: 'text',
  'short answer': 'text',
  short: 'text',
  string: 'text',
  word: 'text',
  textarea: 'textarea',
  paragraph: 'textarea',
  'long answer': 'textarea',
  'long text': 'textarea',
  notes: 'textarea',
  select: 'select',
  choice: 'select',
  choices: 'select',
  'choices list': 'select',
  dropdown: 'select',
  list: 'select',
  options: 'select',
  date: 'date',
  birthday: 'date',
  number: 'number',
  numeric: 'number',
  amount: 'number',
  phone: 'phone',
  mobile: 'phone',
  'mobile number': 'phone',
  tel: 'phone',
  contact: 'phone',
  email: 'email',
  'email address': 'email'
};

const LOCKED_KEYS = DEFAULT_TEMPLATE_FIELDS.filter((f) => f.locked).map((f) => f.key);

export function normalizeType(value: unknown): TemplateFieldType {
  const raw = String(value ?? '').trim().toLowerCase();
  if (!raw) return 'text';
  return TYPE_ALIASES[raw] || (VALID_TYPES.includes(raw as TemplateFieldType) ? (raw as TemplateFieldType) : 'text');
}

export function normalizeBoolean(value: unknown): boolean {
  if (typeof value === 'boolean') return value;
  const raw = String(value ?? '').trim().toLowerCase();
  return ['yes', 'y', 'true', '1', 'required', 'oo'].includes(raw);
}

export function makeFieldKey(label: string, taken: string[] = []): string {
  let base = label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 48);

  if (!base) base = 'field';
  if (/^[0-9]/.test(base)) base = `field_${base}`;

  let key = base;
  let counter = 2;
  while (taken.includes(key)) {
    key = `${base}_${counter}`;
    counter++;
  }
  return key;
}

export function clampSpan(value: unknown): number {
  const num = Number(value);
  if (!Number.isFinite(num)) return 6;
  return Math.min(12, Math.max(1, Math.round(num)));
}

function normalizeOptions(value: unknown): string[] | undefined {
  if (!value) return undefined;
  const list = Array.isArray(value)
    ? value.map((item) => String(item))
    : String(value).split(/\r?\n|\||;/);

  const cleaned = list.map((item) => item.trim()).filter(Boolean);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : undefined;
}

export function sanitizeField(raw: any, taken: string[] = []): TemplateField | null {
  if (!raw) return null;

  if (typeof raw === 'string') {
    const label = raw.trim();
    if (!label) return null;
    return {
      key: makeFieldKey(label, taken),
      label,
      type: 'text',
      section: SECTION_SURVEY_DETAILS,
      span: 6
    };
  }

  const label = String(raw.label ?? raw.name ?? raw.title ?? raw.field ?? raw.question ?? raw.key ?? '').trim();
  if (!label) return null;

  const providedKey = String(raw.key ?? raw.field_name ?? raw.fieldName ?? raw.column ?? '').trim();
  const key = providedKey ? makeFieldKey(providedKey, taken) : makeFieldKey(label, taken);
  const type = normalizeType(raw.type ?? raw.field_type ?? raw.fieldType ?? raw.input);
  const options = normalizeOptions(raw.options ?? raw.choices ?? raw.values ?? raw.list);

  const field: TemplateField = {
    key,
    label,
    type: type === 'select' && !options ? 'text' : type,
    section: String(raw.section ?? raw.group ?? raw.category ?? SECTION_SURVEY_DETAILS).trim() || SECTION_SURVEY_DETAILS,
    required: normalizeBoolean(raw.required ?? raw.is_required ?? raw.mandatory),
    span: clampSpan(raw.span ?? raw.width ?? raw.columns ?? 6)
  };

  const placeholder = String(raw.placeholder ?? raw.hint ?? raw.example ?? '').trim();
  if (placeholder) field.placeholder = placeholder;
  if (options) field.options = options;
  if (options && (options.length > 8 || normalizeBoolean(raw.searchable))) field.searchable = true;
  if (normalizeBoolean(raw.read_only ?? raw.readOnly)) field.readOnly = true;
  if (LOCKED_KEYS.includes(key)) field.locked = true;

  return field;
}

export function sanitizeTemplate(raw: any): SurveyTemplate {
  const fallback = createDefaultTemplate();
  if (!raw || !Array.isArray(raw.fields)) return fallback;

  const taken: string[] = [];
  const fields: TemplateField[] = [];

  for (const item of raw.fields) {
    const field = sanitizeField(item, taken);
    if (field) {
      taken.push(field.key);
      fields.push(field);
    }
  }

  if (fields.length === 0) return fallback;

  return {
    name: String(raw.name ?? fallback.name).trim() || fallback.name,
    updated_at: String(raw.updated_at ?? new Date().toISOString()),
    fields
  };
}

export function loadTemplate(): SurveyTemplate {
  if (typeof window === 'undefined') return createDefaultTemplate();
  try {
    const stored = window.localStorage.getItem(TEMPLATE_STORAGE_KEY);
    if (!stored) return createDefaultTemplate();
    return sanitizeTemplate(JSON.parse(stored));
  } catch {
    return createDefaultTemplate();
  }
}

export function saveTemplate(template: SurveyTemplate): SurveyTemplate {
  const stamped: SurveyTemplate = { ...template, updated_at: new Date().toISOString() };
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TEMPLATE_STORAGE_KEY, JSON.stringify(stamped));
  }
  return stamped;
}

export function sectionsOf(fields: TemplateField[]): string[] {
  const seen: string[] = [];
  for (const field of fields) {
    if (!seen.includes(field.section)) seen.push(field.section);
  }
  return seen;
}

export function findField(template: SurveyTemplate, key: string): TemplateField | undefined {
  return template.fields.find((field) => field.key === key);
}

export function prettifyKey(key: string): string {
  return key
    .split('_')
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');
}

/* ---------------------------------------------------------------------------
 * Import / export
 * ------------------------------------------------------------------------- */

export function templateToJson(template: SurveyTemplate): string {
  return JSON.stringify(
    {
      name: template.name,
      fields: template.fields.map((field) => ({
        key: field.key,
        label: field.label,
        type: field.type,
        section: field.section,
        required: Boolean(field.required),
        span: field.span ?? 6,
        placeholder: field.placeholder ?? '',
        options: field.options ?? []
      }))
    },
    null,
    2
  );
}

function csvCell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value;
}

export function templateToCsv(template: SurveyTemplate): string {
  const header = ['label', 'key', 'type', 'section', 'required', 'span', 'placeholder', 'options'];
  const rows = template.fields.map((field) =>
    [
      field.label,
      field.key,
      field.type,
      field.section,
      field.required ? 'yes' : 'no',
      String(field.span ?? 6),
      field.placeholder ?? '',
      (field.options ?? []).join(' | ')
    ]
      .map(csvCell)
      .join(',')
  );
  return [header.join(','), ...rows].join('\n');
}

export function parseCsvRows(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const char = text[i];

    if (inQuotes) {
      if (char === '"') {
        if (text[i + 1] === '"') {
          cell += '"';
          i++;
        } else {
          inQuotes = false;
        }
      } else {
        cell += char;
      }
      continue;
    }

    if (char === '"') {
      inQuotes = true;
    } else if (char === ',') {
      row.push(cell);
      cell = '';
    } else if (char === '\n' || char === '\r') {
      if (char === '\r' && text[i + 1] === '\n') i++;
      row.push(cell);
      if (row.some((value) => value.trim() !== '')) rows.push(row);
      row = [];
      cell = '';
    } else {
      cell += char;
    }
  }

  row.push(cell);
  if (row.some((value) => value.trim() !== '')) rows.push(row);

  return rows.map((r) => r.map((value) => value.trim()));
}

const HEADER_HINTS = ['label', 'key', 'name', 'field', 'question', 'type', 'section'];
const POSITIONAL_COLUMNS = ['label', 'type', 'section', 'required', 'options', 'placeholder', 'span'];

function rowsToObjects(rows: string[][]): Record<string, string>[] {
  if (rows.length === 0) return [];

  const firstRow = rows[0].map((value) => value.toLowerCase());
  const hasHeader = firstRow.some((value) => HEADER_HINTS.includes(value));
  const columns = hasHeader ? firstRow : POSITIONAL_COLUMNS;
  const bodyRows = hasHeader ? rows.slice(1) : rows;

  return bodyRows.map((cells) => {
    const entry: Record<string, string> = {};
    cells.forEach((value, index) => {
      const column = columns[index];
      if (column) entry[column] = value;
    });
    return entry;
  });
}

export interface ParsedFieldsResult {
  fields: TemplateField[];
  format: 'json' | 'csv' | 'unknown';
  errors: string[];
}

/**
 * Turns pasted JSON or CSV text into form fields.
 * Accepts a list of field objects, a list of plain labels, or CSV rows.
 */
export function parseFieldsInput(text: string, taken: string[] = []): ParsedFieldsResult {
  const trimmed = text.trim();
  const errors: string[] = [];
  const usedKeys = [...taken];

  if (!trimmed) {
    return { fields: [], format: 'unknown', errors: ['Nothing was pasted yet.'] };
  }

  const looksLikeJson = trimmed.startsWith('[') || trimmed.startsWith('{');

  if (looksLikeJson) {
    try {
      const parsed = JSON.parse(trimmed);
      const rawFields = Array.isArray(parsed)
        ? parsed
        : Array.isArray(parsed.fields)
        ? parsed.fields
        : [parsed];

      const fields: TemplateField[] = [];
      rawFields.forEach((raw: any, index: number) => {
        const field = sanitizeField(raw, usedKeys);
        if (field) {
          usedKeys.push(field.key);
          fields.push(field);
        } else {
          errors.push(`Entry ${index + 1} was skipped because it has no label.`);
        }
      });

      if (fields.length === 0) errors.push('No usable fields were found in the pasted JSON.');
      return { fields, format: 'json', errors };
    } catch (err: any) {
      return {
        fields: [],
        format: 'json',
        errors: [`The pasted JSON could not be read: ${err?.message || 'unexpected format'}`]
      };
    }
  }

  const rows = parseCsvRows(trimmed);
  const objects = rowsToObjects(rows);
  const fields: TemplateField[] = [];

  objects.forEach((entry, index) => {
    const field = sanitizeField(entry, usedKeys);
    if (field) {
      usedKeys.push(field.key);
      fields.push(field);
    } else {
      errors.push(`Row ${index + 1} was skipped because it has no label.`);
    }
  });

  if (fields.length === 0) errors.push('No usable fields were found in the pasted rows.');
  return { fields, format: 'csv', errors };
}

/** Reads a pasted list of field names / labels, used when removing fields. */
export function parseKeyList(text: string): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed);
      const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed.fields) ? parsed.fields : [];
      return list
        .map((item: any) => String(typeof item === 'string' ? item : item?.key ?? item?.label ?? '').trim())
        .filter(Boolean);
    } catch {
      return [];
    }
  }

  return parseCsvRows(trimmed)
    .flat()
    .map((value) => value.trim())
    .filter(Boolean)
    .filter((value) => !HEADER_HINTS.includes(value.toLowerCase()));
}

/** Adds new fields and updates existing ones that share the same field name. */
export function mergeFields(current: TemplateField[], incoming: TemplateField[]): {
  fields: TemplateField[];
  added: number;
  updated: number;
} {
  const fields = current.map((field) => ({ ...field }));
  let added = 0;
  let updated = 0;

  for (const field of incoming) {
    const existingIndex = fields.findIndex(
      (item) => item.key === field.key || item.label.toLowerCase() === field.label.toLowerCase()
    );

    if (existingIndex >= 0) {
      const existing = fields[existingIndex];
      fields[existingIndex] = {
        ...existing,
        label: existing.locked ? existing.label : field.label,
        type: existing.locked ? existing.type : field.type,
        section: field.section,
        required: field.required,
        span: field.span,
        placeholder: field.placeholder,
        options: field.options,
        searchable: field.searchable
      };
      updated++;
    } else {
      fields.push(field);
      added++;
    }
  }

  return { fields, added, updated };
}

/** Matches by field name or label so pasted lists are forgiving. */
export function removeFieldsByKeys(
  current: TemplateField[],
  keys: string[]
): { fields: TemplateField[]; removed: string[]; skipped: string[] } {
  const wanted = keys.map((key) => key.trim().toLowerCase()).filter(Boolean);
  const removed: string[] = [];
  const skipped: string[] = [];

  const fields = current.filter((field) => {
    const matches = wanted.includes(field.key.toLowerCase()) || wanted.includes(field.label.toLowerCase());
    if (!matches) return true;
    if (field.locked) {
      skipped.push(field.label);
      return true;
    }
    removed.push(field.label);
    return false;
  });

  return { fields, removed, skipped };
}

/** Starting answers for a blank form. */
export function emptyValueFor(field: TemplateField): string {
  if (field.type === 'select') return field.options?.[0] ?? '';
  if (field.type === 'date' && field.key === 'collection_date') return new Date().toISOString().split('T')[0];
  return '';
}
