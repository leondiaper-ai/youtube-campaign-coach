/** Saved reads, finished deep dives, and the limits that keep YouTube's daily allowance safe for the rest of the tools. */
import { gunzipSync, gzipSync } from 'node:zlib';
import { Redis } from '@upstash/redis';

let client: Redis | null | undefined;
export function store(): Redis | null {
  if (client !== undefined) return client;
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return (client = url && token ? new Redis({ url, token }) : null);
}
const pack = (v: unknown) => `z:${gzipSync(JSON.stringify(v)).toString('base64')}`;
export async function load<T>(key: string): Promise<T | null> {
  const s = await store()?.get<string>(key);
  return typeof s === 'string' && s.startsWith('z:') ? JSON.parse(gunzipSync(Buffer.from(s.slice(2), 'base64')).toString()) as T : null;
}
export const save = (key: string, v: unknown, seconds: number) => store()?.set(key, pack(v), { ex: seconds });

/** Read it and remove it in one go, so nothing can be used twice. */
export async function take<T>(key: string): Promise<T | null> {
  const s = await store()?.getdel<string>(key);
  return typeof s === 'string' && s.startsWith('z:') ? JSON.parse(gunzipSync(Buffer.from(s.slice(2), 'base64')).toString()) as T : null;
}

/** YouTube's allowance starts again at midnight in California. */
const quotaDay = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
async function count(key: string, seconds: number): Promise<number> {
  const s = store(); if (!s) return 0;
  const n = await s.incr(key); if (n === 1) await s.expire(key, seconds);
  return n;
}
/** A read costs roughly 25 to 60 units of a shared 10,000 a day. */
const READS_A_DAY = 40, READS_AN_HOUR = 10, FINDS_AN_HOUR = 60, SEARCHES_A_DAY = 25;
export const mayRead = async (who: string) => (await count(`dd:h:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= READS_AN_HOUR && (await count(`dd:day:${quotaDay()}`, 172_800)) <= READS_A_DAY;
export const mayFind = async (who: string) => (await count(`dd:f:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= FINDS_AN_HOUR;
export const maySearch = async () => (await count(`dd:s:${quotaDay()}`, 172_800)) <= SEARCHES_A_DAY;
/** A look at a live campaign costs about ten units, and each artist is read twice an hour at most. */
const PEEKS_A_DAY = 150;
export const mayPeek = async () => (await count(`dd:p:${quotaDay()}`, 172_800)) <= PEEKS_A_DAY;
/** A few comments put into English, a fraction of a cent. */
export const mayTranslate = async () => (await count(`dd:tr:${new Date().toISOString().slice(0, 10)}`, 172_800)) <= 60;
export const mayEdit = async (who: string) => (await count(`dd:ed:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= 30;
/** Filling in the market in the background never eats more than this much of the day's reads. */
export const mayFill = async () => (await count(`dd:fill:${quotaDay()}`, 172_800)) <= 30;
/** Enough for a busy office, not enough to skew a tally. */
export const mayCount = async (who: string) => (await count(`dd:ct:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= 200;
/** A pasted plan is read again each time it's edited, so this is roomy. */
export const mayPaste = async (who: string) => (await count(`dd:pa:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= 240;
export const mayKnock = async (who: string) => (await count(`dd:kn:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= 60;
/** A written deep dive costs about ten US cents. This is the most it can spend in a day, whoever turns up. */
const WRITES_A_DAY = 40, WRITES_AN_HOUR = 6;
export const mayWrite = async (who: string) => (await count(`dd:wh:${who}:${new Date().toISOString().slice(0, 13)}`, 3600)) <= WRITES_AN_HOUR && (await count(`dd:w:${new Date().toISOString().slice(0, 10)}`, 172_800)) <= WRITES_A_DAY;
export const visitor = (h: Headers) => (h.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim().slice(0, 45);
