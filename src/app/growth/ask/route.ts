import { NextRequest } from 'next/server';
import { answer } from '@/lib/ask/pay';
import { ARTIST_BRIEF, artistFacts, ROSTER_BRIEF, rosterFacts, type Channel } from '@/lib/ask/channels';
import { listPinned } from '@/lib/campaignStore';
import { catalogueAsUploads, readCatalogue } from '@/lib/catalogueStore';
import { formatPerformance } from '@/lib/formatPerformance';
import { readAllLiveSnaps, readLiveSnap } from '@/lib/kvCache';
import { labelRefused } from '@/lib/labelAccess';
import { getLabelWorkspace } from '@/lib/labels';
import { isVirginOwned } from '@/lib/artists';
import { MARKETS, marketToday, resolveMarket } from '@/lib/market';
import { getAllArtists, getArtistsForMarket, getUpcomingMomentsForMarket } from '@/lib/marketScope';
import { detectOpportunities } from '@/lib/opportunities';
import { readHistories } from '@/lib/snapshots';
import { getTeam, tokenMatches } from '@/lib/teams';
import { rankByMomentum } from '@/lib/videoMomentum';
import { listEntries } from '@/lib/teamWatcherStore';

/**
 * Ask about a team's channels (?market= or ?team=&k=), or one of them (&artist=).
 * Lives under /growth so a label's channels ask for the label's sign-in, and a team's board for its key.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Person = { slug: string; name: string; handle?: string; channelId?: string; active?: boolean; campaign?: string };

/** Everyone this person can already see on the page they're asking from. */
async function people(q: URLSearchParams, slug: string | null): Promise<{ market: string; list: Person[] } | null> {
  const team = getTeam(q.get('team'));
  if (q.has('team')) {
    if (!team || !tokenMatches(team, q.get('k'))) return null;
    const market = Object.values(MARKETS).find(m => m.teamSlug === team.slug)?.id ?? `team-${team.slug}`;
    return { market, list: (await listEntries(team.slug)).map(e => ({ slug: e.artistSlug, name: e.displayName, channelId: e.channelId, active: !!e.pinnedAt, campaign: e.campaignName || undefined })) };
  }
  const market = resolveMarket(q.get('market')).id, label = getLabelWorkspace(market);
  const [roster, pinned] = await Promise.all([slug && !label ? getAllArtists() : getArtistsForMarket(market), listPinned(market)]);
  const pins = new Set(pinned.map(p => p.slug));
  // The UK list also holds artists we only keep an eye on. A question about "our channels" isn't about those.
  return { market, list: roster.filter(a => slug || market !== 'uk' || isVirginOwned(a)).map(a => ({ slug: a.slug, name: a.name, handle: a.channelHandle, active: pins.has(a.slug), campaign: a.campaign })) };
}

export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams, slug = q.get('artist'), refused = await labelRefused(req, { markets: q.has('team') ? [] : [q.get('market')] });
  if (refused) return refused;
  return answer(req, async () => {
    const who = await people(q, slug);
    const list = who?.list.filter(p => !slug || p.slug === slug);
    if (!who || !list?.length) return null;
    const byHandle = await readAllLiveSnaps(list.flatMap(p => p.handle && !p.channelId ? [p.handle] : []));
    const snaps = await Promise.all(list.map(p => p.channelId ? readLiveSnap(p.channelId) : p.handle ? byHandle.get(p.handle) ?? null : null));
    const [histories, moments] = await Promise.all([
      readHistories(snaps.flatMap(s => s?.channelId ? [s.channelId] : [])),
      who.market.startsWith('team-') ? [] : getUpcomingMomentsForMarket(who.market, { withinDays: slug ? 120 : 45, includePastDays: 0 }).catch(() => []),
    ]);
    const channels: Channel[] = list.map((p, i) => ({ name: p.name, active: p.active, campaign: p.campaign, snap: snaps[i], history: histories.get(snaps[i]?.channelId ?? '') ?? [] }));
    const today = marketToday(who.market);
    if (!slug) return { brief: ROSTER_BRIEF, workspace: who.market, facts: rosterFacts(today, channels, moments) };

    const snap = channels[0].snap;
    if (!snap || snap.error) return null;
    const artist = (await getAllArtists()).find(a => a.slug === slug), catalogue = await readCatalogue(slug).catch(() => null);
    // The same weekly gains the page ranks its videos by.
    const week = await rankByMomentum((snap.recentUploads ?? []).filter(u => u.live !== 'upcoming').map(u => ({ id: u.id, title: u.title, views: u.viewCount, publishedAt: u.publishedAt })), { windowDays: 7, limit: 8 }).catch(() => null);
    return {
      brief: ARTIST_BRIEF, workspace: who.market,
      facts: artistFacts(today, channels[0], {
        moments,
        moving: week?.items.flatMap(v => v.recentGain && v.spanDays != null && v.spanDays >= 5 && v.spanDays <= 9 ? [{ title: v.title, gain: v.recentGain }] : []),
        formats: catalogue?.videos.length ? formatPerformance(catalogueAsUploads(catalogue), 36_500) : formatPerformance(snap.recentUploads ?? []),
        // Captions are left out: what YouTube tells us about them isn't sure enough to act on.
        gaps: artist ? detectOpportunities(artist, snap, null).filter(o => o.videoId && o.videoTitle && !/caption/i.test(o.subtype)).sort((a, b) => (b.videoViews ?? 0) - (a.videoViews ?? 0)).map(o => `${o.videoTitle}: ${o.subtype}`) : undefined,
      }),
    };
  }, 'We don’t have figures for that yet.');
}
