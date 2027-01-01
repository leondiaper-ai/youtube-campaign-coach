'use client';

import { usePathname } from 'next/navigation';
import { useReportWebVitals } from 'next/web-vitals';

/** Once a visit: how long the first page took to show its main part, and which page. Counted, never kept against anyone. */
function tellSpeed(metric: { name: string; value: number }) {
  if (metric.name !== 'LCP' || !navigator.sendBeacon) return;
  navigator.sendBeacon('/api/usage', new Blob([JSON.stringify({ ms: Math.round(metric.value), path: window.location.pathname })], { type: 'application/json' }));
}

/** The last line of every page. YouTube's rules ask for the privacy page to be easy to reach from anywhere. */
export default function SiteFoot() {
  const path = usePathname();
  useReportWebVitals(tellSpeed);
  // A deck in a frame has its own ending.
  if (path?.startsWith('/blondshell')) return null;
  return <footer className="relative flex flex-wrap items-center justify-between gap-x-6 px-5 sm:px-10 py-2 bg-[#111] text-[#d6cfc0] text-[14px] font-medium print:hidden">
    <span className="py-2">Figures come from YouTube</span>
    <a href="/privacy" className="py-2 underline underline-offset-4">Privacy and terms</a>
  </footer>;
}
