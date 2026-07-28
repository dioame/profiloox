/** Cache version — bump when offline pack contents change. */
export const OFFLINE_CACHE_NAME = 'profiloox-survey-v7';
export const OFFLINE_READY_KEY = 'profiloox-offline-ready';
export const ENCODER_NAME_KEY = 'profiloox-encoder-name';
export const UPLIFT_AREA_KEY = 'profiloox-uplift-offline-area';
export const UPLIFT_HOUSEHOLDS_READY_KEY = 'profiloox-uplift-households-ready';
export const UPLIFT_DOWNLOADED_AREAS_KEY = 'profiloox-uplift-downloaded-areas';

export type UpliftAreaFilter = {
  province: string;
  municipality: string;
};

export type UpliftDownloadedArea = UpliftAreaFilter & {
  count: number;
  downloadedAt: string;
};

export type UpliftHouseholdsReadyInfo = {
  readyAt: string;
  province: string;
  municipality: string;
  count: number;
};

function areaKey(area: UpliftAreaFilter): string {
  return `${area.province.trim().toLowerCase()}::${area.municipality.trim().toLowerCase()}`;
}

export function getDownloadedUpliftAreas(): UpliftDownloadedArea[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(UPLIFT_DOWNLOADED_AREAS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as { areas?: UpliftDownloadedArea[] };
      if (Array.isArray(parsed.areas)) {
        return parsed.areas
          .map((a) => ({
            province: String(a.province || '').trim(),
            municipality: String(a.municipality || '').trim(),
            count: Number(a.count || 0),
            downloadedAt: String(a.downloadedAt || '')
          }))
          .filter((a) => a.province || a.municipality);
      }
    }
  } catch {
    /* migrate below */
  }

  // Migrate legacy single-area ready key
  try {
    const raw = localStorage.getItem(UPLIFT_HOUSEHOLDS_READY_KEY);
    if (raw) {
      const legacy = JSON.parse(raw) as UpliftHouseholdsReadyInfo;
      if (legacy?.readyAt && (legacy.province || legacy.municipality)) {
        const migrated: UpliftDownloadedArea[] = [
          {
            province: String(legacy.province || '').trim(),
            municipality: String(legacy.municipality || '').trim(),
            count: Number(legacy.count || 0),
            downloadedAt: String(legacy.readyAt || '')
          }
        ];
        saveDownloadedUpliftAreas(migrated);
        return migrated;
      }
    }
  } catch {
    /* ignore */
  }
  return [];
}

function saveDownloadedUpliftAreas(areas: UpliftDownloadedArea[]): void {
  localStorage.setItem(
    UPLIFT_DOWNLOADED_AREAS_KEY,
    JSON.stringify({ areas, updatedAt: new Date().toISOString() })
  );
}

export function isUpliftMunicipalityDownloaded(area: UpliftAreaFilter): boolean {
  const muni = area.municipality.trim();
  if (!muni) return false;
  const key = areaKey(area);
  return getDownloadedUpliftAreas().some((a) => areaKey(a) === key);
}

export function addDownloadedUpliftArea(area: UpliftAreaFilter, count: number): void {
  const next: UpliftDownloadedArea = {
    province: area.province.trim(),
    municipality: area.municipality.trim(),
    count,
    downloadedAt: new Date().toISOString()
  };
  const existing = getDownloadedUpliftAreas().filter((a) => areaKey(a) !== areaKey(next));
  saveDownloadedUpliftAreas([...existing, next]);
}

export function getStoredUpliftArea(): UpliftAreaFilter {
  if (typeof window === 'undefined') return { province: '', municipality: '' };
  const areas = getDownloadedUpliftAreas();
  if (areas.length) {
    // Prefer last downloaded as "current" focus
    const last = areas[areas.length - 1];
    return { province: last.province, municipality: last.municipality };
  }
  try {
    const raw = localStorage.getItem(UPLIFT_AREA_KEY);
    if (!raw) return { province: '', municipality: '' };
    const parsed = JSON.parse(raw) as Partial<UpliftAreaFilter>;
    return {
      province: String(parsed.province || '').trim(),
      municipality: String(parsed.municipality || '').trim()
    };
  } catch {
    return { province: '', municipality: '' };
  }
}

export function setStoredUpliftArea(area: UpliftAreaFilter): void {
  localStorage.setItem(
    UPLIFT_AREA_KEY,
    JSON.stringify({
      province: area.province.trim(),
      municipality: area.municipality.trim()
    })
  );
}

