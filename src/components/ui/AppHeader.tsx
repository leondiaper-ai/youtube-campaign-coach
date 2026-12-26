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

  return (
    <header className="bg-[#111] text-[#f6efe0]">
      <div className="max-w-[1180px] mx-auto px-6">
        {/* Identity rail. The wordmark follows the hub: one word in ink,
            one in the accent, so the product has a mark rather than a
            sentence. */}
        <div className="flex items-center justify-between gap-6 min-h-[60px]">
          <div className="flex items-center gap-3 min-w-0">
            {/* The wordmark is a mark, not navigation. It linked to "/",
                a separate landing page that is not where anybody working
                wants to end up — and every destination that matters is
                already one click away in the nav directly below it. */}
            {label ? <span className="flex items-center gap-3 shrink-0">
              {label.logo && <img src={label.logo} width={36} height={36} alt="" className="h-9 w-9 rounded bg-[#f6efe0] object-contain p-0.5" />}
              <span className="text-[14px] font-black tracking-[0.03em]">{label.name}</span>
              <span className="text-[13px] font-bold text-[#b9b3a6]">YouTube</span>
            </span> : <span className="shrink-0">
              <span className="text-[14px] font-extrabold">VMG</span>
              <span className="text-[14px] font-extrabold text-[#ff3b2f] ml-1">YouTube</span>
            </span>}
            {workspace && !label && (
              <>
                <span className="w-px h-3.5 bg-white/25 shrink-0" aria-hidden />
                <span className="text-[13px] font-semibold text-[#b9b3a6] truncate">
                  {workspace}
                </span>
              </>
            )}
          </div>
          <div className="flex items-center gap-4 shrink-0">
            {meta && <div className="hidden sm:block text-[12px] text-[#b9b3a6] text-right leading-snug">{meta}</div>}
            {actions && <div className="act">{actions}</div>}
          </div>
        </div>

        {/* Navigation rail. Active state is a weight and an underline that
            meets the header's bottom edge — a filled pill competes with
            the page's own cards for attention. */}
        <nav className="rail flex items-center gap-1 -mx-6 px-6 overflow-x-auto">
          {items.map((item) => {
            const target = item.match ?? item.href.split('?')[0];
            const isActive = pathname === target || (label && pathname === '/growth' && target === `/labels/${label.slug}`) || (target === '/growth/owned' && pathname.startsWith('/growth/owned/'));
            return (
              <Link
                key={item.href}
                href={withMarket(item.href)}
                aria-current={isActive ? 'page' : undefined}
                className={[
                  'group relative shrink-0 px-3 first:pl-0 py-3 text-body no-underline transition-colors',
                  isActive
                    ? 'font-bold text-[#f6efe0]'
                    : 'font-semibold text-[#b9b3a6] hover:text-[#f6efe0]',
                ].join(' ')}
              >
                {item.label}
                {isActive && (
                  <span className="absolute left-3 group-first:left-0 right-3 bottom-1 h-[3px] bg-[#ff3b2f]" />
                )}
              </Link>
            );
          })}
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
    <div className="band flex flex-wrap items-end justify-between gap-x-8 gap-y-4 pt-6 pb-8 mb-8">
      <div className="min-w-0">
        <h1 className="bigtype m-0 text-[clamp(3rem,9vw,5.6rem)] leading-[.88] text-balance">{title}</h1>
        {lede && <p className="text-bodyLg font-medium text-[#b9b3a6] mt-3 mb-0 max-w-[56ch]">{lede}</p>}
      </div>
      {aside && <div className="act shrink-0">{aside}</div>}
    </div>
  );
}
