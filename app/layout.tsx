import type { Metadata, Viewport } from 'next';
import './globals.css';
import './design.css';
import './cafe.css';
import './responsive.css';
import './mobile-fix.css';
import { themeScript } from './theme-script';
import { brand } from './brand';
import { Toaster } from '@/components/ui/sonner';
import { CAFE_NAME } from '@/lib/cafe-config';
import { CafeBrandingProvider } from '@/components/cafe/branding';
import { LangProvider } from '@/lib/i18n';

export const metadata: Metadata = {
  title: { default: `${CAFE_NAME} | Order at your table`, template: `%s | ${CAFE_NAME}` },
  description: 'Specialty coffee and fresh bakes. Scan the QR code on your table, order from your phone and follow your order live.',
  openGraph: {
    title: `${CAFE_NAME} | Order at your table`,
    description: 'Scan the QR code on your table, order from your phone and follow your order live.',
    type: 'website',
    images: ['https://images.unsplash.com/photo-1559001724-fbad036dbc9e?auto=format&fit=crop&w=1200&h=630&q=75'],
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: brand.bg,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link href="https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700&display=swap" rel="stylesheet" />
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh antialiased">
        <LangProvider><CafeBrandingProvider>{children}</CafeBrandingProvider></LangProvider>
        <Toaster />
      </body>
    </html>
  );
}
