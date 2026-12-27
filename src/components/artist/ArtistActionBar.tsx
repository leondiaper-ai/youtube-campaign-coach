'use client';

/* ═══════════════════════════════════════════════════════════════════════
   ARTIST ACTION BAR — everything you can DO with this artist, at the top.

   The page below is one long read. That is the right shape for the
   analysis, but it makes the actions unreachable if they sit at the
   bottom: "open the behaviour timeline" is something you want on arrival,
   not after scrolling past thirty thumbnails. So the actions come first
   and stay together.

   Pinning is here rather than buried because the pin is what makes an
   artist a tracked project — it decides what appears in the briefings and
   the campaign board. It is a roster-level decision taken while looking
   at one artist, which is exactly why it belongs on this page.

   The deep dive link only renders when a deck exists (see lib/deepDiveLink).
   Decks marked `publicLink` get a visible warning: this page is internal
   and needs a login, the deck does not, and the two must not look alike
   when someone is about to paste a URL into an email.
   ═══════════════════════════════════════════════════════════════════════ */

import { useState } from 'react';
import Link from 'next/link';
import ChannelAuditButton from '@/components/ChannelAuditButton';
import { useCopyUpdate, type ReportProps } from '@/components/WatcherReport';
import type { DeepDiveLink } from '@/lib/deepDiveLink';

/**
 * Where "back" goes, where Behaviour goes, and which store the pin writes
 * to. Omit it and the bar behaves as our own Watcher page.
 *
 * A regional board differs in exactly these three ways and in no others,
 * so they are passed rather than branched on — which is what stops the
 * team's bar drifting into a second, thinner design the way it had before.
 */
export interface ActionBarContext {
  backHref: string;
  hideBack?: boolean;
  backLabel: string;
  behaviourHref: string;
  /** Team boards pin to their own board, never to our campaign store. */
  pin:
    | { mode: 'watcher' }
    | { mode: 'team'; team: string; channelId: string };
}

/* The default context is what every /watcher/[slug] page gets, so these two
   links fire for every artist an Australian user opens. Unscoped, they walked
   straight back into the UK workspace. */
const WATCHER_CONTEXT = (slug: string, market = 'uk'): ActionBarContext => {
  const q = market && market !== 'uk' ? `?market=${market}` : '';
  return {
    backHref: `/growth${q}`,
    backLabel: '← Dashboard',
    behaviourHref: `/campaigns${q}${q ? '&' : '?'}behaviour=${encodeURIComponent(slug)}`,
    pin: { mode: 'watcher' },
  };
};

export default function ArtistActionBar({
  slug,
  initiallyPinned,
  deepDive,
  reportProps,
  context,
  market = 'uk',
}: {
  slug: string;
  initiallyPinned: boolean;
  deepDive: DeepDiveLink | null;
  reportProps: ReportProps;
  context?: ActionBarContext;
  /** Market this page belongs to, so the default links stay in it. */
  market?: string;
}) {
  const ctx = context ?? WATCHER_CONTEXT(slug, market);
  const [pinned, setPinned] = useState(initiallyPinned);
  const [busy, setBusy] = useState(false);
  const { copied, copy } = useCopyUpdate(reportProps);

  /* Same contract as the old PinCampaignButton: the API route owns the
     store, this only reflects it. The optimistic flip is reverted on
     failure rather than left showing a pin that was never saved. */
  async function togglePin() {
    if (busy) return;
    setBusy(true);
    const next = !pinned;
    setPinned(next);
    try {
      let res: Response;
      if (ctx.pin.mode === 'team') {
        /* The team always travels with the write. Without it the API
           falls back to a default board and the pin lands on somebody
           else's — a bug this codebase has already had once. */
        res = await fetch(`/api/team-watcher?team=${encodeURIComponent(ctx.pin.team)}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            channelId: ctx.pin.channelId,
            action: next ? 'pin' : 'unpin',
          }),
        });
      } else {
        res = next
          ? await fetch('/api/active-campaigns', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ slug, market }),
            })
          : await fetch(`/api/active-campaigns?slug=${encodeURIComponent(slug)}&market=${encodeURIComponent(market)}`, {
              method: 'DELETE',
            });
      }
      if (!res.ok) setPinned(!next);
    } catch {
      setPinned(!next);
    } finally {
      setBusy(false);
    }
  }

  const quiet = 'inline-flex items-center min-h-[44px] text-[15px] font-semibold text-[#f6efe0] no-underline underline-offset-4 hover:underline';
  const buttons = <>
      <Link href={ctx.behaviourHref} className="btn solid">Channel behaviour</Link>
      <ChannelAuditButton slug={slug} name={reportProps.artistName} />
      <button type="button" className="btn" onClick={() => copy('report')}>{copied === 'report' ? 'Copied' : 'Copy report'}</button>
      <button type="button" className="btn" onClick={togglePin} disabled={busy} aria-pressed={pinned} title={pinned ? 'Stop following this campaign' : 'Follow this campaign'}>{pinned ? '✓ Following' : 'Follow'}</button>
      {deepDive && <Link href={deepDive.href} title={deepDive.title + (deepDive.updated ? ' · ' + deepDive.updated : '')} className="btn">Deep dive</Link>}
  </>;
  return <div className="contents sm:block"><div className="band night flex flex-wrap items-center justify-between gap-x-6 gap-y-2 pt-4 pb-3 max-sm:pb-0">
    {!ctx.hideBack && <Link href={ctx.backHref} className={quiet}>{ctx.backLabel}</Link>}
    <div className="btns max-sm:hidden">{buttons}</div>
  </div>
  {/* On a phone the name comes first, then what you can do. */}
  <div className="after-crown band night pb-6 sm:hidden"><div className="btns even">{buttons}</div></div></div>;
}
