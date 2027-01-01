import type { RowData, TopVideo } from '@/components/ChannelHealthBoard';
import { fmtNum, subsReadFlat } from './artists';

export const fmtDelta = (n: number) => `${n >= 0 ? '+' : ''}${fmtNum(n)}`;

export function fmtPct(n: number): string {
  if (!isFinite(n)) return '—';
  const sign = n >= 0 ? '+' : '';
  return `${sign}${Math.round(n)}%`;
}

export type Insight = {
  text: string;
  action: string;
  slug: string;
  category: 'growth' | 'conversion' | 'catalogue' | 'momentum' | 'cadence' | 'formats';
  score: number;
  videoId?: string;
  videoTitle?: string;
  /** What this tells you. A second finding has to bring something the first didn't. */
  says: ('views' | 'subs' | 'quiet' | 'change' | 'song' | 'no shorts' | 'video')[];
  /** The same finding without the week's views, for when the first one has already given them. */
  short?: string;
};

/** One editorial finding per artist. Related changes belong in the same story,
 * not as multiple rows competing for attention. A quiet channel with views
 * signals unexplained demand, not proven catalogue attribution. */
export function computeInsights(rows: RowData[], topVideos: TopVideo[] = []): Insight[] {
  const candidates: Insight[] = [];
  const reliable = rows.filter(r => r.slug);
  for (const r of reliable) {
    const views = r.views7Delta;
    const subs = r.subs7Delta;
    const goodMovement = r.movementConfidence !== 'stale' && r.dataStatus !== 'STALE' && r.dataStatus !== 'UNAVAILABLE';
    const goodViews = goodMovement && views != null && views > 0 && r.viewDataFreshness !== 'stale';
    const reliableWoW = goodViews && r.confidence !== 'LOW' && r.viewsWoW != null;
    const add = (category: Insight['category'], says: Insight['says'], text: string, action: string, score: number, short?: string) => {
      candidates.push({ category, says, text: `${r.name}: ${text}`, action, slug: r.slug, score, short: short && `${r.name}: ${short}` });
    };

    // Release-level window: a known multiformat song with no identifiable
    // Shorts support is actionable only when the release is recent and the
    // channel has meaningful activity. A channel-wide Shorts count is not
    // evidence that a particular song was supported.
    const stack = r.formatStack;
    const stackAge = stack ? (Date.now() - Date.parse(stack.firstAt)) / 86_400_000 : null;
    const timelyStack = stack && stackAge != null && Number.isFinite(stackAge)
      && stackAge >= 7 && stackAge <= 14 && stack.shorts === 0
      && stack.formats.length >= 2 && r.recentUploadFresh;

    // Evaluate independent evidence for distinct editorial stories.
    if (timelyStack) {
      add('formats', ['song'], `“${stack.song}” is in its 7–14 day follow-up window, with no matching Shorts found`,
        `Support “${stack.song}” with a Short drawn from the existing ${stack.formats.join(' + ')} assets, and link viewers to the main release. Confirm title matching before publishing.`,
        90);
    } if (goodViews && views >= 50000 && r.uploads30d === 0) {
      const growth = subs != null && subs > 0 ? ` and ${fmtDelta(subs)} subscribers` : '';
      add('catalogue', growth ? ['views', 'subs', 'quiet'] : ['views', 'quiet'], `${fmtDelta(views)} views${growth} in 7 days, no recent uploads`,
        'No recent uploads despite sustained audience activity. Where newer music is available, connect catalogue viewers through playlists, descriptions and eligible end screens.',
        70 + Math.log10(views + 1) * 5);
    } if (goodViews && views >= 5000 && subsReadFlat(r.subs, subs, views)) {
      add('conversion', ['views', 'subs'], `${fmtNum(views)} weekly views, subscriber count flat`,
        'Give viewers a clear next watch: feature a relevant release in channel playlists and eligible video end screens.',
        62 + Math.log10(views + 1) * 4, 'subscriber count flat');
    } if (reliableWoW && r.viewsWoW! <= -30) {
      add('cadence', ['change'], `views down ${Math.abs(Math.round(r.viewsWoW!))}% on last week`,
        r.uploads30d > 0
          ? 'Compare the latest uploads with the previous week and prioritise follow-up for the strongest current release.'
          : 'Check whether the publishing gap or an earlier release spike explains the decline before planning new content.',
        58 + Math.min(Math.abs(r.viewsWoW!), 100) / 8);
    } if (goodMovement && subs != null && subs >= 100) {
      const viewsNote = goodViews && views >= 10000 ? ` alongside ${fmtNum(views)} views` : '';
      add('growth', viewsNote ? ['subs', 'views'] : ['subs'], `${fmtDelta(subs)} subscribers this week${viewsNote}`,
        r.uploads30d > 0
          ? r.shorts30d === 0 && r.uploads30d >= 2
            ? 'Recent uploads are attracting an audience, but no Shorts were published this month. Prioritise a cut-down from the strongest current release.'
            : 'Keep the current release going while people are watching. Open the channel for what to make next.'
          : 'Subscriber growth without new uploads: review which existing videos are gaining views before deciding on follow-up content.',
        52 + Math.log10(subs + 1) * 5, `${fmtDelta(subs)} subscribers this week`);
    } if (reliableWoW && r.viewsWoW! >= 35 && views! >= 10000) {
      add('momentum', ['change', 'views'], `views up ${Math.round(r.viewsWoW!)}% week on week (${fmtNum(views!)} this week)`,
        r.uploads30d > 0
          ? 'Check which recent uploads account for the rise and build on the format with the strongest evidence.'
          : 'The channel is growing without new uploads. Check which older videos are moving before recommending a release connection.',
        45 + Math.min(r.viewsWoW!, 300) / 15, `views up ${Math.round(r.viewsWoW!)}% week on week`);
    } if (goodViews && views >= 10000 && r.uploads30d === 0) {
      add('cadence', ['views', 'quiet'], `${fmtNum(views)} weekly views despite no uploads in 30 days`,
        'Identify the videos behind current demand and consider a relevant follow-up if there is an active release.',
        40, 'no uploads in 30 days');
    } if (r.recentUploadFresh && stack && stackAge != null && stackAge >= 7 && stackAge <= 30 && stack.shorts === 0 && stack.formats.length >= 2) {
      add('formats', ['song'], `“${stack.song}” has ${stack.formats.length} release formats but no matching Shorts found`,
        `Review whether “${stack.song}” has a suitable Short and link it to the main release. Confirm the asset titles before publishing.`,
        38);
    } if (r.uploads30d >= 4 && r.shorts30d === 0 && goodViews && views >= 10000) {
      add('formats', ['no shorts'], `${r.uploads30d} uploads this month, no Shorts`,
        'Check whether a strong current long-form upload has a suitable short-form cut-down.',
        35);
    }
    // Coverage gaps can be actionable even without reliable week-on-week
    // movement. Require a meaningful current audience and fresh upload data.
    if (r.recentUploadFresh && r.uploads30d >= 3 && r.shorts30d === 0
        && goodViews && views >= 3000) {
      add('formats', ['no shorts'], `${r.uploads30d} uploads in 30 days, but no Shorts`,
        'Review recent long-form assets for one relevant vertical cut-down. This is a channel-level gap, not proof that an individual song lacks Shorts.',
        43);
    }
    if (r.recentUploadFresh && r.uploads30d === 0 && goodViews && views >= 3000) {
      add('cadence', ['views', 'quiet'], `no uploads in 30 days despite ${fmtNum(views)} weekly views`,
        'Identify the videos driving current listening before choosing a relevant next upload.',
        44, 'no uploads in 30 days');
    }
    if (goodViews && views >= 3000 && r.subs != null && r.subs >= 1000 && subsReadFlat(r.subs, subs, views)) {
      add('conversion', ['views', 'subs'], `${fmtNum(views)} weekly views without measured subscriber growth`,
        'Check the featured release, playlists and end screens to make the next watch easier. Public subscriber counts are rounded.',
        48, 'no measured subscriber growth');
    }

  }
  // Add single videos that moved. `velocity` is the measured views gained in the last 7 days (see
  // rankWeeklyVideoGains), so say it that way: calling it a daily average overstated videos about tenfold.
  const roster = new Set(rows.map(r => r.slug));
  for (const video of [...topVideos].sort((a, b) => b.velocity - a.velocity)) {
    if (!roster.has(video.artistSlug) || !Number.isFinite(video.velocity) || video.velocity < 500) continue;
    candidates.push({
      slug: video.artistSlug,
      videoId: video.videoId,
      videoTitle: video.title,
      says: ['video'],
      category: video.daysAgo > 30 ? 'catalogue' : 'momentum',
      text: `${video.artistName}: “${video.title}” gained ${fmtNum(video.velocity)} views this week`,
      action: video.daysAgo > 30
        ? 'Existing catalogue demand is worth reviewing. Check relevant playlists and end screens before connecting it to a current release.'
        : 'Review whether a related Short or follow-up asset could build on this video.',
      score: 37 + Math.log10(video.velocity) * 3,
    });
  }

  // More than one finding can matter for an artist, but never a wall of them: two at most, best evidence first. The second
  // has to add something, so a card can't give the week's views and subscribers and then give them again under “Also”.
  const first = new Map<string, Insight>(), full = new Set<string>();
  const insights: Insight[] = [];
  for (const item of candidates.sort((a, b) => b.score - a.score || a.text.localeCompare(b.text))) {
    const lead = first.get(item.slug);
    if (!lead) { first.set(item.slug, item); insights.push(item); continue; }
    if (full.has(item.slug) || (item.category === lead.category && !!item.videoId === !!lead.videoId)) continue;
    if (!item.videoId && item.says.every(fact => lead.says.includes(fact))) continue;
    full.add(item.slug);
    insights.push(lead.says.includes('views') && item.short ? { ...item, text: item.short } : item);
  }
  return insights;
}

/** One entry per artist, so nobody shows up three times in a week. The rest of what we found goes in `related`. */
export function groupWeeklyInsights<T extends { slug: string }>(items: T[]): (T & { related: T[] })[] {
  const groups = new Map<string, T & { related: T[] }>();
  for (const item of items) {
    const previous = groups.get(item.slug);
    if (previous) previous.related.push(item);
    else groups.set(item.slug, { ...item, related: [] });
  }
  return Array.from(groups.values());
}
