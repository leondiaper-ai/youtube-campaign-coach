import { NextRequest } from 'next/server';
import { angleOf, withAngle } from '@/lib/ask/angles';
import { answer } from '@/lib/ask/pay';
import { ARTIST_BRIEF, artistFacts, namedIn, ROSTER_BRIEF, rosterFacts, SNAPSHOT_BRIEF, type Channel } from '@/lib/ask/channels';
import { listPinned } from '@/lib/campaignStore';
import { channelMove, rankGrids } from '@/lib/channelMove';
import { withHistory } from '@/lib/catalogueStore';
import { formatPerformance } from '@/lib/formatPerformance';
import { readAllLiveSnaps, readLiveSnap } from '@/lib/kvCache';
import { labelRefused } from '@/lib/labelAccess';
import { getLabelWorkspace, withoutLabels } from '@/lib/labels';
import { isVirginOwned } from '@/lib/artists';
import { MARKETS, marketToday, resolveMarket } from '@/lib/market';
import { getAllArtists, getArtistsForMarket, getUpcomingMomentsForMarket, type MarketMoment } from '@/lib/marketScope';
import { detectOpportunities } from '@/lib/opportunities';
import { readHistories } from '@/lib/snapshots';
import { getTeam, tokenMatches } from '@/lib/teams';
import { normalizeChannelData, rawDelta } from '@/lib/youtube/normalizeChannelData';
import { listEntries } from '@/lib/teamWatcherStore';

/**
 * Ask about a team's channels (?market= or ?team=&k=), or one of them (&artist=).
 * Lives under /growth so a label's channels ask for the label's sign-in, and a team's board for its key.
 */
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

type Person = { slug: string; name: string; handle?: string; channelId?: string; active?: boolean; campaign?: string };

/** Everyone this person can already see on the page they're asking from. */
async function people(q: URLSearchParams, slug: string | null): Promise<{ market: string; list: Person[]; /** Not on the list, but fine to name. */ watched: Person[] } | null> {
  const team = getTeam(q.get('team'));
  if (q.has('team')) {
    if (!team || !tokenMatches(team, q.get('k'))) return null;
    const market = Object.values(MARKETS).find(m => m.teamSlug === team.slug)?.id ?? `team-${team.slug}`;
    return { market, watched: [], list: (await listEntries(team.slug)).map(e => ({ slug: e.artistSlug, name: e.displayName, channelId: e.channelId, active: !!e.pinnedAt, campaign: e.campaignName || undefined })) };
  }
  const market = resolveMarket(q.get('market')).id, label = getLabelWorkspace(market);
  const [roster, pinned] = await Promise.all([slug && !label ? getAllArtists() : getArtistsForMarket(market), listPinned(market)]);
  const pins = new Set(pinned.map(p => p.slug));
  // The UK list also holds artists we only keep an eye on. A question about "our channels" isn't about those.
  const ours = (a: typeof roster[number]) => !!slug || market !== 'uk' || isVirginOwned(a);
  const person = (a: typeof roster[number]) => ({ slug: a.slug, name: a.name, handle: a.channelHandle, active: pins.has(a.slug), campaign: a.campaign });
  const list = roster.filter(ours), mine = new Set(list.map(a => a.slug));
  // From the UK list you can ask about anyone we follow, in any territory. Never an artist only a label works with.
  const others = slug || market !== 'uk' ? roster : withoutLabels(await getAllArtists());
  return { market, list: list.map(person), watched: others.filter(a => !mine.has(a.slug)).map(person) };
}

