import { NextRequest, NextResponse } from 'next/server';
import { cookNumbers, isCook, isOwner, isSeen, numbers, record, toFrom, type SeenStore } from '@/lib/surfSeen';

/** Counts visits to Channel Surf and Brain Cook (POST), and shows the counts to the owner and nobody else (GET). See surfSeen.ts. */
export const dynamic = 'force-dynamic';

async function redis(): Promise<SeenStore | null> {
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  if (!url || !token) return null;
  const { Redis } = await import('@upstash/redis');
  return new Redis({ url, token }) as unknown as SeenStore;
}

const reply = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'no-store' } });

export async function GET(req: NextRequest) {
  if (!isOwner(req.headers.get('x-surf-key'))) return reply({ error: 'private' }, 403);
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);
  const now = Date.now(), [surf, cook] = await Promise.all([numbers(store, now), cookNumbers(store, now)]);
  return reply({ ...surf, cook });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null) as { site?: unknown; what?: unknown; from?: unknown } | null;
  const site = body?.site === 'cook' ? 'cook' : 'surf', sent = body?.what, what = site === 'cook' ? (isCook(sent) ? sent : null) : (isSeen(sent) ? sent : null);
  if (!what) return reply({ error: 'what' }, 400);
  // Test copies of the site share the store, so only the live one counts.
  if (process.env.VERCEL_ENV !== 'production' || isOwner(req.headers.get('x-surf-key'))) return reply({ counted: false });
  const store = await redis();
  if (!store) return reply({ error: 'off' }, 503);
  const address = (req.headers.get('x-surf-visitor') ?? 'unknown').slice(0, 45), agent = (req.headers.get('x-surf-agent') ?? '').slice(0, 300);
  return reply({ counted: await record(store, { site, what, from: toFrom(body?.from), address, agent }, Date.now()) });
}