export function isUpliftHouseholdsReady(): boolean {
  if (typeof window === 'undefined') return false;
  if (getDownloadedUpliftAreas().length > 0) return true;
  try {
    const raw = localStorage.getItem(UPLIFT_HOUSEHOLDS_READY_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as UpliftHouseholdsReadyInfo;
    return Boolean(parsed.readyAt);
  } catch {
    return false;
  }
}

export function markUpliftHouseholdsReady(area: UpliftAreaFilter, count: number): void {
  const payload: UpliftHouseholdsReadyInfo = {
    readyAt: new Date().toISOString(),
    province: area.province.trim(),
    municipality: area.municipality.trim(),
    count
  };
  localStorage.setItem(UPLIFT_HOUSEHOLDS_READY_KEY, JSON.stringify(payload));
  setStoredUpliftArea(area);
  if (area.municipality.trim()) {
    addDownloadedUpliftArea(area, count);
  }
}

export function clearUpliftHouseholdsReady(): void {
  localStorage.removeItem(UPLIFT_HOUSEHOLDS_READY_KEY);
  localStorage.removeItem(UPLIFT_AREA_KEY);
  localStorage.removeItem(UPLIFT_DOWNLOADED_AREAS_KEY);
}

export function getUpliftHouseholdsReadyInfo(): UpliftHouseholdsReadyInfo | null {
  if (typeof window === 'undefined') return null;
  const areas = getDownloadedUpliftAreas();
  if (areas.length) {
    const total = areas.reduce((sum, a) => sum + (a.count || 0), 0);
    const last = areas[areas.length - 1];
    return {
      readyAt: last.downloadedAt || new Date().toISOString(),
      province: last.province,
      municipality: last.municipality,
      count: total
    };
  }
  try {
    const raw = localStorage.getItem(UPLIFT_HOUSEHOLDS_READY_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as UpliftHouseholdsReadyInfo;
  } catch {
    return null;
  }
}

const CORE_ASSETS = [
  '/',
  '/dashboard',
  '/survey',
  '/records',
  '/uplift',
  '/manifest.json',
  '/profiloo.png',
  '/favicon.ico',
  '/sw.js'
];

export type OfflinePrepProgress = {
  total: number;
  done: number;
  current: string;
  percent: number;
  mode?: 'cache' | 'http';
};

export type OfflineReadyInfo = {
  cacheName: string;
  readyAt: string;
  mode: 'cache' | 'http';
};

/** Cache API + service workers need a secure context (HTTPS or localhost). */
export function canUseCacheApi(): boolean {
  if (typeof window === 'undefined') return false;
  return Boolean(window.isSecureContext && typeof caches !== 'undefined');
}

export function isOfflinePackReady(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(OFFLINE_READY_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as OfflineReadyInfo;
    return parsed.cacheName === OFFLINE_CACHE_NAME && Boolean(parsed.readyAt);
  } catch {
    return false;
  }
}

export function markOfflinePackReady(mode: 'cache' | 'http'): void {
  const payload: OfflineReadyInfo = {
    cacheName: OFFLINE_CACHE_NAME,
    readyAt: new Date().toISOString(),
    mode
  };
  localStorage.setItem(OFFLINE_READY_KEY, JSON.stringify(payload));
}

export function clearOfflinePackReady(): void {
  localStorage.removeItem(OFFLINE_READY_KEY);
}

export function getStoredEncoderName(): string {
  if (typeof window === 'undefined') return '';
  return (localStorage.getItem(ENCODER_NAME_KEY) || '').trim();
}

export function setStoredEncoderName(name: string): void {
  localStorage.setItem(ENCODER_NAME_KEY, name.trim());
}

function isCacheableBuildAsset(pathname: string): boolean {
  if (!pathname.startsWith('/_next/')) return true;
  // Image optimizer endpoint needs ?url=&w=&q= — bare /_next/image always 400s
  if (pathname === '/_next/image' || pathname.startsWith('/_next/image/')) return false;
  // Data / flight endpoints are request-specific
  if (pathname.startsWith('/_next/data/')) return false;
  return true;
}

function extractBuildUrls(html: string, origin: string): string[] {
  const found = new Set<string>();
  const patterns = [
    /(?:src|href)=["'](\/_next\/[^"']+)["']/g,
    /["'](\/_next\/static\/[^"']+)["']/g
  ];

  for (const re of patterns) {
    let match: RegExpExecArray | null;
    while ((match = re.exec(html))) {
      try {
        const absolute = new URL(match[1], origin).pathname;
        if (absolute.startsWith('/_next/') && isCacheableBuildAsset(absolute)) {
          found.add(absolute);
        }
      } catch {
        /* ignore bad urls */
      }
    }
  }

  return Array.from(found);
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!canUseCacheApi() || !('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await reg.update().catch(() => undefined);
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

async function fetchAsset(path: string): Promise<'ok' | 'skip'> {
  if (!isCacheableBuildAsset(path)) return 'skip';

  const res = await fetch(path, {
    cache: 'reload',
    credentials: 'same-origin',
    redirect: 'manual'
  });

  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    return 'skip';
  }
  if (!res.ok) {
    // 400 on optimizer / bad static refs — skip instead of failing the whole pack
    if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) {
      return 'skip';
    }
    throw new Error(`Could not download ${path} (${res.status})`);
  }

  await res.arrayBuffer();
  return 'ok';
}

async function putInCache(cache: Cache, path: string): Promise<'ok' | 'skip'> {
  if (!isCacheableBuildAsset(path)) return 'skip';

  const res = await fetch(path, {
    cache: 'reload',
    credentials: 'same-origin',
    redirect: 'manual'
  });

  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    return 'skip';
  }
  if (!res.ok) {
    if (res.status === 400 || res.status === 401 || res.status === 403 || res.status === 404) {
      return 'skip';
    }
    throw new Error(`Could not download ${path} (${res.status})`);
  }

  const buffer = await res.clone().arrayBuffer();
  const cached = new Response(buffer, {
    status: res.status,
    statusText: res.statusText,
    headers: res.headers
  });
  await cache.put(path, cached);
  return 'ok';
}

async function syncActiveTemplate(): Promise<void> {
  try {
    const tplRes = await fetch('/api/template/active', { cache: 'no-store' });
    if (!tplRes.ok) return;
    const data = await tplRes.json();
    if (data.success && data.template) {
      const { saveTemplate } = await import('@/lib/template');
      saveTemplate(data.template);
    }
  } catch {
    /* optional */
  }
}

/** Download uplift households into IndexedDB in chunks (optional if no uplift access). */
async function syncUpliftHouseholds(
  onProgress?: (progress: OfflinePrepProgress) => void,
  area?: UpliftAreaFilter,
  options?: { append?: boolean }
): Promise<number> {
  try {
    const { clearLocalUpliftHouseholds, bulkPutLocalUplift } = await import('@/db/indexedDB');
    const { UPLIFT_DOWNLOAD_CHUNK } = await import('@/constants/uplift');

    const province = (area?.province || '').trim();
    const municipality = (area?.municipality || '').trim();
    const areaLabel = [municipality, province].filter(Boolean).join(', ') || 'all areas';
    const append = Boolean(options?.append);

    let page = 1;
    let totalPages = 1;
    let total = 0;
    let first = true;

    while (page <= totalPages) {
      onProgress?.({
        total: Math.max(totalPages, 1),
        done: page - 1,
        current: `Uplift households · ${areaLabel} (page ${page})…`,
        percent: Math.round(((page - 1) / Math.max(totalPages, 1)) * 100),
        mode: canUseCacheApi() ? 'cache' : 'http'
      });

      const qs = new URLSearchParams({
        page: String(page),
        pageSize: String(UPLIFT_DOWNLOAD_CHUNK)
      });
      if (province) qs.set('province', province);
      if (municipality) qs.set('municipality', municipality);

      const res = await fetch(`/api/uplift/download-pack?${qs}`, {
        cache: 'no-store',
        credentials: 'same-origin'
      });
      if (res.status === 401 || res.status === 403) return 0;
      if (!res.ok) return 0;
      const data = await res.json();
      if (!data.success) return 0;

      if (first && !append) {
        await clearLocalUpliftHouseholds();
        first = false;
      } else {
        first = false;
      }

      total = Number(data.total || 0);
      totalPages = Number(data.totalPages || 1);
      if (Array.isArray(data.items) && data.items.length) {
        await bulkPutLocalUplift(data.items);
      }

      if (data.done || page >= totalPages) break;
      page += 1;
    }

    if (area) setStoredUpliftArea(area);

    onProgress?.({
      total: Math.max(totalPages, 1),
      done: totalPages,
      current: total
        ? `${append ? 'Added' : 'Cached'} ${total.toLocaleString()} households (${areaLabel})`
        : `No uplift households for ${areaLabel}`,
      percent: 100,
      mode: canUseCacheApi() ? 'cache' : 'http'
    });

    return total;
  } catch {
    return 0;
  }
}

async function collectAssetPaths(origin: string): Promise<string[]> {
  const assetPaths = new Set<string>(CORE_ASSETS);

  for (const path of ['/dashboard', '/survey', '/records', '/uplift', '/']) {
    try {
      const res = await fetch(path, {
        cache: 'reload',
        credentials: 'same-origin',
        redirect: 'manual'
      });
      if (!res.ok || res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
        continue;
      }
      const html = await res.text();
      for (const asset of extractBuildUrls(html, origin)) {
        assetPaths.add(asset);
      }
    } catch {
      /* continue */
    }
  }

  return Array.from(assetPaths);
}

/**
 * HTTP / non-secure hosts (e.g. http://172.x.x.x) cannot use Cache API.
 * Still warm-fetch pages + store the survey template on-device.
 */
async function downloadHttpWarmPack(
  urls: string[],
  onProgress?: (progress: OfflinePrepProgress) => void
): Promise<void> {
  let done = 0;
  let okModules = 0;

  for (const path of urls) {
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100),
      mode: 'http'
    });

    const result = await fetchAsset(path);
    if (result === 'ok' && (path === '/dashboard' || path === '/survey' || path === '/records' || path === '/uplift')) {
      okModules += 1;
    }

    done += 1;
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100),
      mode: 'http'
    });
  }

  if (okModules < 1) {
    throw new Error(
      'Could not prepare app pages. Stay online and confirm this link includes Survey, Dashboard, or Records.'
    );
  }

  markOfflinePackReady('http');
}

