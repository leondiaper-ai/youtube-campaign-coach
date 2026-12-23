import { NextResponse } from 'next/server';

/** Guard for maintenance routes that no page calls.
 *
 * They rewrite shared data, so they need a secret held in the server settings:
 * send `Authorization: Bearer <REVIEW_TOKEN or CRON_SECRET>`. With neither set, the
 * route stays closed. Returns a response to send back, or null when allowed. */
export function refuseUnlessOperator(req: { headers: { get(name: string): string | null } }): NextResponse | null {
  const secrets = [process.env.REVIEW_TOKEN, process.env.CRON_SECRET].filter((value): value is string => !!value);
  if (!secrets.length) return NextResponse.json({ error: 'This route is not configured.' }, { status: 503 });
  const sent = (req.headers.get('authorization') ?? '').replace(/^Bearer\s+/i, '').trim();
  return secrets.includes(sent) ? null : NextResponse.json({ error: 'Unauthorised' }, { status: 401 });
}
