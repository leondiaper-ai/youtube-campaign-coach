import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { WISHES, isWish } from '@/lib/surf';

/**
 * The request line on Channel Surf: fans tap what they want more of, and anyone who opens that
 * channel, the artist included, sees the running totals.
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

function tidy(raw: Record<string, unknown> | null) {
  return Object.fromEntries(WISHES.map(k => [k, Math.max(0, Number(raw?.[k] ?? 0) || 0)]));
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  if (!CHANNEL.test(id)) return reply({ error: 'channel' }, 400);
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);
  return reply({ wishes: tidy(await store.hgetall(`surf:wish:${id}`)) });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { id?: unknown; wish?: unknown } | null;
  const id = String(body?.id ?? ''), wish = body?.wish;
  if (!CHANNEL.test(id) || !isWish(wish)) return reply({ error: 'wish' }, 400);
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
  if (await store.sadd(mine, wish)) await store.hincrby(`surf:wish:${id}`, wish, 1);
  await store.expire(mine, 30 * 86_400);
  return reply({ wishes: tidy(await store.hgetall(`surf:wish:${id}`)) });
}
