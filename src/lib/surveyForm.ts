import { SurveyRecord, SurveyTemplate } from '@/types';
import { emptyValueFor } from '@/lib/template';
import { saveLocalRecord, updateRecordSyncStatus } from '@/db/indexedDB';

export function generateRecordId(): string {
  const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const randomHex = Math.floor(1000 + Math.random() * 9000).toString();
  return `REC-${dateStr}-${randomHex}`;
}

export function buildBlankForm(template: SurveyTemplate): Record<string, string> {
  const values: Record<string, string> = { record_id: generateRecordId() };
  for (const field of template.fields) {
    if (field.key === 'record_id') continue;
    values[field.key] = emptyValueFor(field);
  }
  return values;
}

export interface SaveSurveyResult {
  record: SurveyRecord;
  uploaded: boolean;
}

/** Save on device first, then send to central office when online. */
export async function saveSurveyRecord(
  template: SurveyTemplate,
  formData: Record<string, string>,
  isOnline: boolean
): Promise<SaveSurveyResult> {
  const answers: Record<string, string> = {};
  for (const field of template.fields) {
    if (field.key === 'record_id') continue;
    answers[field.key] = String(formData[field.key] ?? '').trim();
  }

  const record: SurveyRecord = {
    ...answers,
    record_id: formData.record_id || generateRecordId(),
    collection_date: answers.collection_date || new Date().toISOString().split('T')[0],
    sync_status: 'pending',
    created_at: new Date().toISOString()
  };

  await saveLocalRecord(record);

  let uploaded = false;
  if (isOnline) {
    try {
      const res = await fetch('/api/records', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(record)
      });
      const resData = await res.json();
      if (resData.success) {
        await updateRecordSyncStatus(record.record_id, 'synced');
        uploaded = true;
      }
    } catch (err) {
      console.warn('Upload postponed, record kept on this device:', err);
    }
  }

  return { record, uploaded };
}

export function validateRequiredFields(
  template: SurveyTemplate,
  formData: Record<string, string>
): string[] {
  return template.fields
    .filter((field) => field.required && !field.readOnly && !String(formData[field.key] ?? '').trim())
    .map((field) => field.label);
}
