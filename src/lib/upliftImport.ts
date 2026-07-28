import * as XLSX from 'xlsx';
import fs from 'fs';
import path from 'path';
import type { UpliftFinancial, UpliftHousehold } from '@/types/uplift';
import { normalizeFinancialList } from '@/types/uplift';

function cell(row: Record<string, unknown>, ...keys: string[]): string {
  for (const key of keys) {
    const val = row[key];
    if (val != null && String(val).trim() !== '') return String(val).trim();
  }
  return '';
}

function pad2(n: string | number): string {
  return String(n).padStart(2, '0');
}

function buildBirthDate(mm: string, dd: string, yyyy: string): string {
  if (!mm || !dd || !yyyy) return '';
  const y = yyyy.length === 2 ? `19${yyyy}` : yyyy;
  return `${y}-${pad2(mm)}-${pad2(dd)}`;
}

/**
 * UpliftPay household workbooks use a 2-row header:
 * Row 0: group labels (HHID, Household Head, Date of Birth, …)
 * Row 1: sub headers (First Name, Middle Name, …, MM, DD, YYYY)
 * Data starts at row 2.
 */
export function parseUpliftWorkbook(
  buffer: ArrayBuffer | Buffer,
  importBatch: string
): Omit<UpliftHousehold, 'financial' | 'sync_status'>[] {
  const wb = XLSX.read(buffer, { type: 'buffer', cellDates: false });
  const sheetName = wb.SheetNames.find((n) => n.toLowerCase().includes('household')) || wb.SheetNames[0];
  if (!sheetName) return [];

  const sheet = wb.Sheets[sheetName];
  const matrix = XLSX.utils.sheet_to_json<(string | number | null)[]>(sheet, {
    header: 1,
    defval: '',
    raw: false
  });

  if (matrix.length < 3) return [];

  const header0 = (matrix[0] || []).map((c) => String(c || '').trim());
  const header1 = (matrix[1] || []).map((c) => String(c || '').trim());

  // Build column index map from the two header rows
  const col: Record<string, number> = {};
  for (let i = 0; i < Math.max(header0.length, header1.length); i++) {
    const h0 = header0[i]?.toLowerCase() || '';
    const h1 = header1[i]?.toLowerCase() || '';

    if (h0 === 'hhid' || h1 === 'hhid') col.hhid = i;
    if (h1 === 'first name') col.first_name = i;
    if (h1 === 'middle name') col.middle_name = i;
    if (h1 === 'last name') col.last_name = i;
    if (h1 === 'ext' || h1 === 'suffix') col.suffix = i;
    if (h1 === 'mm') col.mm = i;
    if (h1 === 'dd') col.dd = i;
    if (h1 === 'yyyy') col.yyyy = i;
    if (h0 === 'barangay' || h1 === 'barangay') col.barangay = i;
    if (h0.includes('city') || h0.includes('municipality') || h1.includes('city')) col.city = i;
    if (h0 === 'province' || h1 === 'province') col.province = i;
    if (h0.includes('other address') || h1.includes('other address')) col.other_address = i;
    if (h0 === 'status' || h1 === 'status') col.status = i;
    if (h0 === 'paid at' || h1 === 'paid at') col.paid_at = i;
    if (h0 === 'payout site' || h1 === 'payout site') col.payout_site = i;
    if (h0 === 'claimant' || h1 === 'claimant') col.claimant = i;
    if (h0 === 'payout master' || h1 === 'payout master') col.payout_master = i;
    if (h0 === 'encoded by' || h1 === 'encoded by') col.encoded_by = i;
  }

  const now = new Date().toISOString();
  const out: Omit<UpliftHousehold, 'financial' | 'sync_status'>[] = [];

  const at = (row: (string | number | null)[], idx: number | undefined) =>
    idx == null ? '' : String(row[idx] ?? '').trim();

  for (let r = 2; r < matrix.length; r++) {
    const row = matrix[r] || [];
    const household_id = at(row, col.hhid);
    if (!household_id) continue;

    const birth_date = buildBirthDate(at(row, col.mm), at(row, col.dd), at(row, col.yyyy));

    out.push({
      household_id,
      first_name: at(row, col.first_name).toUpperCase(),
      middle_name: at(row, col.middle_name).toUpperCase(),
      last_name: at(row, col.last_name).toUpperCase(),
      suffix: at(row, col.suffix).toUpperCase(),
      birth_date,
      barangay: at(row, col.barangay).toUpperCase(),
      city_municipality: at(row, col.city).toUpperCase(),
      province: at(row, col.province).toUpperCase(),
      other_address: at(row, col.other_address).toUpperCase(),
      status: at(row, col.status),
      paid_at: at(row, col.paid_at),
      payout_site: at(row, col.payout_site),
      claimant: at(row, col.claimant),
      payout_master: at(row, col.payout_master),
      encoded_by: at(row, col.encoded_by),
      import_batch: importBatch,
      imported_at: now,
      updated_at: now
    });
  }

  return out;
}

