/** What the pages we send to YouTube say about a release or a channel. Plain words, and nothing the figures don't show. */

export const compact = (n: number) => Math.abs(n) >= 1e6 ? `${(n / 1e6).toFixed(Math.abs(n) >= 1e7 ? 0 : 1).replace(/\.0$/, '')}M` : Math.abs(n) >= 1e3 ? `${(n / 1e3).toFixed(Math.abs(n) >= 1e4 ? 0 : 1).replace(/\.0$/, '')}K` : String(n);
export const signed = (n: number) => `${n > 0 ? '+' : ''}${compact(n)}`;
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/** The title says what a release is more reliably than the label it was filed under: an LP isn't a single. */
export function releaseKind(title: string, filed = ''): string {
  if (/\bsingle\b/i.test(title)) return 'Single';
  if (/\b(announce\w*|pre-?order\w*|pre-?save\w*)\b/i.test(title)) return 'Announcement';
  if (/\b(album|lp|mixtape)\b/i.test(title)) return 'Album';
  if (/\bep\b/i.test(title)) return 'EP';
  return ({ 'New Single': 'Single', 'Album Drop': 'Album', 'Content Moment': '' } as Record<string, string>)[filed] ?? filed;
}

export function inDays(days: number): string {
  return days < 0 ? 'Out now' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days < 21 ? `In ${days} days` : days < 60 ? `In ${Math.round(days / 7)} weeks` : `In ${Math.round(days / 30.4)} months`;
}
export const ago = (days: number) => days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;

/** What has gone up lately, e.g. "33 Shorts and 2 longer videos in the last 30 days". */
export function madeLately(shorts: number, longer: number): string {
  const parts = [shorts > 0 && count(shorts, 'Short'), longer > 0 && count(longer, 'longer video')].filter(Boolean);
  return parts.length ? `${parts.join(' and ')} in the last 30 days` : '';
}

type Spotlit = { uploads30d: number; shorts30d: number; longform30d: number; subs7d: number | null; subsPer1kViews: number | null; recentVideos: { title: string; velocity: number; isShort?: boolean; format?: string }[] };
/** Why a channel is in the spotlight: one line, then up to three things worth copying. */
export function spotlightWords(c: Spotlit): { headline: string; working: string[] } {
  const growing = (c.subs7d ?? 0) > 0;
  const headline = growing && c.uploads30d >= 8 ? 'Posting often and gaining subscribers.'
    : growing ? 'Viewers are turning into subscribers.'
    : c.shorts30d > 0 && c.longform30d > 0 ? 'Shorts and longer videos are both going up.' : 'An active channel with room to post more.';
  const working: string[] = [];
  const made = madeLately(c.shorts30d, c.longform30d);
  if (made) working.push(`${made}.`);
  if (c.subsPer1kViews != null && c.subsPer1kViews >= 3) working.push(`About ${Math.round(c.subsPer1kViews)} new subscribers for every 1,000 views this week.`);
  const top = [...c.recentVideos].sort((a, b) => b.velocity - a.velocity)[0];
  if (top && top.velocity >= 3000) working.push(`Fastest lately: ${top.title}, at about ${compact(top.velocity)} views a day.`);
  return { headline, working };
}