async function downloadCachePack(
  urls: string[],
  onProgress?: (progress: OfflinePrepProgress) => void
): Promise<void> {
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  let done = 0;
  let cachedAppPages = 0;

  for (const path of urls) {
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100),
      mode: 'cache'
    });

    const result = await putInCache(cache, path);
    if (result === 'ok' && (path === '/dashboard' || path === '/survey' || path === '/records' || path === '/uplift')) {
      cachedAppPages += 1;
    }

    done += 1;
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100),
      mode: 'cache'
    });
  }

  const keys = await cache.keys();
  const keyPaths = keys.map((req) => new URL(req.url).pathname);
  const hasShell = keyPaths.includes('/') || keyPaths.includes('/manifest.json');
  const hasModule =
    keyPaths.includes('/dashboard') ||
    keyPaths.includes('/survey') ||
    keyPaths.includes('/records') ||
    keyPaths.includes('/uplift') ||
    cachedAppPages > 0;
  const hasChunks = keyPaths.some((p) => p.startsWith('/_next/'));

  if (!hasShell || !hasModule || !hasChunks) {
    throw new Error(
      'Offline pack incomplete. Stay online, confirm your access includes Survey or Dashboard, then retry.'
    );
  }

  markOfflinePackReady('cache');
}

/**
 * Download app files for offline use (pages, chunks, template).
 * Household master data is NOT included — use downloadUpliftAreaPack on /uplift.
 */
