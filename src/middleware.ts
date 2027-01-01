import { NextRequest, NextResponse, type NextFetchEvent } from 'next/server';
import { hasLabelSession, isLabelSlug, LABEL_COOKIE, labelOfMarket, labelOfRecord, labelPassword, sameSecret, sessionToken } from './lib/labelAccess';
import { allowed, BOARD_COOKIE, gate, boardOpened, boardToken, KEEPER_COOKIE, readLock, redis, siteSecret, type Lock } from './lib/siteLock';
import { counted, DAY_KEY, isRobot, KEEP_DAYS, KEEP_WHO, opened, OWNER_COOKIE, steps, WHO_KEY } from './lib/usage';

// Label workspaces have their own logins. Everything else of ours is behind the main site's, once Leon has turned it on (lib/siteLock.ts).
const decoded = (part: string) => { try { return decodeURIComponent(part); } catch { return part; } };

export async function middleware(request: NextRequest, event?: NextFetchEvent) {
  const response = await checked(request);
  const parts = request.nextUrl.pathname.split('/').filter(Boolean).map(decoded), what = counted(parts, request.nextUrl.searchParams);
  // Counted only when it opened, only on the live site, and never Leon's own phone.
  const got = steps(request.method, parts, request.nextUrl.searchParams), viewing = request.method === 'GET';
  if ((what && viewing || got.length) && event && process.env.VERCEL_ENV === 'production' && response.headers.get('x-middleware-next') && (viewing ? opened(request.headers) : !isRobot(request.headers)) && !request.cookies.has(KEEPER_COOKIE) && !request.cookies.has(OWNER_COOKIE)) {
    event.waitUntil(tally(request, what && viewing ? what : null, got).catch(() => null));
  }
  return response;
}

/** Adds one to each count, and a scrambled code to a count of different people. Redis can say how many codes went in, but never list them. */
async function tally(request: NextRequest, what: string | null, got: string[]) {
  const day = new Date().toISOString().slice(0, 10), key = DAY_KEY(day), address = (request.headers.get('x-forwarded-for') ?? '').split(',')[0].trim();
  const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${siteSecret()}:${address}:${request.headers.get('user-agent') ?? ''}`)));
  const who = Array.from(bytes.slice(0, 12), b => b.toString(16).padStart(2, '0')).join('');
  await redis([...(what ? [['HINCRBY', key, what, 1]] : []), ...got.flatMap(s => [['HINCRBY', key, `step:${s}`, 1], ['PFADD', WHO_KEY(day, s), who], ['EXPIRE', WHO_KEY(day, s), KEEP_WHO * 86_400]]), ['EXPIRE', key, KEEP_DAYS * 86_400]]);
}

async function checked(request: NextRequest): Promise<NextResponse> {
  // Read the address the way the page will, so writing it differently can't get round this.
  const parts = request.nextUrl.pathname.split('/').filter(Boolean).map(decoded);
  const route = parts[0];

  // Keep label workspaces on the existing Basic Auth login.
  if (route === 'labels') {
    const label = parts[1];
    // The directory contains label names and links. Each workspace and its
    // shared pages continue to require that label's own credentials.
    if (!label) return NextResponse.next();
    if (!isLabelSlug(label)) return new NextResponse('Unknown label workspace', { status: 404 });
    const secret = labelPassword(label);
    if (!secret) return new NextResponse('Label access is not configured.', { status: 503 });
    const auth = request.headers.get('authorization') ?? '';
    if (auth.startsWith('Basic ')) {
      try {
        const given = atob(auth.slice(6));
        const colon = given.indexOf(':');
        if (colon > -1 && given.slice(0, colon) === label &&
            await sameSecret(given.slice(colon + 1), secret)) {
          const response = NextResponse.next();
          response.headers.set('Cache-Control', 'private, no-store');
          response.cookies.set(LABEL_COOKIE, await sessionToken(label, secret), {
            httpOnly: true, secure: request.nextUrl.protocol === 'https:',
            sameSite: 'lax', path: '/', maxAge: 28800,
          });
          return response;
        }
      } catch { /* malformed credentials */ }
    }
    return new NextResponse('Sign in to access this label dashboard.', {
      status: 401,
      headers: {
        'WWW-Authenticate': 'Basic realm="VMG Label Portal", charset="UTF-8"',
        'Cache-Control': 'private, no-store',
        'X-Robots-Tag': 'noindex, nofollow',
      },
    });
  }

  const query = Array.from(request.nextUrl.searchParams.entries());
  const marketLabel = labelOfMarket(request.nextUrl.searchParams.get('market'));
  const coachLabel = route === 'coach' ? labelOfRecord(parts[1]) : null;
  if (coachLabel && marketLabel !== coachLabel) {
    return new NextResponse('Workspace mismatch', { status: 403 });
  }
  // Any label named in the address, however it's named, needs that label's login. What's in the body is checked by the route.
  const named = [
    ...query.map(([key, value]) => key.toLowerCase() === 'market' ? labelOfMarket(value) : labelOfRecord(value)),
    ...parts.map(labelOfRecord),
    route === 'weekly-pulse' ? labelOfMarket(parts[1]) : null,
  ];
  for (const label of Array.from(new Set(named))) if (label !== null && !await hasLabelSession(request, label)) {
    return new NextResponse('Label workspace session required', {
      status: 401, headers: { 'Cache-Control': 'private, no-store' },
    });
  }

  const q = request.nextUrl.searchParams;
  let lock: Lock | null = null;
  // Decks and pages we've sent out never wait on this.
  if (gate(request.method, parts, q) !== 'open') try { lock = await readLock(); } catch {
    return new NextResponse('We can’t check who’s signed in right now. Try again in a minute.', { status: 503, headers: { 'Cache-Control': 'no-store', 'Content-Type': 'text/plain; charset=utf-8' } });
  }
  if (lock?.on) {
    const signed = request.cookies.get(LABEL_COOKIE)?.value.split('.')[0] ?? '';
    const label = isLabelSlug(signed) && await hasLabelSession(request, signed) ? signed : null;
    if (!await allowed(request, lock, parts, q, label)) {
      if (route === 'api' || request.method !== 'GET') return NextResponse.json({ error: 'Sign in first.' }, { status: 401, headers: { 'Cache-Control': 'private, no-store' } });
      const door = new URL('/sign-in', request.url);
      const back = new URLSearchParams(q); back.delete('_rsc');
      door.searchParams.set('to', request.nextUrl.pathname + (String(back) ? `?${back}` : ''));
      return NextResponse.redirect(door, { headers: { 'Cache-Control': 'private, no-store' } });
    }
  }
  const response = NextResponse.next(), board = boardOpened(parts, q);
  // So a board's own buttons keep working after the login is on.
  if (board) response.cookies.set(BOARD_COOKIE, await boardToken(board), { httpOnly: true, secure: request.nextUrl.protocol === 'https:', sameSite: 'lax', path: '/', maxAge: 90 * 86_400 });
  return response;
}

export const config = {
  // Every data address is checked, so a new one is covered from the start. Deep dives and Channel Surf hold nothing of a label's.
  matcher: ['/((?!_next/|api/|.*\\.[a-z0-9]+$).*)', '/labels/:path*', '/coach/:path*', '/watcher/:path*', '/campaigns/:path*', '/growth/:path*', '/weekly-pulse/:path*', '/youtube-uk/:path*',
    '/api/((?!deep-dive|surf).*)'],
};
