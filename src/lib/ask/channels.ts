import { ASK_HOLD, askBrief, askCost, figure } from '@/lib/coach/ask';
import { daysSince, weekEnded, deriveFromLive, type LiveSnap, type RecentUpload } from '@/lib/artists';
import { PRACTICE } from '@/lib/deepdive/practice';
import type { FormatPerformance } from '@/lib/formatPerformance';
import { lastReleases, rhythm, songList } from './intel';
import { lessons, ownDive } from './know';
import { LEAD_MAX } from './lead';
import { kindsOut, whatsMissing } from '@/lib/missing';
import type { MarketMoment } from '@/lib/marketScope';
import type { ChannelSnapshot } from '@/lib/snapshots';
import { normalizeChannelData, rawDelta } from '@/lib/youtube/normalizeChannelData';

/** Ask about a team's channels, or about one of them. The figures are the ones on the page they asked from, and no other team's. */
const NOTES = `- A month or place in a title is when or where it was filmed. It's not something coming up. Only "releases" and "coming_up_on_youtube" are ahead.
- "not_found_on_the_channel" means we didn't find it, not that it doesn't exist. Say "we can't find".
- "not measured yet" means we haven't tracked the channel for long enough. Say that rather than guessing.
- "active campaign" marks the artists the team is working hardest on. Weigh those first.
- "releases" are the dates in the team's own plans. An artist with none may still have something coming that nobody has added.
- "whats_missing" is what their own page says is missing. If they ask, that's the answer. Say it first, in a few words, then what to do about it.
- "full_videos_by_kind" is how many of each we can see and when the last one went up. A kind that stopped months ago is a gap, most of all when it's what the artist is known for.
- "last_releases" is how their last songs went out, newest first, counted from the day the first full video went up. Shorts are counted whether or not they're about that song.
- Lifetime views favour older videos. Don't call a new video weak because an old one has more.`;
export const ROSTER_BRIEF = askBrief(`You help a music team look after their artists' YouTube channels. You're given one line on each channel as JSON, then a question.`,
  `${NOTES}
- "asked_about" is the full detail on the artists they named. If it's there, the question is about them: answer from it, not from "on_their_screen", which is about other channels. Its "do_next" is what that artist's own page says to do, so don't go against it.
- When you say something is working, name the video that shows it, in quotation marks, so they can go and watch it.
- "on_this_list_too" are the channels with no figures here. If the question is about everyone, say you looked at the busiest ones. If it's about one of these, or a name you can't place, say to open that artist's page and ask there.`);
export const ARTIST_BRIEF = askBrief(`You help a music team run one artist's YouTube channel. You're given what we know about the channel as JSON, then a question.`, NOTES);

/** The end of a snapshot somebody is about to send: what's going on, and a plan. The figures are already at the top of it. */
export const SNAPSHOT_QUESTION = 'Write the end of the snapshot.';
export const SNAPSHOT_BRIEF = askBrief(`You write the end of a short message about one artist's YouTube channel, for a music team to send to the artist, their manager or their label. You're given what we know about the channel as JSON.`, NOTES, `WRITING
- Write exactly these two parts, with these two headings on their own lines, and nothing before or after:
What’s happening
The plan
- "What’s happening" is one or two sentences: the most useful thing going on right now that a figure alone wouldn't tell them. Which song is moving, what fans keep saying in the comments, what a new upload has started. Name it. The totals for subscribers, views and uploads are already above, so don't repeat those.
- "The plan" is three lines, each starting with "- ". Each is one thing to make or do: the song, the format, what's in it, and when. Start with "do_next". Then what follows from it.
- Say when with "This week", "Next week" and so on, or the real date if it's in "releases" or "coming_up_on_youtube". Never make up a release or a date.
- Write about the artist by name, or as they, she or he if the facts make that clear. Never "you": it could be going to anyone on the team.
- 85 words at most for everything. Plain sentences, the way you'd say it out loud. No bold, no emoji, no hashtags, no sign-off.
- Warm and easygoing, like good news from a friend who works on it. No hype and no promises.
- It should read well to someone who has never seen our pages, so don't mention them, our deep dive or where an idea came from. Suggest, don't tell them off, and don't list what's wrong with the channel.`);

export type Channel = { name: string; snap: LiveSnap | null; history: ChannelSnapshot[]; active?: boolean; campaign?: string };

