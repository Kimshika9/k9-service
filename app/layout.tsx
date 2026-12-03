import type { Metadata, Viewport } from 'next';
import { siteName, tagline } from '../lib/i18n/shop';
import './globals.css';
import './horizon.css';
import './orbit/tokens.css';
import './mini-order/mini-order.css';
import './shop.css';

const description = 'Telegram bots, Mini Apps, websites and creative services. ' + tagline;
export const metadata: Metadata = {
  metadataBase: new URL('https://k9digital.shop'), title: siteName, description,
  alternates: { canonical: '/' }, icons: { icon: '/favicon.svg' },
  openGraph: { siteName, title: siteName, description, images: ['/brand/k9-energy.png'] },
  twitter: { card: 'summary_large_image', title: siteName, description, images: ['/brand/k9-energy.png'] }
};
export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="my" suppressHydrationWarning><head><script id="telegram-web-app" src="https://telegram.org/js/telegram-web-app.js?64" defer/></head><body>{children}</body></html>;
}
