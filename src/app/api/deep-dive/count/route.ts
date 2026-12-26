import { NextRequest, NextResponse } from 'next/server';
import { ours, whois } from '@/lib/deepdive/people';
import { allowed, count } from '@/lib/deepdive/pulse';
import { mayCount, visitor } from '@/lib/deepdive/store';

export const dynamic = 'force-dynamic';

/** POST { e } adds one to a tally, or to a few at once. It takes nothing else, so there's nothing else to keep. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as { e?: unknown } | null, es = Array.from(new Set((Array.isArray(b?.e) ? b!.e : [b?.e]).slice(0, 60).filter(allowed)));
  if (ours(req) && es.length && await mayCount(visitor(req.headers))) await count(es, !!(await whois(req)).me?.owner).catch(() => {});
  return new NextResponse(null, { status: 204 });
}
