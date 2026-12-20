import './globals.css';
import type { Metadata, Viewport } from 'next';
import { Providers } from '@/components/Providers';
import { BASE } from '@/lib/config';

export const metadata: Metadata = {
  title: { default: 'Ultimate IT Supervisor Command Center', template: '%s · IT Command Center' },
  description: 'Offline-first command center for IT operations: tickets, RCA, assets, vendors, maintenance, onboarding and executive reporting.',
  applicationName: 'IT Command Center',
  appleWebApp: { capable: true, title: 'IT Command', statusBarStyle: 'black-translucent' },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = { themeColor: '#030B17', width: 'device-width', initialScale: 1, viewportFit: 'cover' };

// Applies the saved theme before first paint to avoid a flash.
const themeScript = `try{if(localStorage.getItem('uitscc.theme')==='light'){document.documentElement.classList.add('light')}}catch(e){}`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="manifest" href={`${BASE}/manifest.webmanifest`} />
        <link rel="icon" href={`${BASE}/favicon.svg`} type="image/svg+xml" />
        <link rel="apple-touch-icon" href={`${BASE}/icons/apple-touch-icon.png`} />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body>
        <noscript><p style={{ padding: 24 }}>This application requires JavaScript.</p></noscript>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
