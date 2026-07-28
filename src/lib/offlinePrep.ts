/** Cache version — bump when offline pack contents change. */
export const OFFLINE_CACHE_NAME = 'profiloox-survey-v6';
export const OFFLINE_READY_KEY = 'profiloox-offline-ready';
export const ENCODER_NAME_KEY = 'profiloox-encoder-name';

const CORE_ASSETS = [
  '/',
  '/dashboard',
  '/survey',
  '/records',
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

async function collectAssetPaths(origin: string): Promise<string[]> {
  const assetPaths = new Set<string>(CORE_ASSETS);

  for (const path of ['/dashboard', '/survey', '/records', '/']) {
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
    if (result === 'ok' && (path === '/dashboard' || path === '/survey' || path === '/records')) {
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
    if (result === 'ok' && (path === '/dashboard' || path === '/survey' || path === '/records')) {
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
 * Download app files for offline use.
 * Uses Cache API on HTTPS/localhost; falls back to warm-fetch + local template on plain HTTP.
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
