import { createHash } from 'node:crypto';

/** Leon's own Google keys for "never played here". He adds them on a page only his link opens; they live in Redis, never in this public code. */
export const GOOGLE_KEY = 'surf:google:keys';
export type GoogleKeys = { gemini?: string; model?: string; maps?: string };
const SETUP = { hash: 'b48f22849c518b1c7c5c733078a8a4c4d21094bfb0612812e81a1db2f47e4e5b', until: '2027-02-01' };
export const opens = (token: unknown, now = Date.now()) => typeof token === 'string' && /^[\w-]{43}$/.test(token) && now < Date.parse(SETUP.until) && createHash('sha256').update(token).digest('hex') === SETUP.hash;

export async function comeStore() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL, token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const { Redis } = await import('@upstash/redis');
  return new Redis({ url, token });
}

/** Acts "dream gig" can send somewhere ridiculous without their fans having been read first. */
export const DREAM_ACTS: Record<string, string> = {
  UCAlTDckOOQ2jREOvuCShGbw: "Bob Marley",
  UCPuuuhmMW7jh6roOrIV9yRw: "Grateful Dead",
  UCY2qt3dw2TQJxvBrDiYGHdQ: "Pink Floyd",
  UCT41vlFeZ_asAUCY7BOiJVQ: "WHAM!",
  UCbulh9WdLtEXiooRcYK7SWw: "Metallica",
  'UCiMhD4jzUqG-IgPzUmmytRQ': "Queen",
  'UCJ-FRbWianyv9q-Ly9whFQQ': "Nina Simone",
};
