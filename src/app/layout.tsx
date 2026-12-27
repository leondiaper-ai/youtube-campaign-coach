import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Inter } from 'next/font/google';
import './globals.css';
import SiteFoot from '@/components/ui/SiteFoot';

/* Both tailwind.config.ts and globals.css have named Inter since the
   beginning and nothing ever fetched it, so every screen has been
   rendering in the system fallback. Loading it properly is the single
   largest visual change in this pass and costs no layout work.
   `display: swap` keeps first paint immediate; the variable font keeps
   the weight range the interface uses (400–900) in one file. */
const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

/* The tall type shared by Coach, Watcher and the hub. */
const big = Bricolage_Grotesque({ subsets: ['latin', 'latin-ext'], axes: ['wdth', 'opsz'], display: 'swap', variable: '--font-big' });

export const metadata: Metadata = {
  metadataBase: new URL('https://youtube-campaign-coach.vercel.app'),
  title: {
    default: 'YouTube Campaign Coach',
    template: '%s',
  },
  // A working tool, not a website to be found. The same goes out as a header on every address (next.config.js).
  robots: { index: false, follow: false },
  description:
    'Plan your YouTube rollout around release moments. Turn weekly activity into a clear next move.',
  openGraph: {
    title: 'YouTube Campaign Coach',
    description:
      'Plan your YouTube rollout around release moments. Turn weekly activity into a clear next move.',
    type: 'website',
    siteName: 'YouTube Campaign Coach',
    url: 'https://youtube-campaign-coach.vercel.app',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'YouTube Campaign Coach',
    description:
      'Plan your YouTube rollout around release moments. Turn weekly activity into a clear next move.',
  },
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${inter.variable} ${big.variable}`}>
      <body className="min-h-screen bg-paper text-ink antialiased">{children}<SiteFoot /></body>
    </html>
  );
}
