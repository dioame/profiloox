import fs from 'fs';
import path from 'path';
import { SurveyTemplate } from '@/types';
import { sanitizeTemplate } from '@/lib/template';
import { createDefaultTemplate } from '@/constants/template';

const DATA_DIR = path.join(process.cwd(), '.data');
const TEMPLATE_FILE = path.join(DATA_DIR, 'active-template.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

export function readActiveTemplate(): SurveyTemplate {
  try {
    if (!fs.existsSync(TEMPLATE_FILE)) {
      return createDefaultTemplate();
    }
    const raw = JSON.parse(fs.readFileSync(TEMPLATE_FILE, 'utf8'));
    return sanitizeTemplate(raw);
  } catch {
    return createDefaultTemplate();
  }
}

export function writeActiveTemplate(template: SurveyTemplate): SurveyTemplate {
  ensureDataDir();
  const stamped = sanitizeTemplate({
    ...template,
    updated_at: new Date().toISOString()
  });
  fs.writeFileSync(TEMPLATE_FILE, JSON.stringify(stamped, null, 2), 'utf8');
  return stamped;
}
