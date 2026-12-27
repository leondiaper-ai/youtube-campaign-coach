/** A channel in a few lines, to send to someone. Only what we can see, in words anyone can follow, and one thing to do. */
export type SnapshotInput = {
  name: string;
  subs?: number | null; subs7?: number | null; views7?: number | null;
  uploads30: number; shorts30: number; lastUploadDays?: number | null;
  /** The recent upload most people have watched. */
  top?: { title: string; views: number; kind: 'Short' | 'Video'; daysAgo: number } | null;
  /** Only when somebody has named a campaign. */
  campaign?: { name: string; uploads: number; views: number | null } | null;
};

const num = (n: number) => n >= 1_000_000 ? `${(n / 1_000_000).toFixed(n >= 10_000_000 ? 0 : 1).replace(/\.0$/, '')}M` : n >= 1_000 ? `${(n / 1_000).toFixed(n >= 10_000 ? 0 : 1).replace(/\.0$/, '')}K` : String(n);
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const ago = (days: number) => days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
/** Hashtags are for YouTube, not for a message. */
const clean = (title: string) => title.replace(/(\s*#\S+)+\s*$/, '').trim() || title;
const quoted = (raw: string) => { const title = clean(raw); return `“${title.length > 70 ? `${title.slice(0, 67).trimEnd()}…` : title}”`; };

function next({ uploads30, shorts30, lastUploadDays, top }: SnapshotInput): string {
  if (!uploads30) return `Post a Short this week. ${lastUploadDays ? `The last upload was ${ago(lastUploadDays)}.` : 'There’s been nothing new for a month.'}`;
  if (!shorts30) return top?.kind === 'Video' ? `Cut a Short from ${quoted(top.title)} and link it to the full video.` : 'Make a Short from the latest video and link the two.';
  if (uploads30 <= 2) return 'Post a bit more often. One Short a week keeps the channel moving between releases.';
  if (shorts30 === uploads30) return 'Follow the Shorts with a full-length video, and link them to it.';
  if (!top) return 'Keep going at this pace.';
  return top.daysAgo <= 14 ? `Follow up ${quoted(top.title)} while it’s fresh.` : `Build on ${quoted(top.title)}, the most watched of the last month.`;
}

/** Their name is already at the top, so “Artist - Song” is just the song. */
const songOnly = (title: string, name: string) => title.toLowerCase().startsWith(name.toLowerCase()) ? title.slice(name.length).replace(/^\s*[-–—:|]\s*/, '') || title : title;

/** The figures, and the plain next step to use when nobody has written a better one. */
export function snapshotParts(input: SnapshotInput, today = new Date()): { figures: string; next: string } {
  const s = input.top ? { ...input, top: { ...input.top, title: songOnly(input.top.title, input.name) } } : input;
  const lines: string[] = [];
  // Nothing at all in a week is nearly always YouTube not having updated yet, so it's left out rather than called flat.
  if (s.subs != null) lines.push(`${num(s.subs)} subscribers${s.subs7 ? `, ${s.subs7 > 0 ? 'up' : 'down'} ${num(Math.abs(s.subs7))} this week` : ''}`);
  if (s.views7 != null && s.views7 > 0) lines.push(`${num(s.views7)} views this week`);
  lines.push(s.uploads30 ? `${many(s.uploads30, 'upload')} in 30 days${s.shorts30 ? s.shorts30 === s.uploads30 ? (s.uploads30 === 1 ? ', a Short' : ', all Shorts') : `, ${many(s.shorts30, 'Short')}` : ', no Shorts'}` : 'No uploads in 30 days');
  if (s.top && s.top.views > 0) lines.push(`Most watched lately: ${quoted(s.top.title)}, ${num(s.top.views)} views, posted ${ago(s.top.daysAgo)}`);
  if (s.campaign?.uploads) lines.push(`${s.campaign.name} so far: ${many(s.campaign.uploads, 'upload')}${s.campaign.views ? `, ${num(s.campaign.views)} views` : ''}`);
  return { figures: [`${s.name} on YouTube`, today.toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/London' }), '', ...lines.map(l => `• ${l}`)].join('\n'), next: `Next: ${next(s)}` };
}
export const channelSnapshot = (input: SnapshotInput, today = new Date()) => { const { figures, next } = snapshotParts(input, today); return `${figures}\n\n${next}`; };
/** What came back, set out like the rest of the message. Null if it isn't the two parts we asked for. */
export function snapshotPlan(answer: string): string | null {
  const text = answer.replace(/\*\*/g, '').replace(/^#+\s*/gm, '').replace(/^\s*[-*]\s+/gm, '• ').replace(/^(What[’']s happening|The plan):?[ \t]*$/gm, '$1').trim();
  return /^What[’']s happening\n/.test(text) && /\n\n?The plan\n+•/.test(text) ? text.replace(/\n+The plan\n+/, '\n\nThe plan\n') : null;
}

/** The most watched of a few recent uploads. */
export const mostWatched = <T extends { views: number }>(uploads: T[]): T | null => uploads.reduce<T | null>((best, u) => !best || u.views > best.views ? u : best, null);
/** "Tracking" is what we call an artist nobody has named a campaign for. */
export const namedCampaign = (name: string | null | undefined, uploads: number, views: number | null) => name && !/^tracking$/i.test(name.trim()) ? { name: name.trim(), uploads, views } : null;
