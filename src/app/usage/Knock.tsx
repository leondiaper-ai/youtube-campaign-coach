'use client';

import { useEffect, useState } from 'react';
import Lost from '@/components/ui/Lost';

/** What everyone but Leon sees: the same page as an address that doesn't exist. His link carries the key after the #, so it never reaches a log. */
export default function Knock() {
  const [looking, setLooking] = useState(true);
  useEffect(() => {
    const key = window.location.hash.slice(1);
    if (!key) { setLooking(false); return; }
    window.history.replaceState(null, '', window.location.pathname);
    fetch('/api/usage', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) })
      .then(r => { if (r.ok) window.location.reload(); else setLooking(false); }).catch(() => setLooking(false));
  }, []);
  if (looking) return <main className="min-h-screen bg-[#111]" />;
  return <Lost title="Nothing here." line="The link may be old, or missing its last few letters. Check it, or go back to where you were." label="Go back" />;
}
