import fs from 'fs';
import path from 'path';
import { PublicLink, PublicLinkStore, PublicScope, PUBLIC_SCOPES } from '@/types/auth';
import { createLinkId, createPublicLinkToken } from '@/lib/auth';

const DATA_DIR = path.join(process.cwd(), '.data');
const LINKS_FILE = path.join(DATA_DIR, 'public-links.json');

function ensureDataDir() {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function readStore(): PublicLinkStore {
  try {
    if (!fs.existsSync(LINKS_FILE)) return { links: [] };
    const raw = JSON.parse(fs.readFileSync(LINKS_FILE, 'utf8'));
    const links = Array.isArray(raw?.links) ? raw.links : [];
    return { links: links.map(sanitizeLink).filter(Boolean) as PublicLink[] };
  } catch {
    return { links: [] };
  }
}

function writeStore(store: PublicLinkStore) {
  ensureDataDir();
  fs.writeFileSync(LINKS_FILE, JSON.stringify(store, null, 2), 'utf8');
}

function sanitizeLink(raw: any): PublicLink | null {
  if (!raw || typeof raw !== 'object') return null;
  if (typeof raw.id !== 'string' || typeof raw.token !== 'string') return null;
  const scopes = Array.isArray(raw.scopes)
    ? raw.scopes.filter((s: string) => PUBLIC_SCOPES.includes(s as PublicScope))
    : [...PUBLIC_SCOPES];
  return {
    id: raw.id,
    token: raw.token,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : 'Public access',
    scopes: scopes.length ? scopes : [...PUBLIC_SCOPES],
    expiresAt: typeof raw.expiresAt === 'string' ? raw.expiresAt : null,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    revokedAt: typeof raw.revokedAt === 'string' ? raw.revokedAt : null
  };
}

export function listPublicLinks(): PublicLink[] {
  return readStore().links.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export function findPublicLinkByToken(token: string): PublicLink | null {
  return readStore().links.find((link) => link.token === token) || null;
}

export function findPublicLinkById(id: string): PublicLink | null {
  return readStore().links.find((link) => link.id === id) || null;
}

export function isPublicLinkActive(link: PublicLink): { ok: boolean; reason?: string } {
  if (link.revokedAt) {
    return { ok: false, reason: 'This public link was expired by an admin.' };
  }
  if (link.expiresAt) {
    const exp = new Date(link.expiresAt).getTime();
    if (!Number.isNaN(exp) && Date.now() > exp) {
      return { ok: false, reason: 'This public link has expired.' };
    }
  }
  return { ok: true };
}

export function createPublicLink(input: {
  label?: string;
  expiresAt?: string | null;
  scopes?: PublicScope[];
}): PublicLink {
  const store = readStore();
  const scopes =
    input.scopes?.filter((s) => PUBLIC_SCOPES.includes(s)) ||
    ([...PUBLIC_SCOPES] as PublicScope[]);

  const link: PublicLink = {
    id: createLinkId(),
    token: createPublicLinkToken(),
    label: input.label?.trim() || 'Public access',
    scopes: scopes.length ? scopes : [...PUBLIC_SCOPES],
    expiresAt: input.expiresAt || null,
    createdAt: new Date().toISOString(),
    revokedAt: null
  };

  store.links.unshift(link);
  writeStore(store);
  return link;
}

export function revokePublicLink(id: string): PublicLink | null {
  const store = readStore();
  const link = store.links.find((item) => item.id === id);
  if (!link) return null;
  link.revokedAt = new Date().toISOString();
  writeStore(store);
  return link;
}

export function deletePublicLink(id: string): boolean {
  const store = readStore();
  const next = store.links.filter((item) => item.id !== id);
  if (next.length === store.links.length) return false;
  writeStore({ links: next });
  return true;
}

/** Safe view for API responses (never expose full token list carelessly — token is needed to share). */
export function publicLinkView(link: PublicLink, origin?: string) {
  return {
    ...link,
    active: isPublicLinkActive(link).ok,
    url: origin ? `${origin}/access/${link.token}` : `/access/${link.token}`
  };
}
