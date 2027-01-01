import type { Artist } from './artists';
import { catalogueStoreKv, readCatalogueIndex, writeCatalogue, type CatalogueIndexEntry, type CatalogueVideo } from './catalogueStore';
import { fetchFullCatalogue } from './fullCatalogue';

/**
 * Full channel histories, kept without anyone pressing anything.
 *
 * They used to be collected by hand, so every channel added since the last time (63 of 315 on 1 January 2027, Pendulum
 * among them) had only its last year to go on, and "What works here" said there wasn't enough. Now a channel's is read
 * the first time someone opens its page, and the morning run picks up the rest and reads each one again inside the
 * 30 days YouTube gives us before figures have to be refreshed.
 */
const DAY = 86_400_000;
export const FRESH_DAYS = 28;
/** About a unit for every 25 videos. YouTube gives us 10,000 a day, and the morning run has first call on them. */
const UNITS_A_RUN = 400;
const units = (videos: number) => Math.ceil(videos / 50) * 2 + 2;

type Who = Pick<Artist, 'slug' | 'channelHandle'>;
const tryKey = (slug: string) => `cat:try:${slug}`;

export const isStale = (fetchedAt: string | null | undefined, now = Date.now()) => !(Date.parse(fetchedAt ?? '') > now - FRESH_DAYS * DAY);

/** Who to read next: channels we hold nothing for, then the ones read longest ago. */
export function nextHistories<T extends Who>(artists: T[], index: CatalogueIndexEntry[], now = Date.now()): T[] {
  const held = new Map(index.map(e => [e.slug, e]));
  const due = artists.filter(a => a.channelHandle && isStale(held.get(a.slug)?.fetchedAt, now));
  return due.sort((a, b) => (Date.parse(held.get(a.slug)?.fetchedAt ?? '') || 0) - (Date.parse(held.get(b.slug)?.fetchedAt ?? '') || 0));
}

/** Read one channel's whole history and save it. */
export async function collectHistory(a: Who) {
  const j = await fetchFullCatalogue(a.channelHandle!, { search: false });
  const videos: CatalogueVideo[] = j.videos.map(v => ({
    id: v.id, title: v.title, publishedAt: v.publishedAt ?? '', durationSec: v.durationSec, isShort: v.isShort,
    views: v.views, likes: v.likes, comments: v.comments, wasLive: v.wasLive,
  }));
  const dates = videos.map(v => v.publishedAt).filter(Boolean).sort();
  const saved = await writeCatalogue({
    slug: a.slug, handle: a.channelHandle!, channelId: j.channel.id, capped: j.capped, retrieved: videos.length,
    fetchedAt: new Date().toISOString(), oldest: dates[0] ?? null, newest: dates[dates.length - 1] ?? null, videos,
  });
  return { retrieved: videos.length, capped: j.capped, saved };
}

/** Only one reader at a time for a channel. One that fails is left alone for a day, so it can't eat the allowance. */
async function claim(slug: string): Promise<'mine' | 'busy' | 'failed' | 'off'> {
  const store = await catalogueStoreKv();
  if (!store || !process.env.YOUTUBE_API_KEY) return 'off';
  if (await store.set(tryKey(slug), 'busy', { nx: true, ex: 300 })) return 'mine';
  return (await store.get(tryKey(slug))) === 'failed' ? 'failed' : 'busy';
}
async function collectClaimed(a: Who) {
  const store = await catalogueStoreKv();
  try {
    const got = await collectHistory(a);
    if (!got.saved) throw new Error('nothing to save');
    await store?.del(tryKey(a.slug));
    return got;
  } catch (e) {
    await store?.set(tryKey(a.slug), 'failed', { ex: 86_400 });
    console.warn('[history] could not read', a.slug, String((e as Error)?.message ?? e).slice(0, 160));
    return null;
  }
}

/** For a page: start reading this channel once the page has gone out. True when its history is on the way. */
export async function historyOnItsWay(a: Who, fetchedAt: string | null | undefined, later: (job: () => Promise<unknown>) => void): Promise<boolean> {
  if (!a.channelHandle || !isStale(fetchedAt)) return false;
  try {
    const got = await claim(a.slug);
    if (got === 'mine') later(() => collectClaimed(a));
    return got === 'mine' || got === 'busy';
  } catch { return false; }
}

/** For the morning run: fill the gaps and refresh the oldest, until the time or the allowance is up. */
export async function keepHistories(artists: Who[], until: number) {
  const due = nextHistories(artists, await readCatalogueIndex());
  let spent = 0, read = 0, failed = 0;
  for (const a of due) {
    if (Date.now() > until || spent >= UNITS_A_RUN) break;
    if (await claim(a.slug) !== 'mine') continue;
    const got = await collectClaimed(a);
    if (got) { read++; spent += units(got.retrieved); } else { failed++; spent += 2; }
  }
  return { due: due.length, read, failed, units: spent };
}
