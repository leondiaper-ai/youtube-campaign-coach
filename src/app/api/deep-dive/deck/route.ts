import { NextRequest, NextResponse } from 'next/server';
import { load } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';

export const dynamic = 'force-dynamic';

/** GET ?id=slug → a finished deep dive. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const deck = /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(id) ? await load<Deck>(`dd:deck:${id}`) : null;
  return deck ? NextResponse.json(deck, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=3600' } }) : NextResponse.json({ error: 'missing' }, { status: 404 });
}
