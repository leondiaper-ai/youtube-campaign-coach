import { NextRequest, NextResponse } from 'next/server';
import { readPlan } from '@/lib/deepdive/dates';
import { ours } from '@/lib/deepdive/people';
import { mayPaste, visitor } from '@/lib/deepdive/store';

export const dynamic = 'force-dynamic';
const json = (v: unknown, status = 200) => NextResponse.json(v, { status, headers: { 'Cache-Control': 'private, no-store' } });

/** POST { text } → the dates in it. It's read and handed straight back: never saved, never logged, and no AI sees it. */
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null) as { text?: unknown } | null;
  if (!ours(req) || typeof b?.text !== 'string') return json({ error: 'broke' }, 400);
  if (!await mayPaste(visitor(req.headers))) return json({ error: 'slow' }, 429);
  return json(readPlan(b.text, Date.now()));
}
