import { FRONT } from './comeKeys';

/**
 * The artists "come play here" goes round by itself: the eight on the front page, and everybody in here.
 * Anyone a visitor looks up joins too, if YouTube says they're a music channel, it isn't made for children, and enough of their fans have asked.
 * What's kept is the channel, its picture, five songs and the counts. Comments stay with the reading and go when it does, after three weeks.
 */
export const POOL_KEY = 'surf:come:pool:v1';
export type PoolAct = { c: string; a: string; at: string; fans: number; asks: number; songs: [string, string][]; face: string; h: string };
/** Read first, so there's a wide spread from day one. These get read again when their three weeks are up. */
export const SEEDS = ['@tameimpala', '@billieeilish', '@burnaboy', '@fredagainagainagainagainagain', '@tylerthecreator', '@lanadelrey', '@deftones', '@rosalia', '@khruangbin', '@bjork'];
export const FRESH_DAYS = 20;

type Board = { channel: string; by: string; fans: number; asks: number; rows: { q: string; id: string; v: string | null }[] };
/** Enough to fly round, and somebody has to have read what they wrote. */
export function canJoin(b: Board, topics: string[], forKids: boolean): boolean {
  return b.by === 'gemini' && !FRONT[b.channel] && !forKids && topics.some(t => /\/(.*_)?music(_.*)?$/i.test(t)) && b.asks >= 20 && b.rows.filter(r => r.q && r.id && r.v).length >= 8;
}
export const fresh = (x: PoolAct, now = Date.now()) => now - Date.parse(x.at) < FRESH_DAYS * 86_400_000;
