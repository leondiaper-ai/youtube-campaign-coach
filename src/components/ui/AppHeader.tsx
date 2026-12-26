'use client';

/* ═══════════════════════════════════════════════════════════════════════
   APP HEADER — THE PRODUCT SHELL

   Eleven pages were drawing their own header, each with its own copy of
   the "YOUTUBE CAMPAIGN SYSTEM" eyebrow and its own pill row, which is
   why the navigation read as a row of loose buttons rather than part of
   a product. This is that header, once.

   THE WORKSPACE CHIP
   A regional team needs to know at a glance which board they are on —
   the US and Nordics boards are the same product with different
   rosters, and the fastest way to erode trust is for someone to read
   Australia's numbers thinking they are their own. The chip is not
   decoration; it is the answer to "whose data am I looking at".
   ═══════════════════════════════════════════════════════════════════════ */

import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { getLabelWorkspace } from '@/lib/labels';
import { getGeographicMarketId, labelsDirectoryHref, MARKET_IDS, MARKETS } from '@/lib/market';
import { usePathname } from 'next/navigation';

export interface NavItem {
  href: string;
  label: string;
  /** Matched against the pathname when the href carries a query string. */
  match?: string;
}

/** Which light the page is in. See "light" in globals.css. */
const ROOMS: Record<string, string> = { '/campaigns': 'campaigns', '/coach': 'coach', '/teams': 'workspaces', '/labels': 'labels', '/resources': 'resources' };