const UPLIFT_TEMPLATE_CANDIDATES = [
  path.join(process.cwd(), 'templates', 'UPLIFT_TEMPLATE.xlsx'),
  path.join(process.cwd(), 'data', 'UPLIFT_TEMPLATE.xlsx')
];

function resolveUpliftTemplatePath(): string {
  for (const p of UPLIFT_TEMPLATE_CANDIDATES) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error(
    `Uplift export template not found. Place UPLIFT_TEMPLATE.xlsx in /templates or /data.`
  );
}

const INTAKE_SHEET = 'Offline Intake';
/** First data row in Offline Intake (1-based Excel row 6). */
const INTAKE_DATA_START_ROW = 5;

function mostCommon(values: string[]): string {
  const counts = new Map<string, number>();
  for (const v of values) {
    const key = v.trim();
    if (!key) continue;
    counts.set(key, (counts.get(key) || 0) + 1);
  }
  let best = '';
  let bestN = 0;
  counts.forEach((n, k) => {
    if (n > bestN) {
      best = k;
      bestN = n;
    }
  });
  return best;
}

function toCollectionDate(iso?: string): Date {
  if (iso) {
    const d = new Date(iso);
    if (!Number.isNaN(d.getTime())) return d;
  }
  return new Date();
}

function formatYmd(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

function formatRecordId(d: Date, rowIndex1Based: number): string {
  return `OFF-${d.getFullYear()}${pad2(d.getMonth() + 1)}${pad2(d.getDate())}-${String(rowIndex1Based).padStart(4, '0')}`;
}

function syncStatusLabel(status?: string): string {
  if (status === 'pending' || status === 'error') return 'In Queue';
  if (status === 'synced') return 'Submitted';
  return 'Not Submitted';
}

function encoderNotes(f: UpliftFinancial | null): string {
  if (!f) return '';
  const parts: string[] = [];
  if (f.remarks?.trim()) parts.push(f.remarks.trim());
  if (f.is_representative) {
    parts.push(
      `Representative${f.representative_relationship ? ` (${f.representative_relationship})` : ''}`
    );
    if (f.representative_mobile?.trim()) {
      parts.push(`Mobile: ${f.representative_mobile.trim()}`);
    }
  }
  return parts.join(' | ');
}

function setCell(ws: XLSX.WorkSheet, row: number, col: number, value: string | number | Date) {
  const addr = XLSX.utils.encode_cell({ r: row, c: col });
  if (value instanceof Date) {
    ws[addr] = { t: 'd', v: value, z: 'yyyy-mm-dd' };
    return;
  }
  if (typeof value === 'number') {
    ws[addr] = { t: 'n', v: value };
    return;
  }
  ws[addr] = { t: 's', v: String(value ?? '') };
}

type IntakeRow = {
  collectionDate: Date;
  encoderName: string;
  beneficiaryId: string;
  pcn: string;
  lastName: string;
  firstName: string;
  middleName: string;
  suffix: string;
  birthDate: string;
  mobile: string;
  hasExistingFsp: 'Yes' | 'No';
  nominatedFsp: string;
  fspAccountName: string;
  fspAccountNo: string;
  notes: string;
  syncStatus: string;
  province: string;
  municipality: string;
};

function flattenForIntake(rows: UpliftHousehold[]): IntakeRow[] {
  const out: IntakeRow[] = [];
  for (const h of rows) {
    const banks = normalizeFinancialList(h.financial);
    if (!banks.length) {
      out.push({
        collectionDate: toCollectionDate(h.updated_at || h.imported_at),
        encoderName: h.encoded_by || '',
        beneficiaryId: h.household_id,
        pcn: '',
        lastName: h.last_name,
        firstName: h.first_name,
        middleName: h.middle_name,
        suffix: h.suffix,
        birthDate: h.birth_date,
        mobile: '',
        hasExistingFsp: 'No',
        nominatedFsp: '',
        fspAccountName: '',
        fspAccountNo: '',
        notes: '',
        syncStatus: syncStatusLabel(h.sync_status),
        province: h.province,
        municipality: h.city_municipality
      });
      continue;
    }
    for (const f of banks) {
      out.push({
        collectionDate: toCollectionDate(f.updated_at || h.updated_at),
        encoderName: f.updated_by || h.encoded_by || '',
        beneficiaryId: h.household_id,
        pcn: f.pcn || '',
        lastName: h.last_name,
        firstName: h.first_name,
        middleName: h.middle_name,
        suffix: h.suffix,
        birthDate: h.birth_date,
        mobile: f.is_representative ? f.representative_mobile || '' : '',
        hasExistingFsp: 'Yes',
        nominatedFsp: f.provider || '',
        fspAccountName: f.account_name || '',
        fspAccountNo: f.account_number || '',
        notes: encoderNotes(f),
        syncStatus: syncStatusLabel(h.sync_status),
        province: h.province,
        municipality: h.city_municipality
      });
    }
  }
  return out;
}

/**
 * Export using data/UPLIFT_TEMPLATE.xlsx (Offline Intake + Reference Lists).
 * One Offline Intake row per nominated FSP (or one row with Has_Existing_FSP=No).
 */
export function householdsToWorkbook(rows: UpliftHousehold[]): ArrayBuffer {
  const templatePath = resolveUpliftTemplatePath();
  const templateBuf = fs.readFileSync(templatePath);
  const wb = XLSX.read(templateBuf, {
    type: 'buffer',
    cellStyles: true,
    cellFormula: true,
    cellNF: true
  });

  const ws = wb.Sheets[INTAKE_SHEET];
  if (!ws) {
    throw new Error(`Sheet "${INTAKE_SHEET}" missing from Uplift template.`);
  }

  const intakeRows = flattenForIntake(rows);
  const province = mostCommon(intakeRows.map((r) => r.province));
  const municipality = mostCommon(intakeRows.map((r) => r.municipality));

  // Activity location header (Excel row 3): Region | Province | Municipality / City
  setCell(ws, 2, 5, province); // F3 — Province value
  setCell(ws, 2, 11, municipality); // L3 — Municipality / City value

  intakeRows.forEach((row, i) => {
    const r = INTAKE_DATA_START_ROW + i;
    const seq = i + 1;
    setCell(ws, r, 0, formatRecordId(row.collectionDate, seq)); // Record_ID
    setCell(ws, r, 1, formatYmd(row.collectionDate)); // Collection_Date
    setCell(ws, r, 2, row.encoderName); // Encoder_Name
    setCell(ws, r, 3, row.beneficiaryId); // Beneficiary_ID (HHID)
    setCell(ws, r, 4, row.pcn); // PCN_or_ePhilID
    setCell(ws, r, 5, row.lastName);
    setCell(ws, r, 6, row.firstName);
    setCell(ws, r, 7, row.middleName);
    setCell(ws, r, 8, row.suffix);
    setCell(ws, r, 9, row.birthDate); // Birth_Date
    setCell(ws, r, 10, ''); // Sex (not in household master)
    setCell(ws, r, 11, row.mobile); // Mobile_Number
    setCell(ws, r, 12, 'Preloaded beneficiary master list'); // ID_Verification_Method
    setCell(ws, r, 13, row.hasExistingFsp); // Has_Existing_FSP
    setCell(ws, r, 14, row.nominatedFsp); // Nominated_FSP
    setCell(ws, r, 15, row.fspAccountName); // FSP_Account_Name
    setCell(ws, r, 16, row.fspAccountNo); // FSP_Account_No_or_Mobile
    setCell(ws, r, 17, row.notes); // Encoder_Notes
    // Leave quality-check formula columns (S–V) as in template when present
    setCell(ws, r, 22, row.syncStatus); // Sync_Status
  });

  const lastRow = Math.max(INTAKE_DATA_START_ROW + Math.max(intakeRows.length, 1) - 1, 505);
  if (!ws['!ref']) {
    ws['!ref'] = `A1:AB${lastRow + 1}`;
  } else {
    const range = XLSX.utils.decode_range(ws['!ref']);
    range.e.r = Math.max(range.e.r, lastRow);
    range.e.c = Math.max(range.e.c, 27);
    ws['!ref'] = XLSX.utils.encode_range(range);
  }

  return XLSX.write(wb, { type: 'array', bookType: 'xlsx' }) as ArrayBuffer;
}

export function singleHouseholdToWorkbook(h: UpliftHousehold): ArrayBuffer {
  return householdsToWorkbook([h]);
}

/** Validate a data-URL image is within max bytes (decoded). */
export function validateCardDataUrl(dataUrl: string, maxBytes: number): string | null {
  if (!dataUrl) return null;
  if (!dataUrl.startsWith('data:image/')) {
    return 'Card image must be an image file (JPG, PNG, or WEBP).';
  }
  const comma = dataUrl.indexOf(',');
  if (comma < 0) return 'Invalid image data.';
  const b64 = dataUrl.slice(comma + 1);
  const bytes = Math.floor((b64.length * 3) / 4);
  if (bytes > maxBytes) {
    return `Image must be ${Math.round(maxBytes / (1024 * 1024))} MB or smaller.`;
  }
  return null;
}

// silence unused helper in case tree-shaking complains on cell
void cell;
