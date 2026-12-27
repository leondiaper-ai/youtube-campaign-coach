import { NextRequest, NextResponse } from 'next/server';
import { keeps, KEEPER_COOKIE, readLock, signedIn, siteToken, SITE_COOKIE, type Lock } from '@/lib/siteLock';
import { canSetUp, choose, LONGEST, mayTry, right, SHORTEST, turn } from '@/lib/siteLockSet';

/** Signing in to the main site, and Leon's page for choosing the password. */
export const dynamic = 'force-dynamic';

const DAY = 86_400, COOKIE = { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'lax' as const, path: '/' };
const json = (body: unknown, status = 200) => NextResponse.json(body, { status, headers: { 'Cache-Control': 'private, no-store' } });
/** Only our own pages. */
const ours = (req: NextRequest) => { try { return new URL(req.headers.get('origin') ?? '').host === req.headers.get('host'); } catch { return false; } };
async function letIn(res: NextResponse, lock: Lock) { res.cookies.set(SITE_COOKIE, await siteToken(lock), { ...COOKIE, maxAge: 90 * DAY }); return res; }

export async function GET(req: NextRequest) {
  const lock = await readLock();
  return json({ on: !!lock?.on, in: !!lock && await signedIn(req, lock), keeper: await keeps(req, lock), chosen: !!lock });
}

export async function POST(req: NextRequest) {
  if (!ours(req)) return json({ error: 'Not from here.' }, 403);
  const b = await req.json().catch(() => null) as { do?: string; password?: unknown; key?: unknown } | null;
  if (b?.do === 'out') { const res = json({ ok: true }); res.cookies.set(SITE_COOKIE, '', { ...COOKIE, maxAge: 0 }); return res; }
  if (!await mayTry((req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim())) return json({ error: 'That’s a lot of tries. Give it ten minutes.' }, 429);
  const lock = await readLock();

  if (b?.do === 'in') {
    if (!lock?.on) return json({ ok: true });
    return right(b.password, lock) ? letIn(json({ ok: true }), lock) : json({ error: 'That’s not it. Check the capitals and try again.' }, 401);
  }
  const keeper = await keeps(req, lock);
  if (b?.do === 'check') return json({ can: keeper || await canSetUp(b.key), keeper });
  if (b?.do === 'set') {
    const viaLink = !keeper;
    if (viaLink && !await canSetUp(b.key)) return json({ error: 'This link has been used or has run out. Ask Claude for a new one.' }, 403);
    const p = b.password;
    if (typeof p !== 'string' || p.trim().length < SHORTEST || p.length > LONGEST) return json({ error: `Use at least ${SHORTEST} characters. Three or four words is easiest.` }, 400);
    const made = await choose(p, { viaLink });
    if (!made) return json({ error: 'This link has already been used.' }, 403);
    const res = await letIn(json({ ok: true }), made.lock);
    res.cookies.set(KEEPER_COOKIE, made.keeper, { ...COOKIE, maxAge: 400 * DAY });
    return res;
  }
  if ((b?.do === 'on' || b?.do === 'off') && lock) return keeper ? json({ ok: true, on: (await turn(lock, b.do === 'on')).on }) : json({ error: 'Only the phone that chose the password can do that.' }, 403);
  return json({ error: 'What?' }, 400);
}
