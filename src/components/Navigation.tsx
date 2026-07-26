'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { usePathname } from 'next/navigation';
import { LayoutDashboard, FileText, Database, Menu, X, SlidersHorizontal, Sun, Moon } from 'lucide-react';
import SyncBadge from './SyncBadge';

type NavigationProps = {
  variant?: 'app' | 'landing';
};

export default function Navigation({ variant = 'app' }: NavigationProps) {
  const pathname = usePathname();
  const [mounted, setMounted] = useState<boolean>(false);
  const [isOnline, setIsOnline] = useState<boolean>(true);
  const [theme, setTheme] = useState<'light' | 'dark'>('light');
  const [mobileMenuOpen, setMobileMenuOpen] = useState<boolean>(false);
  const isLanding = variant === 'landing';

  useEffect(() => {
    setMounted(true);
    if (typeof window !== 'undefined') {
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
          .catch((err) => console.error('Offline mode could not be prepared:', err));
      }

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('app-theme', nextTheme);
    document.documentElement.setAttribute('data-theme', nextTheme);
  };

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
          <span className="brand-badge">Offline Ready</span>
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
              <Link href="/dashboard" className="btn btn-primary nav-cta">
                Open dashboard
              </Link>
            </li>
          </ul>
        ) : (
          <ul className="nav-links nav-links-desktop">
            <li>
              <Link
                href="/dashboard"
                className={`nav-link ${pathname === '/dashboard' ? 'active' : ''}`}
              >
                <LayoutDashboard size={14} />
                <span>Dashboard</span>
              </Link>
            </li>
            <li>
              <Link href="/survey" className={`nav-link ${pathname === '/survey' ? 'active' : ''}`}>
                <FileText size={14} />
                <span>Survey</span>
              </Link>
            </li>
            <li>
              <Link href="/records" className={`nav-link ${pathname === '/records' ? 'active' : ''}`}>
                <Database size={14} />
                <span>Records</span>
              </Link>
            </li>
            <li>
              <Link
                href="/settings"
                className={`nav-link ${pathname === '/settings' ? 'active' : ''}`}
              >
                <SlidersHorizontal size={14} />
                <span>Settings</span>
              </Link>
            </li>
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
              <a
                href="#capabilities"
                className="nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                Capabilities
              </a>
              <a href="#how" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                How it works
              </a>
              <Link
                href="/dashboard"
                className="nav-link"
                onClick={() => setMobileMenuOpen(false)}
              >
                <LayoutDashboard size={18} />
                <span>Open dashboard</span>
              </Link>
              <Link href="/survey" className="nav-link" onClick={() => setMobileMenuOpen(false)}>
                <FileText size={18} />
                <span>Start a survey</span>
              </Link>
            </>
          ) : (
            <>
              <Link
                href="/dashboard"
                className={`nav-link ${pathname === '/dashboard' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <LayoutDashboard size={18} />
                <span>Dashboard</span>
              </Link>
              <Link
                href="/survey"
                className={`nav-link ${pathname === '/survey' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <FileText size={18} />
                <span>Survey</span>
              </Link>
              <Link
                href="/records"
                className={`nav-link ${pathname === '/records' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <Database size={18} />
                <span>Records</span>
              </Link>
              <Link
                href="/settings"
                className={`nav-link ${pathname === '/settings' ? 'active' : ''}`}
                onClick={() => setMobileMenuOpen(false)}
              >
                <SlidersHorizontal size={18} />
                <span>Settings</span>
              </Link>
            </>
          )}
        </div>
      )}
    </nav>
  );
}