export function AppHeader({
  nav, workspace, meta, actions, hideAutoLabels = false,
}: {
  nav: NavItem[];
  /** The team's own name for itself, e.g. "Virgin Music UK". */
  workspace?: string;
  /** Sync state, counts — anything that qualifies the data below. */
  meta?: React.ReactNode;
  actions?: React.ReactNode;
  hideAutoLabels?: boolean;
}) {
  const pathname = usePathname();
  // Derive regional context from the caller's existing market-scoped links.
  // Do not persist globally: switching territories must not leak into another workspace.
  const scopedMarket = nav.map(item => item.href.match(/[?&]market=([^&]+)/)?.[1]).find(Boolean);
  const market = getGeographicMarketId(scopedMarket) ?? MARKET_IDS.find(id => MARKETS[id].orgName === workspace);
  const withMarket = (href: string) => href === '/labels' && market ? labelsDirectoryHref(market)
    : scopedMarket && ['/labels', '/teams', '/resources'].includes(href.split('?')[0]) && !href.includes('market=')
    ? `${href}${href.includes('?') ? '&' : '?'}market=${scopedMarket}` : href;
  const label = getLabelWorkspace(workspace);
  const ownedNav = workspace === 'VMG · Owned network';
  const resourcesIndex = nav.findIndex(item => item.href.split('?')[0] === '/resources');
  const ownedIndex = resourcesIndex < 0 ? nav.length : resourcesIndex;
  const baseItems = ownedNav && !nav.some(item => item.href.split('?')[0] === '/growth/owned')
    ? [...nav.slice(0, ownedIndex), { href: '/growth/owned', label: 'Owned Channels', match: '/growth/owned' }, ...nav.slice(ownedIndex)]
    : nav.filter(item => workspace !== 'Virgin Music UK' || item.href.split('?')[0] !== '/growth/owned');
  // Internal market pages share one directory link. Partner and label
  // surfaces retain their own navigation and auth boundaries.
  const hasDirectory = baseItems.some(item => item.href.split('?')[0] === '/labels');
  const directoryIndex = baseItems.findIndex(item => item.href.split('?')[0] === '/resources');
  const insertAt = directoryIndex < 0 ? baseItems.length : directoryIndex;
  const marketItems = !hideAutoLabels && market && !hasDirectory
    ? [...baseItems.slice(0, insertAt), { href: labelsDirectoryHref(market), label: 'Labels' }, ...baseItems.slice(insertAt)]
    : baseItems;
  const items = label ? [
    { href: `/labels/${label.slug}`, label: 'Channel Health', match: `/labels/${label.slug}` },
    { href: `/campaigns?market=${label.workspaceId}`, label: 'Active Campaigns', match: '/campaigns' },
    { href: `/coach?market=${label.workspaceId}`, label: 'Coach', match: '/coach' },
    { href: `/labels/${label.slug}/behaviour`, label: 'Channel Behaviour', match: `/labels/${label.slug}/behaviour` },
    ...(label.showDeepDives === false ? [] : [
      { href: `/labels/${label.slug}/deep-dives`, label: 'Deep Dives', match: `/labels/${label.slug}/deep-dives` },
    ]),
  ] : marketItems;

  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => { if (event instanceof KeyboardEvent ? event.key === 'Escape' : !menu.current?.contains(event.target as Node)) setOpen(false); };
    document.addEventListener('click', away); document.addEventListener('keydown', away);
    return () => { document.removeEventListener('click', away); document.removeEventListener('keydown', away); };
  }, [open]);

  const targetOf = (item: NavItem) => item.match ?? item.href.split('?')[0];
  const isHere = (item: NavItem) => {
    const target = targetOf(item);
    return pathname === target || !!(label && pathname === '/growth' && target === `/labels/${label.slug}`)
      || (target === '/growth/owned' && pathname.startsWith('/growth/owned/'))
      || (target === `/labels/${label?.slug}/behaviour` && pathname.startsWith(`${target}/`));
  };
  const daily = items.length > 4 ? items.slice(0, 3) : items, rest = items.slice(daily.length);
  const link = (item: NavItem) => <Link key={item.href} href={withMarket(item.href)} aria-current={isHere(item) ? 'page' : undefined} onClick={() => setOpen(false)}>{item.label}</Link>;
  const room = label && /^\/labels/.test(pathname) ? undefined : ROOMS[Object.keys(ROOMS).find(path => pathname === path || pathname.startsWith(`${path}/`)) ?? ''];
  // The logo already says Virgin Music, so only the part that differs is shown.
  const place = workspace?.match(/^Virgin Music (.+)$/)?.[1];

  return (
    <header className="top night" data-room={room}>
      <div className="relative z-[2] max-w-[1180px] mx-auto px-6">
        <div className="flex items-center justify-between gap-4 pt-4 pb-1">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            {/* The marks aren't links: every place worth going is in the menu below. */}
            {/* eslint-disable @next/next/no-img-element */}
            {label ? <>
              {label.logo && <img src={label.logo} width={44} height={44} alt="" className="h-11 w-11 shrink-0 rounded-md bg-[#f6efe0] object-contain p-0.5" />}
              <span className="bigtype text-[22px] leading-none truncate">{label.name}</span>
            </> : <img src="/virgin-music-group.svg" width={71} height={47} alt="Virgin Music Group" className="h-[47px] w-auto shrink-0" />}
            <span className="w-px h-7 bg-white/25 shrink-0" aria-hidden />
            <img src="/youtube-icon-sm.png" width={34} height={24} alt="YouTube" className="h-6 w-auto shrink-0" />
            {/* eslint-enable @next/next/no-img-element */}
            {workspace && !label && <span className="bigtype text-[22px] leading-none truncate">
              {place ? <><span className="sr-only">Virgin Music </span>{place}</> : workspace}
            </span>}
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {meta && <div className="hidden sm:block text-[12px] text-[#d6cfc0] text-right leading-snug">{meta}</div>}
            {actions && <div className="act">{actions}</div>}
          </div>
        </div>
        <nav ref={menu} className="menu relative" aria-label="Main">
          {daily.map(link)}
          {rest.length > 0 && <>
            <button type="button" className="more" aria-expanded={open} data-here={rest.some(isHere)} onClick={() => setOpen(!open)}>
              More <svg width="10" height="7" viewBox="0 0 10 7" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={open ? 'M1 6l4-4 4 4' : 'M1 1l4 4 4-4'} /></svg>
            </button>
            <div className="rest" data-open={open}>{rest.map(link)}</div>
          </>}
        </nav>
      </div>
    </header>
  );
}

/* ── PageTitle ───────────────────────────────────────────────────────
   The band under the header: what this page is, and one line saying
   what it is for. The old pages opened straight into data with only a
   micro-label for context. */
export function PageTitle({
  title, lede, aside,
}: {
  title: string;
  lede?: string;
  aside?: React.ReactNode;
}) {
  return (
    <div className="band night flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-6 pb-8 mb-8">
      <div className="min-w-0">
        <h1 className="bigtype m-0 text-[clamp(3rem,9vw,5.6rem)] leading-[.88] text-balance">{title}</h1>
        {lede && <p className="text-bodyLg font-medium text-[#b9b3a6] mt-3 mb-0 max-w-[56ch]">{lede}</p>}
      </div>
      {aside && <div className="act shrink-0">{aside}</div>}
    </div>
  );
}
