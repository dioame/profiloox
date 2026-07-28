'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileText,
  Database,
  Menu,
  X,
  SlidersHorizontal,
  Sun,
  Moon,
  LogOut,
  LogIn,
  Wallet
} from 'lucide-react';
import SyncBadge from './SyncBadge';
import { PublicScope } from '@/types/auth';

type NavigationProps = {
  variant?: 'app' | 'landing';
};

type AuthState = {
  role: 'admin' | 'public' | 'anonymous';
  scopes: PublicScope[];
  label?: string;
  username?: string;
};

export default function Navigation({ variant = 'app' }: NavigationProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [isOnline, setIsOnline] = useState(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [auth, setAuth] = useState<AuthState>({ role: 'anonymous', scopes: [] });
  const isLanding = variant === 'landing';
  const isPublic = auth.role === 'public';
  const isAdmin = auth.role === 'admin';

  useEffect(() => {
    setMounted(true);
    if (typeof window === 'undefined') return;

    setIsOnline(navigator.onLine);
    const savedTheme = (localStorage.getItem('app-theme') as 'light' | 'dark') || 'light';
    setTheme(savedTheme);
    document.documentElement.setAttribute('data-theme', savedTheme);

    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);

    if ('serviceWorker' in navigator) {
      navigator.serviceWorker
        .register('/sw.js')
        .then((reg) => {
          reg.update().catch(() => undefined);
        })
        .catch((err) => console.error('Offline mode could not be prepared:', err));

      // After a deploy, the new SW claims the page — reload once to load matching chunks
      let refreshing = false;
      const reloadOnce = () => {
        if (refreshing) return;
        refreshing = true;
        const key = 'profiloox-chunk-reload';
        const last = sessionStorage.getItem(key);
        const now = String(Date.now());
        // Avoid reload loops: at most once per 15s
        if (last && Date.now() - Number(last) < 15000) return;
        sessionStorage.setItem(key, now);
        window.location.reload();
      };

      navigator.serviceWorker.addEventListener('controllerchange', reloadOnce);

      // Recover from stale deployments: old HTML requesting missing chunk hashes
      window.addEventListener('unhandledrejection', (event) => {
        const msg = String(event.reason?.message || event.reason || '');
        if (/Loading chunk [\d]+ failed|ChunkLoadError/i.test(msg)) {
          event.preventDefault();
          reloadOnce();
        }
      });

      window.addEventListener('error', (event) => {
        const msg = String(event.message || '');
        if (/Loading chunk [\d]+ failed|ChunkLoadError/i.test(msg)) {
          reloadOnce();
        }
      });
    }

    (async () => {
      try {
        const res = await fetch('/api/auth/me');
        const data = await res.json();
        if (data.role === 'admin') {
          setAuth({
            role: 'admin',
            scopes: ['dashboard', 'survey', 'records', 'uplift'],
            username: data.username
          });
        } else if (data.role === 'public') {
          setAuth({
            role: 'public',
            scopes: data.scopes || ['dashboard', 'survey', 'records', 'uplift'],
            label: data.label
          });
        } else {
          setAuth({ role: 'anonymous', scopes: [] });
        }
      } catch {
        setAuth({ role: 'anonymous', scopes: [] });
      }
    })();

    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('app-theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

  const handleLogout = async () => {
    await fetch('/api/auth/logout', { method: 'POST' });
    setAuth({ role: 'anonymous', scopes: [] });
    router.push('/login');
    router.refresh();
  };

  const canSee = (scope: PublicScope) => isAdmin || (isPublic && auth.scopes.includes(scope));

  return (
    <nav className={`navbar ${isLanding ? 'navbar-landing' : ''}`} suppressHydrationWarning>
      <div className="nav-container">
        <Link href="/" className="brand-logo" onClick={() => setMobileMenuOpen(false)}>
          <Image
            src="/profiloo.png"
            alt="profiloox"
            width={132}
            height={40}
            className="brand-logo-img"
            priority
          />
          <span className="brand-badge">{isPublic ? 'Public Access' : 'Offline Ready'}</span>
        </Link>

        {isLanding ? (
          <ul className="nav-links nav-links-desktop">
            <li>
              <a href="#capabilities" className="nav-link">
                Capabilities
              </a>
            </li>
            <li>
              <a href="#how" className="nav-link">
                How it works
              </a>
            </li>
            <li>
              {isAdmin || isPublic ? (
                <Link href="/dashboard" className="btn btn-primary nav-cta">
                  Open dashboard
                </Link>
              ) : (
                <Link href="/login" className="btn btn-primary nav-cta">
                  Admin sign-in
                </Link>
              )}
            </li>
          </ul>
        ) : (
          <ul className="nav-links nav-links-desktop">
            {canSee('dashboard') && (
              <li>
                <Link
                  href="/dashboard"
                  className={`nav-link ${pathname === '/dashboard' ? 'active' : ''}`}
                >
                  <LayoutDashboard size={14} />
                  <span>Dashboard</span>
                </Link>
              </li>
            )}
            {canSee('survey') && (
              <li>
                <Link href="/survey" className={`nav-link ${pathname === '/survey' ? 'active' : ''}`}>
                  <FileText size={14} />
                  <span>Survey</span>
                </Link>
              </li>
            )}
            {canSee('records') && (
              <li>
                <Link
                  href="/records"
                  className={`nav-link ${pathname === '/records' ? 'active' : ''}`}
                >
                  <Database size={14} />
                  <span>Records</span>
                </Link>
              </li>
            )}
            {canSee('uplift') && (
              <li>
                <Link
                  href="/uplift"
                  className={`nav-link ${pathname === '/uplift' ? 'active' : ''}`}
                >
                  <Wallet size={14} />
                  <span>Uplift</span>
                </Link>
              </li>
            )}
            {isAdmin && (
              <li>
                <Link
                  href="/settings"
                  className={`nav-link ${pathname === '/settings' ? 'active' : ''}`}
                >
                  <SlidersHorizontal size={14} />
                  <span>Settings</span>
                </Link>
              </li>
            )}
          </ul>
        )}

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
          {!isLanding && <SyncBadge isOnline={mounted ? isOnline : true} />}

          <button
            onClick={toggleTheme}
            className="theme-toggle-btn"
            title={`Switch to ${theme === 'light' ? 'Dark' : 'Light'} Mode`}
            aria-label="Toggle Light and Dark Mode"
            suppressHydrationWarning
          >
            {mounted && theme === 'dark' ? (
              <Sun size={14} style={{ color: '#f59e0b' }} />
            ) : (
              <Moon size={14} style={{ color: '#475569' }} />
            )}
          </button>

          {(isAdmin || isPublic) && (
            <button onClick={handleLogout} className="theme-toggle-btn" title="Sign out" aria-label="Sign out">
              <LogOut size={14} />
            </button>
          )}

          {isLanding && !isAdmin && !isPublic && (
            <Link href="/login" className="theme-toggle-btn" title="Admin sign-in" aria-label="Admin sign-in">
              <LogIn size={14} />
            </Link>
          )}

          <button
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="mobile-menu-btn"
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="mobile-drawer">
          {isLanding ? (
            <>
              <a href="#capabilities" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                Capabilities
              </a>
              <a href="#how" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                How it works
              </a>
              {isAdmin || isPublic ? (
                <Link href="/dashboard" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                  <LayoutDashboard size={18} />
                  <span>Open dashboard</span>
                </Link>
              ) : (
                <Link href="/login" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                  <LogIn size={18} />
                  <span>Admin sign-in</span>
                </Link>
              )}
              {(isAdmin || isPublic) && (
                <button
                  className="nav-link"
                  style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                >
                  <LogOut size={18} />
                  <span>Sign out</span>
                </button>
              )}
            </>
          ) : (
            <>
              {canSee('dashboard') && (
                <Link
                  href="/dashboard"
                  className={`nav-link ${pathname === '/dashboard' ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <LayoutDashboard size={18} />
                  <span>Dashboard</span>
                </Link>
              )}
              {canSee('survey') && (
                <Link
                  href="/survey"
                  className={`nav-link ${pathname === '/survey' ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <FileText size={18} />
                  <span>Survey</span>
                </Link>
              )}
              {canSee('records') && (
                <Link
                  href="/records"
                  className={`nav-link ${pathname === '/records' ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Database size={18} />
                  <span>Records</span>
                </Link>
              )}
              {canSee('uplift') && (
                <Link
                  href="/uplift"
                  className={`nav-link ${pathname === '/uplift' ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <Wallet size={18} />
                  <span>Uplift</span>
                </Link>
              )}
              {isAdmin && (
                <Link
                  href="/settings"
                  className={`nav-link ${pathname === '/settings' ? 'active' : ''}`}
                  onClick={() => setMobileMenuOpen(false)}
                >
                  <SlidersHorizontal size={18} />
                  <span>Settings</span>
                </Link>
              )}
              {(isAdmin || isPublic) && (
                <button
                  className="nav-link"
                  style={{ width: '100%', border: 'none', background: 'transparent', cursor: 'pointer' }}
                  onClick={() => {
                    setMobileMenuOpen(false);
                    handleLogout();
                  }}
                >
                  <LogOut size={18} />
                  <span>Sign out</span>
                </button>
              )}
            </>
          )}
        </div>
      )}
    </nav>
  );
}
