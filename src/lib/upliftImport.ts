import * as XLSX from 'xlsx';
import type { UpliftHousehold } from '@/types/uplift';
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

export function householdsToWorkbook(rows: UpliftHousehold[]): ArrayBuffer {
  const data: Record<string, string>[] = [];
  for (const h of rows) {
    const [yyyy, mm, dd] = (h.birth_date || '').split('-');
    const banks = normalizeFinancialList(h.financial);
    const base = {
      HHID: h.household_id,
      'First Name': h.first_name,
      'Middle Name': h.middle_name,
      'Last Name': h.last_name,
      Ext: h.suffix,
      MM: mm || '',
      DD: dd || '',
      YYYY: yyyy || '',
      Barangay: h.barangay,
      'City/Municipality': h.city_municipality,
      Province: h.province,
      'Other Address': h.other_address,
      Status: h.status,
      'Paid At': h.paid_at,
      'Payout Site': h.payout_site,
      Claimant: h.claimant,
      'Payout Master': h.payout_master,
      'Encoded By': h.encoded_by
    };
    if (!banks.length) {
      data.push({
        ...base,
        Provider: '',
        PCN: '',
        'Account Number': '',
        'Account Name': '',
        Representative: '',
        'Representative Mobile': '',
        Remarks: '',
        Certified: '',
        'Financial Updated By': '',
        'Financial Updated At': ''
      });
      continue;
    }
    for (const f of banks) {
      data.push({
        ...base,
        Provider: f.provider || '',
        PCN: f.pcn || '',
        'Account Number': f.account_number || '',
        'Account Name': f.account_name || '',
        Representative: f.is_representative ? 'Yes' : 'No',
        'Representative Mobile': f.representative_mobile || '',
        Remarks: f.remarks || '',
        Certified: f.certified ? 'Yes' : 'No',
        'Financial Updated By': f.updated_by || '',
        'Financial Updated At': f.updated_at || ''
      });
    }
  }

  const ws = XLSX.utils.json_to_sheet(data);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Households');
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
