import { redis } from './siteLock';
import { DAY_KEY, KEEP_DAYS } from './usage';

/** Notes that something broke: which tool, and which part, from our own words. Never the error, who it was or what they were looking at. */
export async function broke(tool: string, part: string): Promise<void> {
  if (process.env.VERCEL_ENV !== 'production') return;
  const key = DAY_KEY(new Date().toISOString().slice(0, 10));
  await redis([['HINCRBY', key, `broke:${tool}:${part.slice(0, 60)}`, 1], ['EXPIRE', key, KEEP_DAYS * 86_400]]).catch(() => null);
}