export async function POST(req: NextRequest) {
  const q = req.nextUrl.searchParams, slug = q.get('artist'), refused = await labelRefused(req, { markets: q.has('team') ? [] : [q.get('market')] });
  if (refused) return refused;
  return answer(req, async (question, job) => {
    // A snapshot is always about one artist.
    if (job && !slug) return null;
    const who = await people(q, slug);
    if (!who) return null;
    const named = slug ? who.list.filter(p => p.slug === slug) : namedIn(question, [...who.list, ...who.watched]);
    // Asked about an artist we only keep an eye on: they join the list for this question.
    const list = slug ? named : [...who.list, ...named.filter(p => !who.list.includes(p))];
    if (!list.length) return null;
    const byHandle = await readAllLiveSnaps(list.flatMap(p => p.handle && !p.channelId ? [p.handle] : []));
    const snaps = await Promise.all(list.map(p => p.channelId ? readLiveSnap(p.channelId) : p.handle ? byHandle.get(p.handle) ?? null : null));
    const [histories, moments] = await Promise.all([
      readHistories(snaps.flatMap(s => s?.channelId ? [s.channelId] : [])),
      who.market.startsWith('team-') ? [] : getUpcomingMomentsForMarket(who.market, { withinDays: named.length ? 120 : 45, includePastDays: 0 }).catch(() => []),
    ]);
    const channels: Channel[] = list.map((p, i) => ({ name: p.name, active: p.active, campaign: p.campaign, snap: snaps[i], history: histories.get(snaps[i]?.channelId ?? '') ?? [] }));
    const today = marketToday(who.market), detail = async (p: Person) => inDetail(today, p.slug, channels[list.indexOf(p)], moments, !slug);
    const angle = job ? undefined : angleOf(question);
    // A release is a run of dates, and Coach turns dates into a plan. Territory teams plan elsewhere, so they aren't sent there.
    const coach = angle?.key === 'release' && named.length === 1 && !who.market.startsWith('team-') ? coachLink(who.market, named[0], moments) : undefined;
    const theirs = (i: number) => ({ artist: list[i].name, uploads: [...(snaps[i]?.recentUploads ?? []), ...(snaps[i]?.topEverVideos ?? [])] });
    const team = getTeam(q.get('team')), pageOf = (s: string) => team ? `/team/${team.slug}/${encodeURIComponent(s)}?k=${encodeURIComponent(q.get('k') ?? '')}` : `/watcher/${encodeURIComponent(s)}${who.market === 'uk' ? '' : `?market=${encodeURIComponent(who.market)}`}`;
    if (slug) {
      const facts = await detail(named[0]);
      return facts && { brief: job ? SNAPSHOT_BRIEF : withAngle(ARTIST_BRIEF, angle), workspace: who.market, facts, link: coach, look: { videos: [theirs(0)] } };
    }
    const about = (await Promise.all(named.map(detail))).flatMap(f => f ? [f] : []);
    // These jobs are about one channel. Across a list, only when one was named.
    return { brief: about.length === 1 ? withAngle(ROSTER_BRIEF, angle) : ROSTER_BRIEF, workspace: who.market, facts: rosterFacts(today, channels, moments, about), link: coach, look: { artists: list.map(p => ({ name: p.name, href: pageOf(p.slug) })), videos: list.map((_, i) => theirs(i)) } };
  }, 'We don’t have figures for that yet.');
}

function coachLink(market: string, person: Person, moments: MarketMoment[]) {
  const at = market === 'uk' ? '' : `market=${encodeURIComponent(market)}`, same = (a: string) => a.trim().toLowerCase() === person.name.trim().toLowerCase();
  const plan = moments.find(m => same(m.artist) && m.daysFromNow >= 0);
  return plan
    ? { href: `/coach/${encodeURIComponent(plan.planSlug)}${at && `?${at}`}`, label: 'Open the plan', line: `${person.name} has a campaign in Coach, with every date and what to make for it.` }
    : { href: `/coach?artist=${encodeURIComponent(person.slug)}${at && `&${at}`}#plan`, label: 'Plan it in Coach', line: 'Got a date? Coach turns it into a full plan: what to make, when it goes up, and what’s still missing.' };
}

/** Everything an artist's own page knows, for a question about them. */
async function inDetail(today: string, slug: string, channel: Channel, moments: MarketMoment[], short: boolean) {
  const { snap, history, name } = channel;
  if (!snap || snap.error) return null;
  const uploads = snap.recentUploads ?? [], nc = normalizeChannelData(snap, history);
  const [everyone, { whole, everything }, grids] = await Promise.all([getAllArtists(), withHistory(slug, uploads.filter(u => u.live !== 'upcoming')), rankGrids(uploads.filter(u => u.live !== 'upcoming')).catch(() => null)]);
  const artist = everyone.find(a => a.slug === slug);
  return artistFacts(today, channel, {
    moments, short, whole, everything,
    next: grids && channelMove({ name, everything, whole, lastUploadAt: snap.lastUploadAt, grids, views7: rawDelta(nc.views7d), uploads30: nc.cadence.uploads30d }),
    // The same weekly gains the page ranks its videos by.
    moving: grids ? [...grids.longform.items, ...grids.shorts.items].flatMap(v => v.recentGain && v.spanDays != null && v.spanDays >= 5 && v.spanDays <= 9 ? [{ title: v.title, gain: v.recentGain }] : []).sort((a, b) => b.gain - a.gain) : [],
    formats: formatPerformance(everything, whole ? 36_500 : 365),
    // Captions are left out: what YouTube tells us about them isn't sure enough to act on.
    gaps: artist ? detectOpportunities(artist, snap, null).filter(o => o.videoId && o.videoTitle && !/caption/i.test(o.subtype)).sort((a, b) => (b.videoViews ?? 0) - (a.videoViews ?? 0)).map(o => `${o.videoTitle}: ${o.subtype}`) : undefined,
  });
}