const day = (iso?: string | null) => iso?.slice(0, 10) ?? '';
const isShort = (u: RecentUpload) => u.durationSec <= 62;
const video = (u: RecentUpload) => `${u.title.slice(0, 90)} | ${u.live === 'upcoming' ? `Premiere or stream set for ${day(u.scheduledStart) || 'a date to come'}` : `${isShort(u) ? 'Short' : 'video'} | ${day(u.publishedAt)} | ${figure(u.viewCount) ?? 'no'} views`}`;
/** A week of exactly nothing is nearly always YouTube not having updated yet, or a rounded subscriber count, so it isn't called flat. */
const change = (n: number | null, what: 'views' | 'subscribers') => n === 0 ? (what === 'views' ? 'views this week not updated by YouTube yet' : 'subscribers this week too small a change to see') : n == null ? `${what} this week not measured yet` : `${n < 0 ? '-' : '+'}${figure(Math.abs(n))} ${what} this week`;
const plain = (name: string) => name.toLowerCase().replace(new RegExp('[^\\p{L}\\p{N}]', 'gu'), '');
const same = (a: string, b: string) => plain(a) === plain(b);
const releases = (name: string, moments: MarketMoment[]) => Array.from(new Set(moments.filter(m => same(m.artist, name) && m.daysFromNow >= 0).map(m => `${m.dateISO}: ${m.title}`)));

function basics({ snap, history }: Channel) {
  const nc = normalizeChannelData(snap, history), subs = rawDelta(nc.subs7d), views = rawDelta(nc.views7d);
  const last = snap?.lastUploadAt ? daysSince(snap.lastUploadAt) : null, known = nc.lastKnownGood;
  // Days behind: the last full week YouTube gave us, with the day it ended.
  const held = views == null && known.views7d != null && known.views7d > 0 && known.daysAgo ? `+${figure(known.views7d)} views in the week to ${weekEnded(known.daysAgo)}, and YouTube hasn’t updated since` : null;
  return {
    views, read: snap ? deriveFromLive(snap, { subs7Delta: subs, views7Delta: views })?.reason : undefined,
    size: nc.subs == null ? 'subscribers not known' : `${figure(nc.subs)} subscribers`,
    week: [held ?? change(views, 'views'), change(subs, 'subscribers')],
    posting: `${nc.cadence.uploads30d} uploads in 30 days, ${nc.cadence.shorts30d} of them Shorts`,
    last: last == null ? 'last post not known' : `last posted ${last} days ago`,
  };
}

/** What fits in a question without it costing more than we set aside. */
export const ROSTER_ROOM = 20_000;

/** One line a channel: the ones being worked first, then whoever is moving most. */
export function rosterFacts(today: string, channels: Channel[], moments: MarketMoment[] = [], named: unknown[] = []) {
  const lines = channels.map(c => ({ c, b: basics(c) }))
    .sort((x, y) => Number(!!y.c.active) - Number(!!x.c.active) || (y.b.views ?? -1) - (x.b.views ?? -1))
    .map(({ c, b }) => {
      const month = Date.now() - 30 * 86_400_000;
      const best = (c.snap?.recentUploads ?? []).filter(u => u.live !== 'upcoming' && Date.parse(u.publishedAt) > month).sort((a, z) => z.viewCount - a.viewCount)[0];
      const next = releases(c.name, moments).slice(0, 2);
      if (!c.snap || c.snap.error) return `${c.name}: no figures yet`;
      return `${c.name}: ${[c.active && `active campaign${c.campaign ? ` (${c.campaign.slice(0, 60)})` : ''}`, b.size, ...b.week, b.posting, b.last, b.read, best && `biggest in 30 days: ${video(best)}`, next.length && `releases: ${next.join('; ')}`].filter(Boolean).join('. ')}`;
    });
  const fits: string[] = [];
  let room = ROSTER_ROOM - (named.length ? JSON.stringify(named).length : 0);
  for (const line of lines) { if ((room -= line.length) < 0) break; fits.push(line); }
  const rest = lines.slice(fits.length).map(line => line.slice(0, line.indexOf(': '))).join(', ');
  return { today, asked_about: named.length ? named : undefined, channels: fits, on_this_list_too: rest.slice(0, 2500) || undefined, advice: Object.values(PRACTICE).map(p => p.line), ...lessons() };
}

/** When each kind of full-length video last went up, so what's missing shows, not just what's there. */
function kinds(uploads: RecentUpload[]) {
  const { newest, kinds: all } = kindsOut(uploads), when = (u: RecentUpload) => `${u.title.slice(0, 80)} | ${day(u.publishedAt)}`;
  return [newest ? `newest full-length video of any kind: ${when(newest)}` : 'no full-length video in the uploads we hold', ...all.map(k => k.newest ? `${k.name}: ${k.count}, newest ${when(k.newest)}` : `${k.name}: none found`)];
}

