import { NextRequest, NextResponse } from 'next/server';
import { load } from '@/lib/deepdive/store';
import type { Deck } from '@/lib/deepdive/types';
import amyl from '@/data/deepdive-writer-test/amyl.json';
import ezra from '@/data/deepdive-writer-test/ezra.json';
import chvrches from '@/data/deepdive-writer-test/chvrches.json';
import kingsofleon from '@/data/deepdive-writer-test/kingsofleon.json';
import antony from '@/data/deepdive-writer-test/antony.json';

/** This branch only: five decks for comparing the words before and after the writing step. */
const TEST: Record<string, unknown> = { 'amyl-0000000001': amyl, 'ezra-0000000002': ezra, 'chvrches-0000000003': chvrches, 'kingsofleon-0000000004': kingsofleon, 'antony-0000000005': antony };

export const dynamic = 'force-dynamic';

/** GET ?id=slug → a finished deep dive. */
export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id') ?? '';
  const deck = TEST[id] ? TEST[id] : /^[a-z0-9]{1,24}-[0-9a-f]{10}$/.test(id) ? await load<Deck>(`dd:deck:${id}`) : null;
  return deck ? NextResponse.json(deck, { headers: { 'Cache-Control': 'public, max-age=60, s-maxage=3600' } }) : NextResponse.json({ error: 'missing' }, { status: 404 });
}
