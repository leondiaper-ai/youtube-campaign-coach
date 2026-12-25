import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { WISHES, isTap } from '@/lib/surf';

/**
 * The request line on Channel Surf: fans tap what they want more of, and anyone who opens that
 * channel, the artist included, sees the running totals.
 *
 * Three other taps are counted quietly: a kind of video picked on "what fans love", an idea they would watch,
 * and the subscribe button (that it was tapped; YouTube does not tell us who went on to subscribe).
 *
 * Kept apart from campaign data, under `fans:` in the store:
 *   fans:channel:{id}  how often each thing was tapped, such as `wish:live` or `idea:demo`
 *   fans:names         which channel is which
 *   fans:days          taps per day
 * GET ?all=1 returns the lot, busiest channel first.
 *
 * Taps only, from a fixed list. No free text, so there is nothing to moderate. One vote per wish per
 * visitor, remembered for 30 days as a scrambled code rather than an address.
 */
export const dynamic = 'force-dynamic';

const CHANNEL = /^UC[\w-]{22}$/;
const HOURLY = 60;

async function redis() {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const { Redis } = await import('@upstash/redis');
  return new Redis({ url, token });
}

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

type Store = NonNullable<Awaited<ReturnType<typeof redis>>>;

/** Requests made before the fan bucket existed are still under the old key, so both are added up. */
async function wishes(store: Store, id: string) {
  const [now, before] = await Promise.all([
    store.hgetall<Record<string, unknown>>(`fans:channel:${id}`), store.hgetall<Record<string, unknown>>(`surf:wish:${id}`),
  ]);
  return Object.fromEntries(WISHES.map(k => [k, (Number(now?.[`wish:${k}`]) || 0) + (Number(before?.[k]) || 0)]));
}

async function everything(store: Store) {
  const [names, days] = await Promise.all([store.hgetall<Record<string, string>>('fans:names'), store.hgetall<Record<string, number>>('fans:days')]);
  const ids = Object.keys(names ?? {}).slice(0, 500);
  if (!ids.length) return { days: days ?? {}, channels: [] };
  const read = store.pipeline();
  ids.forEach(id => read.hgetall(`fans:channel:${id}`));
  const rows = await read.exec() as (Record<string, number> | null)[];
  const channels = ids.map((id, i) => ({ id, name: names![id], taps: rows[i] ?? {}, total: Object.values(rows[i] ?? {}).reduce((a, n) => a + (Number(n) || 0), 0) }))
    .filter(c => c.total).sort((a, b) => b.total - a.total);
  return { days: days ?? {}, channels };
}

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get('all') === '1') {
    const store = await redis();
    return store ? reply(await everything(store)) : reply({ error: 'off' }, 503);
  }
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!CHANNEL.test(id)) return reply({ error: 'channel' }, 400);
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);
  return reply({ wishes: await wishes(store, id) });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: unknown; ask?: unknown; wish?: unknown } | null;
  const id = String(body?.id ?? ''), ask = String(body?.ask ?? 'wish'), wish = String(body?.wish ?? '');
  if (!CHANNEL.test(id) || !isTap(ask, wish)) return reply({ error: 'wish' }, 400);
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);

  const address = (req.headers.get('x-surf-visitor') ?? req.headers.get('x-forwarded-for') ?? 'unknown').split(',')[0].trim().slice(0, 45);
  const visitor = createHash('sha256').update(`channel-surf:${id}:${address}`).digest('hex').slice(0, 24);
  const hour = `surf:wishhour:${new Date().toISOString().slice(0, 13)}:${createHash('sha256').update(address).digest('hex').slice(0, 24)}`;
  const count = await store.incr(hour);
  await store.expire(hour, 3600);
  if (count > HOURLY) return reply({ error: 'slow' }, 429);
  // Only for channels someone has actually surfed, so the store cannot be filled with made-up ones.
  if (!await store.sismember('surf:known', id)) return reply({ error: 'channel' }, 404);

  const mine = `surf:wished:${visitor}`;
  if (await store.sadd(mine, ask === 'wish' ? wish : `${ask}:${wish}`)) {
    await Promise.all([store.hincrby(`fans:channel:${id}`, `${ask}:${wish}`, 1), store.hincrby('fans:days', new Date().toISOString().slice(0, 10), 1)]);
  }
  await store.expire(mine, 30 * 86_400);
  return reply({ wishes: await wishes(store, id) });
}
