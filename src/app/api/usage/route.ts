import { createHash } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { KEEPER_COOKIE, redis, siteSecret } from '@/lib/siteLock';
import { DAY_KEY, isRobot, KEEP_DAYS, OWNER_COOKIE, toolOf } from '@/lib/usage';
import { CHANGES, isTool } from '@/lib/usageBoard';
import { isUsageOwner } from '@/lib/usageOwner';

/** How long a page took to show, from anyone. Opening Leon's private link and noting a change, from him alone. */
export const dynamic = 'force-dynamic';
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
const ours = (req: NextRequest) => { try { return new URL(req.headers.get('origin') ?? '').host === req.headers.get('host'); } catch { return false; } };

export async function POST(req: NextRequest) {
  if (!ours(req)) return json({ error: 'here' }, 403);
  const b = await req.json().catch(() => null) as { key?: unknown; ms?: unknown; path?: unknown; tool?: unknown; change?: unknown; drop?: unknown } | null;
  if (b?.key !== undefined) {
    if (!isUsageOwner(b.key)) return json({ error: 'no' }, 404);
    const res = json({ ok: true });
    res.cookies.set(OWNER_COOKIE, String(b.key), { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax', path: '/', maxAge: 400 * 86_400 });
    return res;
  }
  if (b?.change !== undefined || b?.drop !== undefined) {
    if (!isUsageOwner(req.cookies.get(OWNER_COOKIE)?.value)) return json({ error: 'no' }, 404);
    if (b.drop !== undefined) {
      const all = (await redis<string[]>([['LRANGE', CHANGES, 0, 19]]))?.[0] ?? [], gone = all.find(x => { try { return JSON.parse(x).at === b.drop; } catch { return false; } });
      if (gone) await redis([['LREM', CHANGES, 1, gone]]);
      return json({ ok: true });
    }
    const text = typeof b.change === 'string' ? b.change.trim().slice(0, 140) : '';
    if (!text || !isTool(b.tool)) return json({ error: 'what' }, 400);
    await redis([['LPUSH', CHANGES, JSON.stringify({ tool: b.tool, text, at: new Date().toISOString() })], ['LTRIM', CHANGES, 0, 19]]);
    return json({ ok: true });
  }
  const ms = Number(b?.ms);
  if (!(ms > 0 && ms < 120_000) || typeof b?.path !== 'string') return json({ error: 'what' }, 400);
  const quiet = new NextResponse(null, { status: 204 });
  if (process.env.VERCEL_ENV !== 'production' || isRobot(req.headers) || req.cookies.has(OWNER_COOKIE) || req.cookies.has(KEEPER_COOKIE)) return quiet;
  // No more than sixty an hour from one place. The scrambled address goes after the hour.
  const now = new Date().toISOString(), address = (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const hour = `used:hour:${now.slice(0, 13)}:${createHash('sha256').update(`${siteSecret()}:${address}`).digest('hex').slice(0, 20)}`;
  const mine = (await redis<number>([['INCR', hour], ['EXPIRE', hour, 3600]]).catch(() => null))?.[0] ?? 999;
  if (mine > 60) return quiet;
  const day = DAY_KEY(now.slice(0, 10)), tool = toolOf(b.path);
  await redis([['HINCRBY', day, `load:${tool}`, 1], ...(ms > 4000 ? [['HINCRBY', day, `slow:${tool}`, 1]] : []), ['EXPIRE', day, KEEP_DAYS * 86_400]]).catch(() => null);
  return quiet;
}
