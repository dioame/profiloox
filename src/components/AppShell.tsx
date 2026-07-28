'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Navigation from '@/components/Navigation';
import OfflinePrepGate from '@/components/OfflinePrepGate';
import { clearOfflinePackReady, isOfflinePackReady } from '@/lib/offlinePrep';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const isMobileEncode = pathname?.startsWith('/m') ?? false;
  const isLanding = pathname === '/';
  const isAuthShell =
    pathname === '/login' || pathname?.startsWith('/access/') === true;

  const needsOfflineGate =
    !isLanding &&
    !isAuthShell &&
    !isMobileEncode &&
    Boolean(
      pathname &&
        (pathname.startsWith('/dashboard') ||
          pathname.startsWith('/survey') ||
          pathname.startsWith('/records') ||
          pathname.startsWith('/uplift') ||
          pathname.startsWith('/settings'))
    );

  const [gateOpen, setGateOpen] = useState(false);
  const [allowed, setAllowed] = useState(!needsOfflineGate);

  useEffect(() => {
    if (!needsOfflineGate) {
      setGateOpen(false);
      setAllowed(true);
      return;
    }

    // After admin login we force a pack check; shared links clear the flag themselves.
    const force = sessionStorage.getItem('profiloox-force-offline-prep') === '1';
    if (force) {
      sessionStorage.removeItem('profiloox-force-offline-prep');
      clearOfflinePackReady();
    }

    if (isOfflinePackReady()) {
      setGateOpen(false);
      setAllowed(true);
      return;
    }

    setAllowed(false);
    setGateOpen(true);
  }, [needsOfflineGate, pathname]);

  if (isMobileEncode || isAuthShell) {
    return <div className={isAuthShell ? 'auth-shell' : 'mobile-encode-shell'}>{children}</div>;
  }

  return (
    <div className={`app-layout ${isLanding ? 'app-layout-landing' : ''}`}>
      <Navigation variant={isLanding ? 'landing' : 'app'} />
      <main className={isLanding ? 'landing-main' : 'main-content'}>
        {allowed ? children : (
          <div className="glass-panel panel page-wrap" style={{ maxWidth: 520, margin: '2rem auto' }}>
            <p style={{ color: 'var(--text-secondary)', textAlign: 'center' }}>
              Preparing offline assets… please wait.
            </p>
          </div>
        )}
      </main>

      <OfflinePrepGate
        open={gateOpen}
        onReady={() => {
          setGateOpen(false);
          setAllowed(true);
          router.refresh();
        }}
        title="Download offline assets"
        description="Finish downloading app files before continuing. Household data for Uplift is downloaded separately when you open Uplift."
      />
    </div>
  );
}
