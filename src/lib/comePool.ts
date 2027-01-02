import { FRONT } from './comeKeys';

/**
 * The artists "come play here" goes round by itself: the eight on the front page, and everybody in here.
 * Anyone a visitor looks up joins too, if YouTube says they're a music channel, it isn't made for children, and enough of their fans have asked.
 * What's kept is the channel, its picture, five songs and the counts. Comments stay with the reading and go when it does, after three weeks.
 */
export const POOL_KEY = 'surf:come:pool:v1';
export type PoolAct = { c: string; a: string; at: string; fans: number; asks: number; songs: [string, string][]; face: string; h: string };
/**
 * Chosen by us, each handle checked on YouTube as the artist's own. A visit brings in one that's missing, or whose three weeks are up.
 * At most once a day each, and only while plenty of the day's new readings are left for visitors.
 */
export const SEEDS = ['@tameimpala', '@billieeilish', '@burnaboy', '@tylerthecreator', '@lanadelrey', '@deftones', '@rosalia', '@bjork',
  '@coldplay', '@thecure', '@stromae', '@badbunnypr', '@auroramusic', '@sigurros', '@rammsteinofficial', '@systemofadown', '@theweeknd', '@sza', '@mitskileaks', '@blonded'];
export const SEEDS_A_DAY = 6;
export const FRESH_DAYS = 20;

type Board = { channel: string; by: string; fans: number; asks: number; rows: { q: string; id: string; v: string | null }[] };
/** Enough to fly round, and somebody has to have read what they wrote. */
export function canJoin(b: Board, topics: string[], forKids: boolean): boolean {
  return b.by === 'gemini' && !FRONT[b.channel] && !forKids && topics.some(t => /\/(.*_)?music(_.*)?$/i.test(t)) && b.asks >= 20 && b.rows.filter(r => r.q && r.id && r.v).length >= 8;
}
export const fresh = (x: PoolAct, now = Date.now()) => now - Date.parse(x.at) < FRESH_DAYS * 86_400_000;

/** Channels that go by something other than the artist's name. */
const REALLY: Record<string, string> = { '@blonded': 'Frank Ocean' };
export const reallyNamed = (handle: string | undefined, name: string) => REALLY[(handle ?? '').toLowerCase()] ?? name;

/** For our chosen artists from somewhere on the list: YouTube only knows the country the channel was set up in, which can be their label's. */
const FROM: Record<string, string> = { 'björk': 'Iceland', 'sigur rós': 'Iceland', 'burna boy': 'Nigeria', 'bad bunny': 'Puerto Rico' };
/** Nobody has to beg them to play at home. */
export const homeFor = (name: string, country = '') => FROM[name.normalize('NFC').toLowerCase().trim()] ?? country;
