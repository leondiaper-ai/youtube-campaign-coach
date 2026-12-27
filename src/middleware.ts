import { NextRequest, NextResponse } from 'next/server';
import { hasLabelSession, isLabelSlug, LABEL_COOKIE, labelOfMarket, labelOfRecord, labelPassword, sameSecret, sessionToken } from './lib/labelAccess';

// Only the external label workspaces are gated. Internal market pages are unchanged.
const decoded = (part: string) => { try { return decodeURIComponent(part); } catch { return part; } };

export async function middleware(request: NextRequest) {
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
  return NextResponse.next();
}

export const config = {
  // Every data address is checked, so a new one is covered from the start. Deep dives and Channel Surf hold nothing of a label's.
  matcher: ['/labels/:path*', '/coach/:path*', '/watcher/:path*', '/campaigns/:path*', '/growth/:path*', '/weekly-pulse/:path*', '/youtube-uk/:path*',
    '/api/((?!deep-dive|surf).*)'],
};
