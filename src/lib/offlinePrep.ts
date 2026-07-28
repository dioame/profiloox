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
};

export function isOfflinePackReady(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const raw = localStorage.getItem(OFFLINE_READY_KEY);
    if (!raw) return false;
    const parsed = JSON.parse(raw) as { cacheName?: string; readyAt?: string };
    return parsed.cacheName === OFFLINE_CACHE_NAME && Boolean(parsed.readyAt);
  } catch {
    return false;
  }
}

export function markOfflinePackReady(): void {
  localStorage.setItem(
    OFFLINE_READY_KEY,
    JSON.stringify({ cacheName: OFFLINE_CACHE_NAME, readyAt: new Date().toISOString() })
  );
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
        if (absolute.startsWith('/_next/')) found.add(absolute);
      } catch {
        /* ignore bad urls */
      }
    }
  }

  return Array.from(found);
}

async function ensureServiceWorker(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  try {
    const reg = await navigator.serviceWorker.register('/sw.js');
    await reg.update().catch(() => undefined);
    await navigator.serviceWorker.ready;
    return reg;
  } catch {
    return null;
  }
}

async function putInCache(cache: Cache, path: string): Promise<'ok' | 'skip'> {
  const res = await fetch(path, {
    cache: 'reload',
    credentials: 'same-origin',
    redirect: 'manual'
  });

  // Opaque redirect (303 to login) or error — skip scoped pages
  if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
    return 'skip';
  }
  if (!res.ok) {
    if (res.status === 401 || res.status === 403 || res.status === 404) return 'skip';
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

/**
 * Download and cache the PWA shell + Next.js chunks needed for offline survey work.
 * Throws if any required asset fails.
 */
export async function downloadOfflinePack(
  onProgress?: (progress: OfflinePrepProgress) => void
): Promise<void> {
  if (typeof window === 'undefined') {
    throw new Error('Offline pack can only be prepared in the browser.');
  }

  await ensureServiceWorker();

  const origin = window.location.origin;
  const pagePaths = [...CORE_ASSETS];
  const assetPaths = new Set<string>(pagePaths);

  // Discover hashed Next.js assets from each app page HTML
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
      // Also store this HTML while we have it
      const buffer = new TextEncoder().encode(html);
      const cacheEarly = await caches.open(OFFLINE_CACHE_NAME);
      await cacheEarly.put(
        path,
        new Response(buffer, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' }
        })
      );
    } catch {
      /* page may be auth-gated differently; continue with others */
    }
  }

  // Pull active template for this device while online
  try {
    const tplRes = await fetch('/api/template/active', { cache: 'no-store' });
    if (tplRes.ok) {
      const data = await tplRes.json();
      if (data.success && data.template) {
        const { saveTemplate } = await import('@/lib/template');
        saveTemplate(data.template);
      }
    }
  } catch {
    /* template optional if endpoint unavailable */
  }

  const urls = Array.from(assetPaths);
  const cache = await caches.open(OFFLINE_CACHE_NAME);
  let done = 0;
  let cachedAppPages = 0;

  for (const path of urls) {
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100)
    });

    const result = await putInCache(cache, path);
    if (result === 'ok' && (path === '/dashboard' || path === '/survey' || path === '/records')) {
      cachedAppPages += 1;
    }
    if (result === 'ok' && path.startsWith('/_next/')) {
      // counted via done
    }

    done += 1;
    onProgress?.({
      total: urls.length,
      done,
      current: path,
      percent: Math.round((done / Math.max(urls.length, 1)) * 100)
    });
  }

  // Must have shell + at least one app module + some build assets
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

  markOfflinePackReady();
}
