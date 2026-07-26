import './globals.css';
import AppShell from '@/components/AppShell';
import type { Metadata, Viewport } from 'next';

export const metadata: Metadata = {
  title: 'profiloox — Offline & Online Beneficiary Profiling',
  description:
    'profiloox collects flexible beneficiary profiles offline or online. Entries stay on the device and sync to the central office when you reconnect.',
  manifest: '/manifest.json',
  icons: {
    icon: '/profiloo.png',
    apple: '/profiloo.png'
  }
};

export const viewport: Viewport = {
  themeColor: '#1d6fe8',
  width: 'device-width',
  initialScale: 1,
  maximumScale: 1
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" data-theme="light" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800&family=Outfit:wght@400;500;600;700;800&display=swap"
          rel="stylesheet"
        />
      </head>
      <body suppressHydrationWarning>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
