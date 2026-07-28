export type AccessRole = 'admin' | 'public' | 'anonymous';

export type PublicScope = 'dashboard' | 'survey' | 'records' | 'uplift';

export const PUBLIC_SCOPES: PublicScope[] = ['dashboard', 'survey', 'records', 'uplift'];

export const ADMIN_COOKIE = 'px_admin';
export const PUBLIC_COOKIE = 'px_public';

export interface AdminSessionPayload {
  typ: 'admin';
  sub: string;
  exp: number;
}

export interface PublicSessionPayload {
  typ: 'public';
  linkId: string;
  label: string;
  scopes: PublicScope[];
  /** Absolute expiry for this browser session cookie */
  exp: number;
  /** Link-level expiry (null = no expiry until admin revokes) */
  linkExpiresAt: string | null;
}

export interface PublicLink {
  id: string;
  token: string;
  label: string;
  scopes: PublicScope[];
  /** ISO date or null for never */
  expiresAt: string | null;
  createdAt: string;
  revokedAt: string | null;
}

export interface PublicLinkStore {
  links: PublicLink[];
}

export function getAdminUsername(): string {
  return (process.env.ADMIN_USERNAME || '').trim();
}

export function getAdminPassword(): string {
  return (process.env.ADMIN_PASSWORD || '').trim();
}

export function getSessionSecret(): string {
  const fromSession = process.env.SESSION_SECRET;
  const fromPassword = process.env.ADMIN_PASSWORD;
  const secret = (fromSession || fromPassword || 'profiloox-dev-secret-change-me').trim();
  return secret || 'profiloox-dev-secret-change-me';
}

export function adminCredentialsConfigured(): boolean {
  return Boolean(getAdminUsername() && getAdminPassword());
}
