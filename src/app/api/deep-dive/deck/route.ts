import { NextRequest, NextResponse } from 'next/server';
import { load } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';

/** GET ?id=slug → a finished deep dive. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const deck = /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(id) ? await load<Deck>(`dd:deck:${id}`) : null;
  // Every stop on the loop hangs off the plan.
  const plan = deck ? deck.before ?? id : null, [live, after] = plan ? await Promise.all([load<string>(`dd:live:${plan}`), load<string>(`dd:after:${plan}`)]) : [null, null];
  const artwork = deck ? await load<string>(`dd:artat:${id}`) : null;
  return deck ? NextResponse.json({ ...deck, ...(artwork ? { artwork } : {}), ...(live || after || deck.before ? { stops: { plan, live, after } } : {}) }, { headers: { 'Cache-Control': 'public, max-age=30, s-maxage=60' } }) : NextResponse.json({ error: 'missing' }, { status: 404 });
}
