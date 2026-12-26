'use client';

import { useEffect } from 'react';
import type { CampaignLook } from '@/lib/coach/campaignLook';

/** Lights the page in the artist's own colour, and hands it back when you leave. No colour, no change. */
export function Glow({ look }: { look?: CampaignLook | null }) {
  const lit = look?.lit, lift = look?.lift;
  useEffect(() => {
    if (!lit || !lift) return;
    const root = document.documentElement.style;
    root.setProperty('--lit', lit); root.setProperty('--lift', lift);
    return () => { root.removeProperty('--lit'); root.removeProperty('--lift'); };
  }, [lit, lift]);
  return null;
}