/** One channel, in the detail its own page has. */
export function artistFacts(today: string, channel: Channel, more: { moments?: MarketMoment[]; formats?: FormatPerformance | null; gaps?: string[]; moving?: { title: string; gain: number }[]; next?: { title: string; why: string; studio?: string } | null; short?: boolean; /** Every upload we hold, for how long it's been since each kind of video. */ everything?: RecentUpload[]; whole?: boolean } = {}) {
  const b = basics(channel), uploads = channel.snap?.recentUploads ?? [], out = uploads.filter(u => u.live !== 'upcoming');
  const newest = [...out].sort((a, z) => Date.parse(z.publishedAt) - Date.parse(a.publishedAt)).slice(0, more.short ? 10 : 16), seen = new Set(newest.map(u => u.id));
  const biggest = Array.from(new Map([...(channel.snap?.topEverVideos ?? []), ...out].map(u => [u.id, u] as const)).values()).sort((a, z) => z.viewCount - a.viewCount).slice(0, more.short ? 6 : 12);
  const formats = more.formats;
  return {
    artist: channel.name, today, active_campaign: channel.active ? channel.campaign || true : undefined,
    channel: [b.size, ...b.week, b.posting, b.last], where_it_is: b.read,
    do_next: more.next ? `${more.next.title}. ${more.next.why}` : undefined,
    check_in_studio: more.next?.studio,
    releases: releases(channel.name, more.moments ?? []),
    coming_up_on_youtube: uploads.filter(u => u.live === 'upcoming').slice(0, 5).map(video),
    gained_most_this_week: more.moving?.map(v => `${v.title.slice(0, 90)} | ${figure(v.gain)} more views`),
    newest: newest.map(video),
    biggest: biggest.filter(u => !seen.has(u.id)).map(video),
    formats: formats && [formats.hero, ...formats.support].flatMap(r => r ? [`${r.label}: a typical one gets ${figure(r.median)} views (${r.count} uploads)`] : [])
      .concat(formats.shorts ? [`Shorts: a typical one gets ${figure(formats.shorts.median)} views (${formats.shorts.count} uploads)`] : []),
    whats_missing: whatsMissing(more.everything ?? out, !!more.whole, Date.now(), formats?.support[0]?.type)?.says,
    full_videos_by_kind: kinds(more.everything ?? out),
    last_releases: lastReleases(channel.name, more.everything ?? out),
    ...(more.short ? {} : { songs: songList(channel.name, more.everything ?? out, more.moving), ...rhythm(more.whole ? more.everything ?? out : out) }),
    not_found_on_the_channel: more.gaps?.slice(0, 8),
    comments: newest.flatMap(u => u.topComments ?? []).sort((a, z) => z.likeCount - a.likeCount).slice(0, 6).map(c => c.text.replace(/\s+/g, ' ').slice(0, 160)),
    our_deep_dive: ownDive(channel.name, more.everything ?? out),
    ...(more.short ? {} : { advice: Object.values(PRACTICE).map(p => p.line), ...lessons(channel.name) }),
  };
}

/** The most a question about a full list could cost, so a test can hold it under what we set aside. */
export const rosterWorst = (facts: unknown, brief: string) => askCost(Math.ceil((JSON.stringify(facts).length + brief.length + LEAD_MAX) / 3), 3500) <= ASK_HOLD;

const words = (s: string) => ` ${s.toLowerCase().normalize('NFKD').replace(new RegExp('\\p{M}', 'gu'), '').replace(/['’]s\b/g, '').replace(new RegExp('[^\\p{L}\\p{N}]+', 'gu'), ' ').trim()} `;
/** How people say a channel's name: "KayMuni Official" is KayMuni, "The Vaccines" is the vaccines or vaccines, "Elyanna اليانا" is Elyanna. */
const spoken = (name: string) => {
  const full = words(name).trim(), short = full.replace(/^the /, '').replace(/ (?:official|music|topic|tv|live|band|records)$/, '');
  return Array.from(new Set([full, short, short.replace(/[^a-z0-9 ]+/g, ' ').replace(/ +/g, ' ').trim()])).filter(n => n.length > 1);
};
/** The artists a question names, longest name first. A few are ordinary words ("bed", "Lucky"), and reading one too many does no harm. */
export function namedIn<T extends { name: string }>(question: string, list: T[], most = 2): T[] {
  const asked = words(question);
  return list.map(p => ({ p, n: Math.max(0, ...spoken(p.name).filter(n => asked.includes(` ${n} `)).map(n => n.length)) })).filter(x => x.n > 0).sort((a, b) => b.n - a.n).slice(0, most).map(x => x.p);
}
