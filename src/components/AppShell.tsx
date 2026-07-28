'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import Navigation from '@/components/Navigation';

export default function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isMobileEncode = pathname?.startsWith('/m') ?? false;
  const isLanding = pathname === '/';
  const isAuthShell =
    pathname === '/login' || pathname?.startsWith('/access/') === true;

  if (isMobileEncode || isAuthShell) {
    return <div className={isAuthShell ? 'auth-shell' : 'mobile-encode-shell'}>{children}</div>;
  }

  return (
    <div className={`app-layout ${isLanding ? 'app-layout-landing' : ''}`}>
      <Navigation variant={isLanding ? 'landing' : 'app'} />
      <main className={isLanding ? 'landing-main' : 'main-content'}>{children}</main>
    </div>
  );
}
