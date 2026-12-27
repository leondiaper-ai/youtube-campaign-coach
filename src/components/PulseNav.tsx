import type { NavItem } from '@/components/ui/AppHeader';
import { getMarket } from '@/lib/market';

/**
 * The menu on the pages we send to YouTube. Only what's meant for them is listed: our own boards
 * carry the roster, health scores and notes. Each link keeps its territory, so somebody reading
 * Australia never lands in the UK.
 */
const PAGES = [
  { page: 'campaign-briefing', label: 'Priority Campaigns' },
  { page: 'channel-spotlight', label: 'Channel Spotlight' },
  { page: 'channel-health', label: 'Channel Health' },
] as const;

export function pulseNav(market: string | undefined, pathname: string | null): NavItem[] {
  const m = getMarket(market ?? null), uk = !m || m.id === 'uk';
  return PAGES.filter(p => uk || p.page !== 'channel-health').map(({ page, label }) => ({
    label,
    href: uk ? `/weekly-pulse/${page}` : `/weekly-pulse/${page}?market=${m.id}`,
    // The same page has more than one address, so go by how it ends.
    match: pathname?.endsWith(`/${page}`) ? pathname : `/weekly-pulse/${page}`,
  }));
}
