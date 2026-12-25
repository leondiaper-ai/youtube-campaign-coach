import { NextRequest, NextResponse } from 'next/server';
import { mayFind, maySearch, visitor } from '@/lib/deepdive/store';
import { findChannels, outOfQuota } from '@/lib/deepdive/youtube';

export const dynamic = 'force-dynamic';
export const maxDuration = 30;

/** GET ?q=name, @handle or link → up to three channels, so the person can say "that's them". */
export async function GET(req: NextRequest) {
  const q = (req.nextUrl.searchParams.get('q') ?? '').trim().slice(0, 200);
  if (!q) return NextResponse.json({ error: 'empty' }, { status: 400 });
  if (!await mayFind(visitor(req.headers))) return NextResponse.json({ error: 'slow' }, { status: 429 });
  try {
    const found = await findChannels(q, maySearch);
    return NextResponse.json({ found }, { headers: { 'Cache-Control': 'no-store' } });
  } catch (e) {
    console.error('[deep-dive/find]', e instanceof Error ? e.message : e);
    return NextResponse.json({ error: outOfQuota(e) ? 'full' : 'broke' }, { status: outOfQuota(e) ? 429 : 502 });
  }
}
