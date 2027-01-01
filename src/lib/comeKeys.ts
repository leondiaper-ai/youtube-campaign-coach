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

type Store = { incr(key: string): Promise<number>; expire(key: string, seconds: number): Promise<unknown> };
/** YouTube's and Google's allowances start again at midnight in California, so days are counted there. */
export const quotaDay = (d = new Date()) => d.toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
/** One turn at something that runs out. Per visitor an hour first, so nobody uses up everybody's day. Their address is only kept for that hour. */
export async function turn(store: Store, what: string, headers: Headers, each: number, all: number): Promise<'ok' | 'slow' | 'full'> {
  const who = (headers.get('x-surf-visitor') ?? headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim().slice(0, 45);
  const hour = `surf:come:${what}:hour:${new Date().toISOString().slice(0, 13)}:${who}`, day = `surf:come:${what}:day:${quotaDay()}`;
  const mine = await store.incr(hour);
  await store.expire(hour, 3600);
  if (mine > each) return 'slow';
  const today = await store.incr(day);
  await store.expire(day, 172_800);
  return today > all ? 'full' : 'ok';
}

/** Acts "dream gig" and "time travel" can use without their fans having been read first. */
export const DREAM_ACTS: Record<string, string> = {
  'UCAlTDckOOQ2jREOvuCShGbw': 'Bob Marley',
  'UCPuuuhmMW7jh6roOrIV9yRw': 'Grateful Dead',
  'UCY2qt3dw2TQJxvBrDiYGHdQ': 'Pink Floyd',
  'UCT41vlFeZ_asAUCY7BOiJVQ': 'WHAM!',
  'UCbulh9WdLtEXiooRcYK7SWw': 'Metallica',
  'UCiMhD4jzUqG-IgPzUmmytRQ': 'Queen',
  'UCJ-FRbWianyv9q-Ly9whFQQ': 'Nina Simone',
  'UCcjWoLUPOkEVhevjI8DB5vQ': 'Sex Pistols',
  'UCc4K7bAqpdBP8jh1j9XZAww': 'The Beatles',
  'UCEqrtYLjy1o4hvaUI0J530w': 'Jimi Hendrix',
  'UCUDVBtnOQi4c7E8jebpjc9Q': 'Oasis',
  'UCFMZHIQMgBXTSxsr86Caazw': 'Nirvana',
  'UCCbP5cOWp9s75x_r6xq7LcQ': 'Fatboy Slim',
  'UCWsQKPFHQdRMJZSAAzh1Qbg': 'Amy Winehouse',
  'UCNL1ZadSjHpjm4q9j2sVtOA': 'Lady Gaga',
};

/** How an act's own channel names footage of the real gig in "time travel". */
export const WAS_THERE: Record<string, RegExp> = {
  'UCc4K7bAqpdBP8jh1j9XZAww': /rooftop|don't let me down.*live|get back.*live/i,
  'UCiMhD4jzUqG-IgPzUmmytRQ': /live aid(?!.*episode)/i,
  'UCEqrtYLjy1o4hvaUI0J530w': /live at woodstock \(part|woodstock.*(star.spangled|purple haze|voodoo|hey joe)|(star.spangled|purple haze|voodoo|hey joe).*woodstock/i,
  'UCUDVBtnOQi4c7E8jebpjc9Q': /knebworth(?!.*11)/i,
  'UCCbP5cOWp9s75x_r6xq7LcQ': /big beach boutique (ii|2)\b|brighton.*2002/i,
  'UCWsQKPFHQdRMJZSAAzh1Qbg': /dingle|other voices|st\.? james/i,
  'UCNL1ZadSjHpjm4q9j2sVtOA': /copacabana|\brio\b/i,
  'UCbulh9WdLtEXiooRcYK7SWw': /antarctica|freeze .em/i,
  'UCPuuuhmMW7jh6roOrIV9yRw': /egypt|giza|pyramid/i,
  'UCAlTDckOOQ2jREOvuCShGbw': /rufaro|harare|zimbabwe.*1980/i,
  'UCT41vlFeZ_asAUCY7BOiJVQ': /live in beijing/i,
  'UCY2qt3dw2TQJxvBrDiYGHdQ': /pompeii(?!.*(nick on|rick on|studio)).*(echoes|one of these days|careful with|set the controls|saucerful|mademoiselle)/i,
  'UCFMZHIQMgBXTSxsr86Caazw': /raymond.*1987/i,
  'UC-KTRBl9_6AX10-Y7IKwKdw': /the grapes/i,
};