export async function downloadOfflinePack(
  onProgress?: (progress: OfflinePrepProgress) => void
): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('Offline pack can only be prepared in the browser.');
  }

  await ensureServiceWorker();
  await syncActiveTemplate();

  const origin = window.location.origin;
  const urls = await collectAssetPaths(origin);

  onProgress?.({
    total: urls.length,
    done: 0,
    current: 'Preparing…',
    percent: 0,
    mode: canUseCacheApi() ? 'cache' : 'http'
  });

  if (canUseCacheApi()) {
    await downloadCachePack(urls, onProgress);
    return;
  }

  // Plain HTTP server (common LAN deploy): Cache API is blocked by the browser.
  await downloadHttpWarmPack(urls, onProgress);
}

/** Download household master data for a province/city (Uplift only). Appends to existing packs. */
export async function downloadUpliftAreaPack(
  area: UpliftAreaFilter,
  onProgress?: (progress: OfflinePrepProgress) => void
): Promise<number> {
  const province = area.province.trim();
  const municipality = area.municipality.trim();
  if (!municipality) {
    throw new Error('Select a city / municipality to download.');
  }
  if (isUpliftMunicipalityDownloaded({ province, municipality })) {
    throw new Error(
      `${municipality}${province ? `, ${province}` : ''} is already downloaded on this device.`
    );
  }

  const alreadyHasPack = getDownloadedUpliftAreas().length > 0 || isUpliftHouseholdsReady();
  setStoredUpliftArea({ province, municipality });
  const total = await syncUpliftHouseholds(onProgress, { province, municipality }, {
    append: alreadyHasPack
  });
  markUpliftHouseholdsReady({ province, municipality }, total);
  return total;
}
